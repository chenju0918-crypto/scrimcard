import type {
  AbilityCastRecord,
  BuyTier,
  CircuitId,
  LosoImpactResult,
  MapKey,
  OperatorRoundRecord,
  RoundContextRecord,
  SelfScoutOverlap,
  SeriesContribution,
  SideKey,
  TacticalCard,
  UtilityCategory,
  VerdictStatus,
  ZoneDensityBucket,
} from './types.ts';
import { formatAbilityName, MAP_ZONES, worldToNormalized } from './zones.ts';

export function evaluateVerdict(hits: number, observableRounds: number, seriesCount: number): VerdictStatus {
  if (observableRounds < 5 || seriesCount < 2 || hits < 3) return 'insufficient';
  const rate = hits / observableRounds;
  if (seriesCount >= 3 && hits >= 5 && rate >= 0.28) return 'confirmed';
  if (seriesCount >= 2 && hits >= 4 && rate >= 0.35) return 'confirmed';
  return 'monitor';
}

export function computeLoso(
  seriesBreakdown: SeriesContribution[],
  totalHits: number,
  totalObservableRounds: number
): LosoImpactResult | null {
  if (seriesBreakdown.length <= 1 || totalHits === 0) return null;

  // Pick single most influential series (highest hits, tie-break by highest rate)
  const sorted = [...seriesBreakdown].sort((a, b) => {
    if (b.hits !== a.hits) return b.hits - a.hits;
    return b.rate - a.rate;
  });
  const top = sorted[0];
  const remainingHits = totalHits - top.hits;
  const remainingRounds = totalObservableRounds - top.observableRounds;
  const remainingSeriesCount = seriesBreakdown.filter(s => s.seriesId !== top.seriesId && s.hits > 0).length;
  const baseRate = totalObservableRounds > 0 ? totalHits / totalObservableRounds : 0;
  const remainingRate = remainingRounds > 0 ? remainingHits / remainingRounds : 0;
  const verdictAfterDrop = evaluateVerdict(remainingHits, remainingRounds, remainingSeriesCount);
  const rateDelta = Number((remainingRate - baseRate).toFixed(4));

  const label = `vs ${top.opponent} (${top.date})`;
  const explanation =
    verdictAfterDrop === 'confirmed'
      ? `Pattern holds across ${remainingSeriesCount} other series (${remainingHits}/${remainingRounds}, ${(remainingRate * 100).toFixed(1)}%) even after removing ${label}. Safe to pin to Scrim Brief.`
      : `Removing ${label} (${top.hits}/${top.observableRounds}) drops support to ${remainingHits}/${remainingRounds} (${(remainingRate * 100).toFixed(1)}%) across ${remainingSeriesCount} series. Downgraded to Monitor Next Match.`;

  return {
    droppedSeriesId: top.seriesId,
    droppedSeriesLabel: label,
    droppedSeriesDate: top.date,
    remainingHits,
    remainingRounds,
    remainingSeriesCount,
    remainingRate: Number(remainingRate.toFixed(4)),
    rateDelta,
    verdictAfterDrop,
    explanation,
  };
}

function quantizeBin(val: number, step = 0.025): number {
  return Number((Math.round(val / step) * step).toFixed(3));
}

function buildSelfOverlap(
  selfTeamName: string,
  map: MapKey,
  targetZoneId: string,
  opponentSide: SideKey,
  rounds: RoundContextRecord[],
  casts: AbilityCastRecord[]
): SelfScoutOverlap | null {
  const selfSide: SideKey = opponentSide === 'defender' ? 'attacker' : 'defender';
  const selfRounds = rounds.filter(r => r.teamName === selfTeamName && r.map === map && r.side === selfSide);
  if (selfRounds.length < 4) return null;

  const roundKeys = new Set(selfRounds.map(r => `${r.gameId}:${r.roundNumber}`));
  const castRoundsInZone = new Set<string>();
  const binnedPoints = new Map<string, { u: number; v: number; weight: number }>();
  const addBinPoint = (u: number, v: number, weight: number) => {
    const bu = quantizeBin(u, 0.025);
    const bv = quantizeBin(v, 0.025);
    const key = `${bu}:${bv}`;
    const cur = binnedPoints.get(key) || { u: bu, v: bv, weight: 0 };
    cur.weight = Number((cur.weight + weight).toFixed(2));
    binnedPoints.set(key, cur);
  };

  for (const c of casts) {
    if (c.teamName !== selfTeamName || c.map !== map || c.side !== selfSide) continue;
    const rk = `${c.gameId}:${c.roundNumber}`;
    if (!roundKeys.has(rk)) continue;
    if (c.zoneId === targetZoneId) {
      castRoundsInZone.add(rk);
      addBinPoint(c.u, c.v, 1);
    }
  }

  // Also include round-start presence if self casts are sparse
  for (const r of selfRounds) {
    const rk = `${r.gameId}:${r.roundNumber}`;
    const inZone = r.playerStartZones.find(p => p.zoneId === targetZoneId);
    if (inZone) {
      castRoundsInZone.add(rk);
      addBinPoint(inZone.u, inZone.v, 0.7);
    }
  }

  const zonePoints = [...binnedPoints.values()].sort((a, b) => b.weight - a.weight).slice(0, 36);

  const selfSeries = new Set(selfRounds.map(r => r.seriesId)).size;
  const selfHits = castRoundsInZone.size;
  const selfRate = selfHits / selfRounds.length;
  const zoneDef = MAP_ZONES[map].find(z => z.id === targetZoneId);
  const zoneLabel = zoneDef?.label || targetZoneId;

  return {
    selfTeamName,
    zoneId: targetZoneId,
    zoneLabel,
    selfHits,
    selfObservableRounds: selfRounds.length,
    selfSeriesCount: selfSeries,
    selfRate: Number(selfRate.toFixed(4)),
    overlapSummary:
      selfHits > 0
        ? `${selfTeamName} (${selfSide}) routes or casts through ${zoneLabel} in ${selfHits}/${selfRounds.length} rounds (${(selfRate * 100).toFixed(0)}%) across ${selfSeries} series — high-priority scrim collision zone.`
        : `${selfTeamName} (${selfSide}) rarely opens through ${zoneLabel} (${selfHits}/${selfRounds.length} rounds across ${selfSeries} series) — monitor only if gameplan shifts.`,
    zonePoints,
  };
}

export interface BuildCardsParams {
  circuit: CircuitId;
  circuitLabel: string;
  samplingBadge: string;
  selfTeamName: string;
  teamName: string;
  map: MapKey;
  rounds: RoundContextRecord[];
  casts: AbilityCastRecord[];
  opRounds: OperatorRoundRecord[];
}

export function buildCardsForTeamMap(params: BuildCardsParams): TacticalCard[] {
  const { circuit, circuitLabel, samplingBadge, selfTeamName, teamName, map, rounds, casts, opRounds } = params;
  const cards: TacticalCard[] = [];
  const zoneDefs = MAP_ZONES[map];
  const zoneById = new Map(zoneDefs.map(z => [z.id, z]));

  const teamRoundsAll = rounds.filter(r => r.teamName === teamName && r.map === map);
  if (teamRoundsAll.length < 6) return cards;

  // 1. Utility Cards: Placeable (priority #1 per hackathon blueprint) + Early Recon/Smoke/Stall
  const utilityCombos: Array<{ side: SideKey; buyTier: BuyTier; category: UtilityCategory | 'all_placeable' }> = [
    { side: 'defender', buyTier: 'all', category: 'placeable' },
    { side: 'defender', buyTier: 'full_buy', category: 'placeable' },
    { side: 'defender', buyTier: 'all', category: 'recon' },
    { side: 'attacker', buyTier: 'all', category: 'recon' },
    { side: 'attacker', buyTier: 'full_buy', category: 'smoke' },
    { side: 'defender', buyTier: 'all', category: 'stall' },
  ];

  for (const combo of utilityCombos) {
    const matchingRounds = teamRoundsAll.filter(
      r => r.side === combo.side && (combo.buyTier === 'all' || r.buyTier === combo.buyTier)
    );
    const observableRounds = matchingRounds.filter(r => r.observableUtility);
    const excludedUnobservableRounds = matchingRounds.length - observableRounds.length;
    if (observableRounds.length < 5) continue;

    const obsKeys = new Set(observableRounds.map(r => `${r.gameId}:${r.roundNumber}`));
    const matchingCasts = casts.filter(
      c =>
        c.teamName === teamName &&
        c.map === map &&
        c.side === combo.side &&
        (combo.buyTier === 'all' || c.buyTier === combo.buyTier) &&
        c.utilityCategory === combo.category &&
        obsKeys.has(`${c.gameId}:${c.roundNumber}`)
    );

    if (matchingCasts.length < 3) continue;

    // Deduplicate to 1 hit per round per zone so multiple casts in the same round don't inflate round-level rate > 100%
    const zoneRoundSets = new Map<string, Set<string>>();
    const zoneAimAccum = new Map<string, { dx: number; dy: number; n: number }>();
    const zoneAbilityCounts = new Map<string, Map<string, number>>();

    for (const c of matchingCasts) {
      const rk = `${c.gameId}:${c.roundNumber}`;
      let rset = zoneRoundSets.get(c.zoneId);
      if (!rset) {
        rset = new Set();
        zoneRoundSets.set(c.zoneId, rset);
      }
      rset.add(rk);

      const acc = zoneAimAccum.get(c.zoneId) || { dx: 0, dy: 0, n: 0 };
      acc.dx += c.aimU - c.u;
      acc.dy += c.aimV - c.v;
      acc.n += 1;
      zoneAimAccum.set(c.zoneId, acc);

      let abMap = zoneAbilityCounts.get(c.zoneId);
      if (!abMap) {
        abMap = new Map();
        zoneAbilityCounts.set(c.zoneId, abMap);
      }
      abMap.set(c.ability, (abMap.get(c.ability) || 0) + 1);
    }

    // Build zone heatmap
    const zoneHeatmap: ZoneDensityBucket[] = [];
    for (const [zid, rset] of zoneRoundSets.entries()) {
      const zdef = zoneById.get(zid);
      if (!zdef || zdef.superRegion === 'Spawn') continue;
      const norm = worldToNormalized(map, zdef.worldCenter.x, zdef.worldCenter.y);
      const acc = zoneAimAccum.get(zid) || { dx: 0, dy: 0, n: 1 };
      const abMap = zoneAbilityCounts.get(zid) || new Map();
      const topAb = [...abMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'utility';

      zoneHeatmap.push({
        zoneId: zid,
        label: zdef.label,
        superRegion: zdef.superRegion,
        u: norm.u,
        v: norm.v,
        hits: rset.size,
        rate: Number((rset.size / observableRounds.length).toFixed(4)),
        avgAimDx: Number((acc.dx / Math.max(1, acc.n)).toFixed(4)),
        avgAimDy: Number((acc.dy / Math.max(1, acc.n)).toFixed(4)),
        topAbility: formatAbilityName(topAb),
      });
    }

    zoneHeatmap.sort((a, b) => b.hits - a.hits);
    const topZone = zoneHeatmap[0];
    if (!topZone || topZone.hits < 3) continue;

    // Per-series breakdown for primary zone
    const bySeries = new Map<string, { event: string; date: string; opponent: string; rounds: Set<string>; hits: Set<string> }>();
    for (const r of observableRounds) {
      let s = bySeries.get(r.seriesId);
      if (!s) {
        s = { event: r.event, date: r.scheduledDate.slice(0, 10), opponent: r.opponentName, rounds: new Set(), hits: new Set() };
        bySeries.set(r.seriesId, s);
      }
      const rk = `${r.gameId}:${r.roundNumber}`;
      s.rounds.add(rk);
      if (zoneRoundSets.get(topZone.zoneId)?.has(rk)) {
        s.hits.add(rk);
      }
    }

    const totalHits = topZone.hits;
    const seriesBreakdown: SeriesContribution[] = [...bySeries.entries()]
      .map(([sid, s]) => ({
        seriesId: sid,
        event: s.event,
        date: s.date,
        opponent: s.opponent,
        hits: s.hits.size,
        observableRounds: s.rounds.size,
        rate: Number((s.hits.size / Math.max(1, s.rounds.size)).toFixed(4)),
        shareOfHits: Number((s.hits.size / Math.max(1, totalHits)).toFixed(4)),
      }))
      .sort((a, b) => b.hits - a.hits || b.rate - a.rate);

    const activeSeriesCount = seriesBreakdown.filter(s => s.hits > 0).length;
    const rate = totalHits / observableRounds.length;
    const verdict = evaluateVerdict(totalHits, observableRounds.length, activeSeriesCount);
    const loso = computeLoso(seriesBreakdown, totalHits, observableRounds.length);

    // Top player casting in primary zone + coarse zone-direction aggregated flow vectors
    const playerCounts = new Map<string, number>();
    const flowBuckets = new Map<
      string,
      { sumU: number; sumV: number; sumAimU: number; sumAimV: number; count: number; seriesId: string; ability: string }
    >();
    for (const c of matchingCasts) {
      if (c.zoneId === topZone.zoneId) {
        const key = `${c.playerName} (${c.agent[0].toUpperCase() + c.agent.slice(1)})`;
        playerCounts.set(key, (playerCounts.get(key) || 0) + 1);
      }
      const octant = Math.round(Math.atan2(c.aimV - c.v, c.aimU - c.u) / (Math.PI / 4));
      const bKey = `${c.seriesId}|${c.zoneId}|${c.ability}|${octant}`;
      const bucket = flowBuckets.get(bKey) || {
        sumU: 0,
        sumV: 0,
        sumAimU: 0,
        sumAimV: 0,
        count: 0,
        seriesId: c.seriesId,
        ability: formatAbilityName(c.ability),
      };
      bucket.sumU += c.u;
      bucket.sumV += c.v;
      bucket.sumAimU += c.aimU;
      bucket.sumAimV += c.aimV;
      bucket.count += 1;
      flowBuckets.set(bKey, bucket);
    }
    const castVectors: TacticalCard['castVectors'] = [...flowBuckets.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 90)
      .map(b => ({
        u: quantizeBin(b.sumU / b.count, 0.02),
        v: quantizeBin(b.sumV / b.count, 0.02),
        aimU: quantizeBin(b.sumAimU / b.count, 0.02),
        aimV: quantizeBin(b.sumAimV / b.count, 0.02),
        seriesId: b.seriesId,
        ability: b.ability,
        count: b.count,
      }));
    const primaryPlayerLabel = [...playerCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    const zDef = zoneById.get(topZone.zoneId)!;
    const buyText = combo.buyTier === 'all' ? 'all buy tiers' : combo.buyTier.replace('_', ' ');

    cards.push({
      id: `${circuit}_${map}_${teamName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_util_${combo.side}_${combo.buyTier}_${combo.category}`,
      circuit,
      circuitLabel,
      samplingBadge,
      map,
      teamName,
      lens: 'utility',
      side: combo.side,
      buyTier: combo.buyTier,
      abilityFilter: combo.category,
      utilityCategory: combo.category,
      spatialSemantics: combo.category === 'placeable' ? 'Placeable Cast Origin' : 'Cast Origin + Aim Ray',
      headlineDrill: `${zDef.drillCounter}.`,
      actionDetail: `On ${map[0].toUpperCase() + map.slice(1)} (${combo.side}, ${buyText}), ${teamName} repeatedly anchors ${topZone.label} with ${topZone.topAbility}${primaryPlayerLabel ? ` via ${primaryPlayerLabel}` : ''}.`,
      primaryZoneId: topZone.zoneId,
      primaryZoneLabel: topZone.label,
      primaryAbilityLabel: topZone.topAbility,
      primaryPlayerLabel,
      hits: totalHits,
      observableRounds: observableRounds.length,
      excludedUnobservableRounds,
      seriesCount: activeSeriesCount,
      rate: Number(rate.toFixed(4)),
      verdict,
      verdictReason:
        verdict === 'confirmed'
          ? `Repeats across ${activeSeriesCount} independent series (${totalHits}/${observableRounds.length} observable rounds).`
          : verdict === 'monitor'
            ? `Moderate signal across ${activeSeriesCount} series — inspect Leave-One-Series-Out before committing scrim reps.`
            : `Small sample (${totalHits}/${observableRounds.length} across ${activeSeriesCount} series) — hold for live observation.`,
      loso,
      seriesBreakdown,
      zoneHeatmap,
      castVectors,
      sightlines: [],
      selfOverlap:
        selfTeamName !== teamName
          ? buildSelfOverlap(selfTeamName, map, topZone.zoneId, combo.side, rounds, casts)
          : null,
    });
  }

  // 2. Operator Profiler Cards (verified true inventory at round-ended-freezetime!)
  for (const side of ['defender', 'attacker'] as SideKey[]) {
    const sideOp = opRounds.filter(o => o.teamName === teamName && o.map === map && o.side === side);
    const fullBuyOp = sideOp.filter(o => o.buyTier === 'full_buy');
    const heldRounds = sideOp.filter(o => o.hasOperatorInInventory);
    if (fullBuyOp.length < 5 || heldRounds.length < 2) continue;

    // Group Operator held rounds by firstContactZoneId (fallback to startZoneId)
    const zoneRoundSets = new Map<string, Set<string>>();
    const playerCounts = new Map<string, { player: string; agent: string; n: number }>();
    const sightlineBuckets = new Map<
      string,
      { fromU: number; fromV: number; toU: number; toV: number; seriesId: string; openingKill: boolean; count: number }
    >();

    for (const o of heldRounds) {
      const zid = o.firstContactZoneId || o.startZoneId;
      if (zid) {
        let s = zoneRoundSets.get(zid);
        if (!s) {
          s = new Set();
          zoneRoundSets.set(zid, s);
        }
        s.add(`${o.gameId}:${o.roundNumber}`);
      }
      if (o.operatorPlayerName) {
        const k = `${o.operatorPlayerName}:${o.operatorAgent || 'agent'}`;
        const cur = playerCounts.get(k) || { player: o.operatorPlayerName, agent: o.operatorAgent || 'agent', n: 0 };
        cur.n += 1;
        playerCounts.set(k, cur);
      }
      if (o.firstContactU !== null && o.firstContactV !== null && o.victimU !== null && o.victimV !== null) {
        const fu = quantizeBin(o.firstContactU, 0.025);
        const fv = quantizeBin(o.firstContactV, 0.025);
        const tu = quantizeBin(o.victimU, 0.025);
        const tv = quantizeBin(o.victimV, 0.025);
        const sk = `${o.seriesId}|${fu}:${fv}|${tu}:${tv}|${o.gotOpeningOperatorKill ? 1 : 0}`;
        const sb = sightlineBuckets.get(sk) || {
          fromU: fu,
          fromV: fv,
          toU: tu,
          toV: tv,
          seriesId: o.seriesId,
          openingKill: o.gotOpeningOperatorKill,
          count: 0,
        };
        sb.count += 1;
        sightlineBuckets.set(sk, sb);
      }
    }
    const sightlines: TacticalCard['sightlines'] = [...sightlineBuckets.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 40);

    const topOp = [...playerCounts.values()].sort((a, b) => b.n - a.n)[0];
    const zoneHeatmap: ZoneDensityBucket[] = [];
    for (const [zid, rset] of zoneRoundSets.entries()) {
      const zdef = zoneById.get(zid);
      if (!zdef) continue;
      const norm = worldToNormalized(map, zdef.worldCenter.x, zdef.worldCenter.y);
      zoneHeatmap.push({
        zoneId: zid,
        label: zdef.label,
        superRegion: zdef.superRegion,
        u: norm.u,
        v: norm.v,
        hits: rset.size,
        rate: Number((rset.size / heldRounds.length).toFixed(4)),
        avgAimDx: 0,
        avgAimDy: 0,
        topAbility: 'Operator',
      });
    }
    zoneHeatmap.sort((a, b) => b.hits - a.hits);
    const primaryZone = zoneHeatmap.find(z => z.superRegion !== 'Spawn') || zoneHeatmap[0];
    if (!primaryZone) continue;

    // Per-series breakdown of Operator buy rate on full buys
    const roundMetaBySeries = new Map<string, { event: string; date: string; opponent: string }>();
    for (const r of teamRoundsAll) {
      if (!roundMetaBySeries.has(r.seriesId)) {
        roundMetaBySeries.set(r.seriesId, { event: r.event, date: r.scheduledDate.slice(0, 10), opponent: r.opponentName });
      }
    }

    const bySeries = new Map<string, { totalFullBuy: number; opHeld: number }>();
    for (const o of fullBuyOp) {
      const cur = bySeries.get(o.seriesId) || { totalFullBuy: 0, opHeld: 0 };
      cur.totalFullBuy += 1;
      if (o.hasOperatorInInventory) cur.opHeld += 1;
      bySeries.set(o.seriesId, cur);
    }

    const fullBuyOpHeld = fullBuyOp.filter(o => o.hasOperatorInInventory).length;
    const seriesBreakdown: SeriesContribution[] = [...bySeries.entries()]
      .map(([sid, s]) => {
        const m = roundMetaBySeries.get(sid) || { event: circuitLabel, date: '2026-01-01', opponent: 'Opponent' };
        return {
          seriesId: sid,
          event: m.event,
          date: m.date,
          opponent: m.opponent,
          hits: s.opHeld,
          observableRounds: s.totalFullBuy,
          rate: Number((s.opHeld / Math.max(1, s.totalFullBuy)).toFixed(4)),
          shareOfHits: Number((s.opHeld / Math.max(1, fullBuyOpHeld)).toFixed(4)),
        };
      })
      .sort((a, b) => b.hits - a.hits || b.rate - a.rate);

    const activeSeriesCount = seriesBreakdown.filter(s => s.hits > 0).length;
    const opBuyRate = fullBuyOpHeld / Math.max(1, fullBuyOp.length);
    const verdict = evaluateVerdict(fullBuyOpHeld, fullBuyOp.length, activeSeriesCount);
    const loso = computeLoso(seriesBreakdown, fullBuyOpHeld, fullBuyOp.length);
    const zDef = zoneById.get(primaryZone.zoneId)!;
    const opKillRounds = heldRounds.filter(o => o.gotOperatorKill).length;
    const openingOpKills = heldRounds.filter(o => o.gotOpeningOperatorKill).length;
    const opWins = heldRounds.filter(o => o.wonRound).length;

    cards.push({
      id: `${circuit}_${map}_${teamName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_operator_${side}`,
      circuit,
      circuitLabel,
      samplingBadge,
      map,
      teamName,
      lens: 'operator',
      side,
      buyTier: 'full_buy',
      abilityFilter: 'operator',
      utilityCategory: 'operator',
      spatialSemantics: 'Verified Operator Inventory + Contact Sightline',
      headlineDrill: `${zDef.drillOperatorCounter}.`,
      actionDetail: `${teamName} equips an Operator on ${fullBuyOpHeld}/${fullBuyOp.length} ${side} full-buy rounds (${(opBuyRate * 100).toFixed(0)}%), primarily via ${topOp ? `${topOp.player} (${topOp.agent[0].toUpperCase() + topOp.agent.slice(1)})` : 'their primary AWPer'} around ${primaryZone.label}.`,
      primaryZoneId: primaryZone.zoneId,
      primaryZoneLabel: primaryZone.label,
      primaryAbilityLabel: 'Operator (Verified Inventory)',
      primaryPlayerLabel: topOp ? `${topOp.player} (${topOp.agent[0].toUpperCase() + topOp.agent.slice(1)})` : null,
      hits: fullBuyOpHeld,
      observableRounds: fullBuyOp.length,
      excludedUnobservableRounds: 0,
      seriesCount: activeSeriesCount,
      rate: Number(opBuyRate.toFixed(4)),
      verdict,
      verdictReason:
        verdict === 'confirmed'
          ? `Verified from round-start inventory across ${activeSeriesCount} series (${opKillRounds} Operator kill rounds, ${openingOpKills} opening Operator kills).`
          : `Observed across ${activeSeriesCount} series — test Drop Top Series to verify whether Operator frequency is map-wide or match-specific.`,
      loso,
      seriesBreakdown,
      zoneHeatmap,
      castVectors: [],
      sightlines: sightlines.slice(0, 40),
      operatorStats: {
        fullBuyRounds: fullBuyOp.length,
        opHeldRounds: heldRounds.length,
        opBuyRate: Number(opBuyRate.toFixed(4)),
        opKillRounds,
        openingOpKillRounds: openingOpKills,
        opRoundWinRate: Number((opWins / Math.max(1, heldRounds.length)).toFixed(4)),
        primaryOpPlayer: topOp?.player || 'Unknown',
        primaryOpAgent: topOp?.agent || 'Unknown',
      },
      selfOverlap:
        selfTeamName !== teamName
          ? buildSelfOverlap(selfTeamName, map, primaryZone.zoneId, side, rounds, casts)
          : null,
    });
  }

  return cards;
}
