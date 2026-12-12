import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import readline from 'node:readline';
import type {
  AbilityCastRecord,
  BuyTier,
  MapKey,
  OperatorRoundRecord,
  RoundContextRecord,
  SideKey,
} from './types.ts';
import {
  aimVectorToTargetNormalized,
  assignZone,
  classifyAbility,
  worldToNormalized,
} from './zones.ts';

interface SupplementEntry {
  gameId: string;
  playerId: string;
  ability: string;
  x: number;
  y: number;
  viewX: number;
  viewY: number;
  quality: string;
  deltaMs: number | null;
}

export interface SeriesMetaInfo {
  seriesId: string;
  event: string;
  scheduledDate: string;
  validGameIds: Set<string>;
}

export interface ParsedSeriesOutput {
  seriesId: string;
  validGamesProcessed: number;
  rounds: RoundContextRecord[];
  abilityCasts: AbilityCastRecord[];
  operatorRounds: OperatorRoundRecord[];
}

function classifyBuyTier(roundNumber: number, teamLoadout: number): Exclude<BuyTier, 'all'> {
  if (roundNumber === 1 || roundNumber === 13) return 'pistol';
  if (teamLoadout < 10500) return 'eco';
  if (teamLoadout < 19500) return 'force';
  return 'full_buy';
}

async function loadSupplementMap(supPath: string): Promise<{
  byEventId: Map<string, SupplementEntry>;
  gameSamplingHz: Map<string, number>;
  gameHasSupplement: Set<string>;
}> {
  const byEventId = new Map<string, SupplementEntry>();
  const deltasByGame = new Map<string, number[]>();
  const gameHasSupplement = new Set<string>();

  if (!fs.existsSync(supPath)) {
    return { byEventId, gameSamplingHz: new Map(), gameHasSupplement };
  }

  const rl = readline.createInterface({
    input: fs.createReadStream(supPath).pipe(zlib.createZstdDecompress()),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;
    let rec: any;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    const gid = String(rec.game_id || '');
    if (gid) gameHasSupplement.add(gid);

    let deltaMs: number | null = null;
    if (rec.frame_before && rec.frame_after && typeof rec.frame_before.offset_ms === 'number' && typeof rec.frame_after.offset_ms === 'number') {
      deltaMs = rec.frame_after.offset_ms - rec.frame_before.offset_ms;
      if (gid && deltaMs > 0 && deltaMs < 2500) {
        let arr = deltasByGame.get(gid);
        if (!arr) {
          arr = [];
          deltasByGame.set(gid, arr);
        }
        if (arr.length < 25) arr.push(deltaMs);
      }
    }

    if (!rec.in_grid || !rec.grid_event_id) continue;
    const quality = String(rec.quality || 'unknown');
    // Only trust interpolated position/view on 'ok' or valid close-frame 'missing_after'
    const interp = rec.interpolated;
    if (!interp || !interp.position || !interp.view) continue;
    if (quality === 'missing_both' || quality === 'gap_exceeded') continue;

    byEventId.set(String(rec.grid_event_id), {
      gameId: gid,
      playerId: String(rec.player_id || ''),
      ability: String(rec.ability || ''),
      x: Number(interp.position.x),
      y: Number(interp.position.y),
      viewX: Number(interp.view.x),
      viewY: Number(interp.view.y),
      quality,
      deltaMs,
    });
  }

  const gameSamplingHz = new Map<string, number>();
  for (const [gid, arr] of deltasByGame.entries()) {
    arr.sort((a, b) => a - b);
    const med = arr[Math.floor(arr.length / 2)] || 200;
    gameSamplingHz.set(gid, med >= 700 ? 1 : 5);
  }

  return { byEventId, gameSamplingHz, gameHasSupplement };
}

export async function parseValorantSeries(
  dataDir: string,
  meta: SeriesMetaInfo,
  targetMaps: Set<MapKey>,
  targetTeams: Set<string>
): Promise<ParsedSeriesOutput> {
  const feedPath = path.join(dataDir, 'val', `events_${meta.seriesId}_grid.jsonl.zst`);
  const supPath = path.join(dataDir, 'val-ability-supplements', `${meta.seriesId}.jsonl.zst`);

  if (!fs.existsSync(feedPath)) {
    return { seriesId: meta.seriesId, validGamesProcessed: 0, rounds: [], abilityCasts: [], operatorRounds: [] };
  }

  const { byEventId, gameSamplingHz, gameHasSupplement } = await loadSupplementMap(supPath);

  const rolledBackGameIds = new Set<string>();
  const roundsByGameTeam = new Map<string, RoundContextRecord>();
  const opByGameTeamRound = new Map<string, OperatorRoundRecord>();
  const abilityCasts: AbilityCastRecord[] = [];

  // Active game/round state
  let currentGameId = '';
  let currentMap: MapKey | null = null;
  let currentRound = 0;
  let roundFirstKillRecorded = false;
  const playerTeamMap = new Map<string, { teamId: string; teamName: string; side: SideKey; agent: string; playerName: string }>();
  const teamBuyTier = new Map<string, Exclude<BuyTier, 'all'>>();
  const gameIdSet = new Set<string>();

  const rl = readline.createInterface({
    input: fs.createReadStream(feedPath).pipe(zlib.createZstdDecompress()),
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line) continue;
    // Fast pre-filter before JSON.parse to skip high-frequency damage/clock envelopes
    const hasInteresting =
      line.includes('round-ended-freezetime') ||
      line.includes('player-used-ability') ||
      line.includes('player-killed-player') ||
      line.includes('team-won-round') ||
      line.includes('series-!started-game') ||
      line.includes('game-started-round');
    if (!hasInteresting) continue;

    let env: any;
    try {
      env = JSON.parse(line);
    } catch {
      continue;
    }

    for (const ev of env.events || []) {
      const evType = String(ev.type || '');

      if (evType === 'series-!started-game') {
        const gid = String(ev.target?.id || '');
        if (gid) rolledBackGameIds.add(gid);
        continue;
      }

      if (evType === 'round-ended-freezetime' && ev.includesFullState && ev.seriesState?.games) {
        // Find active (non-finished or latest started) game
        const games: any[] = ev.seriesState.games;
        const activeGame = [...games].reverse().find((g: any) => g.started && !g.finished) || games[games.length - 1];
        if (!activeGame) continue;

        const gid = String(activeGame.id || '');
        const mapName = String(activeGame.map?.name || '').toLowerCase() as MapKey;
        if (!targetMaps.has(mapName) || (meta.validGameIds.size > 0 && !meta.validGameIds.has(gid))) {
          currentGameId = '';
          currentMap = null;
          continue;
        }

        currentGameId = gid;
        currentMap = mapName;
        gameIdSet.add(gid);
        const segs: any[] = activeGame.segments || [];
        currentRound = segs.length > 0 ? Number(segs[segs.length - 1].sequenceNumber || segs.length) : currentRound + 1;
        roundFirstKillRecorded = false;
        playerTeamMap.clear();
        teamBuyTier.clear();

        const teams: any[] = activeGame.teams || [];
        const hz = gameSamplingHz.get(gid) ?? 5;
        const hasSup = gameHasSupplement.has(gid);

        for (let tIdx = 0; tIdx < teams.length; tIdx++) {
          const t = teams[tIdx];
          const opp = teams[1 - tIdx];
          const teamName = String(t.name || '');
          const teamId = String(t.id || '');
          const sideRaw = String(t.side || '').toLowerCase();
          if (sideRaw !== 'attacker' && sideRaw !== 'defender') continue;
          const side = sideRaw as SideKey;
          const buyTier = classifyBuyTier(currentRound, Number(t.loadoutValue || 0));
          teamBuyTier.set(teamId, buyTier);

          const agentsPlayed: string[] = [];
          const playerStartZones: RoundContextRecord['playerStartZones'] = [];
          let opHolder: { name: string; agent: string; x: number; y: number } | null = null;

          for (const p of t.players || []) {
            const pid = String(p.id || '');
            const pname = String(p.name || '');
            const agent = String(p.character?.name || p.character?.id || 'unknown').toLowerCase();
            agentsPlayed.push(agent);
            playerTeamMap.set(pid, { teamId, teamName, side, agent, playerName: pname });

            const pos = p.position;
            if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
              const z = assignZone(mapName, pos.x, pos.y);
              const norm = worldToNormalized(mapName, pos.x, pos.y);
              playerStartZones.push({ playerName: pname, agent, zoneId: z.id, u: norm.u, v: norm.v });
            }

            const items: any[] = p.inventory?.items || [];
            const holdsOp = items.some((it: any) => String(it.id || it.name || '').toLowerCase() === 'operator');
            if (holdsOp && !opHolder) {
              opHolder = {
                name: pname,
                agent,
                x: Number(pos?.x ?? 0),
                y: Number(pos?.y ?? 0),
              };
            }
          }

          if (!targetTeams.has(teamName)) continue;

          const rk = `${gid}:${teamId}:${currentRound}`;
          roundsByGameTeam.set(rk, {
            seriesId: meta.seriesId,
            event: meta.event,
            scheduledDate: meta.scheduledDate,
            opponentName: String(opp?.name || 'Opponent'),
            gameId: gid,
            map: mapName,
            roundNumber: currentRound,
            teamId,
            teamName,
            side,
            buyTier,
            wonRound: false,
            observableUtility: hasSup,
            samplingHz: hz,
            agentsPlayed,
            playerStartZones,
          });

          const startZone = opHolder ? assignZone(mapName, opHolder.x, opHolder.y) : null;
          const startNorm = opHolder ? worldToNormalized(mapName, opHolder.x, opHolder.y) : null;
          opByGameTeamRound.set(rk, {
            seriesId: meta.seriesId,
            gameId: gid,
            roundNumber: currentRound,
            map: mapName,
            teamId,
            teamName,
            side,
            buyTier,
            hasOperatorInInventory: Boolean(opHolder),
            operatorPlayerName: opHolder?.name ?? null,
            operatorAgent: opHolder?.agent ?? null,
            startZoneId: startZone?.id ?? null,
            startU: startNorm?.u ?? null,
            startV: startNorm?.v ?? null,
            firstContactZoneId: null,
            firstContactU: null,
            firstContactV: null,
            victimU: null,
            victimV: null,
            gotOperatorKill: false,
            gotOpeningOperatorKill: false,
            diedFirstWithOperator: false,
            wonRound: false,
          });
        }
        continue;
      }

      if (!currentGameId || !currentMap || currentRound <= 0) continue;

      if (evType === 'player-used-ability') {
        const sup = byEventId.get(String(ev.id || ''));
        if (!sup) continue;
        const pid = String(ev.actor?.id || sup.playerId);
        const pInfo = playerTeamMap.get(pid);
        if (!pInfo || !targetTeams.has(pInfo.teamName)) continue;
        const abilityId = String(ev.target?.id || sup.ability || '').toLowerCase();
        if (!abilityId) continue;

        const { category, isPlaceable } = classifyAbility(abilityId);
        const zone = assignZone(currentMap, sup.x, sup.y);
        const origin = worldToNormalized(currentMap, sup.x, sup.y);
        const aimEnd = aimVectorToTargetNormalized(currentMap, sup.x, sup.y, sup.viewX, sup.viewY, 900);
        const buyTier = teamBuyTier.get(pInfo.teamId) || 'full_buy';

        abilityCasts.push({
          seriesId: meta.seriesId,
          gameId: currentGameId,
          roundNumber: currentRound,
          map: currentMap,
          teamId: pInfo.teamId,
          teamName: pInfo.teamName,
          side: pInfo.side,
          buyTier,
          playerId: pid,
          playerName: pInfo.playerName,
          agent: pInfo.agent,
          ability: abilityId,
          utilityCategory: category,
          isPlaceable,
          zoneId: zone.id,
          u: origin.u,
          v: origin.v,
          aimU: aimEnd.u,
          aimV: aimEnd.v,
          quality: sup.quality,
          samplingHz: gameSamplingHz.get(currentGameId) ?? 5,
        });
        continue;
      }

      if (evType === 'player-killed-player') {
        const killerId = String(ev.actor?.id || '');
        const victimId = String(ev.target?.id || '');
        const killerInfo = playerTeamMap.get(killerId);
        const victimInfo = playerTeamMap.get(victimId);
        const weaponKills = ev.actor?.stateDelta?.game?.weaponKills || {};
        const isOpKill = Object.keys(weaponKills).some(w => w.toLowerCase() === 'operator');
        const isOpening = !roundFirstKillRecorded;
        roundFirstKillRecorded = true;

        if (killerInfo && targetTeams.has(killerInfo.teamName) && isOpKill) {
          const rk = `${currentGameId}:${killerInfo.teamId}:${currentRound}`;
          const opRec = opByGameTeamRound.get(rk);
          if (opRec) {
            opRec.gotOperatorKill = true;
            if (isOpening) opRec.gotOpeningOperatorKill = true;
            const kPos = ev.actor?.state?.game?.position;
            const vPos = ev.target?.state?.game?.position;
            if (!opRec.firstContactZoneId && kPos && typeof kPos.x === 'number') {
              const kz = assignZone(currentMap, kPos.x, kPos.y);
              const kn = worldToNormalized(currentMap, kPos.x, kPos.y);
              opRec.firstContactZoneId = kz.id;
              opRec.firstContactU = kn.u;
              opRec.firstContactV = kn.v;
              if (vPos && typeof vPos.x === 'number') {
                const vn = worldToNormalized(currentMap, vPos.x, vPos.y);
                opRec.victimU = vn.u;
                opRec.victimV = vn.v;
              }
            }
          }
        }

        if (victimInfo && targetTeams.has(victimInfo.teamName) && isOpening) {
          const rk = `${currentGameId}:${victimInfo.teamId}:${currentRound}`;
          const opRec = opByGameTeamRound.get(rk);
          if (opRec && opRec.hasOperatorInInventory && opRec.operatorPlayerName === victimInfo.playerName) {
            opRec.diedFirstWithOperator = true;
          }
        }
        continue;
      }

      if (evType === 'team-won-round') {
        const winnerTeamId = String(ev.actor?.id || '');
        const rk = `${currentGameId}:${winnerTeamId}:${currentRound}`;
        const r = roundsByGameTeam.get(rk);
        if (r) r.wonRound = true;
        const opRec = opByGameTeamRound.get(rk);
        if (opRec) opRec.wonRound = true;
      }
    }
  }

  // Filter out rolled-back games cleanly
  const rounds = [...roundsByGameTeam.values()].filter(r => !rolledBackGameIds.has(r.gameId));
  const cleanCasts = abilityCasts.filter(c => !rolledBackGameIds.has(c.gameId));
  const cleanOp = [...opByGameTeamRound.values()].filter(o => !rolledBackGameIds.has(o.gameId));

  return {
    seriesId: meta.seriesId,
    validGamesProcessed: [...gameIdSet].filter(g => !rolledBackGameIds.has(g)).length,
    rounds,
    abilityCasts: cleanCasts,
    operatorRounds: cleanOp,
  };
}
