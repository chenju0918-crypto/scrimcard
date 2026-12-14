import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  AbilityCastRecord,
  CircuitId,
  MapKey,
  OperatorRoundRecord,
  RoundContextRecord,
  ScrimCardDataset,
  TacticalCard,
} from './types.ts';
import { MAP_ZONES, worldToNormalized } from './zones.ts';
import { parseValorantSeries } from './parseSeries.ts';
import { buildCardsForTeamMap } from './analytics.ts';
import { validateDatasetAllowlist } from './validateExport.ts';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), '../stl-hackathon-2026-grid-starter');
const DATA_DIR = process.env.STL_DATA_DIR ? path.resolve(process.env.STL_DATA_DIR) : DEFAULT_DATA_DIR;

const TARGET_MAPS = new Set<MapKey>(['lotus', 'haven']);

const CIRCUITS: Array<{
  id: CircuitId;
  label: string;
  samplingBadge: string;
  selfTeam: string;
  teams: string[];
}> = [
  {
    id: 'gc_na',
    label: 'Game Changers NA (2025–2026)',
    samplingBadge: '5 Hz High-Precision Supplement',
    selfTeam: 'Cloud9 GC',
    teams: ['Cloud9 GC', 'Shopify Rebellion Gold', 'FlyQuest Red'],
  },
  {
    id: 'vct_americas',
    label: 'VCT Americas & Masters (2025)',
    samplingBadge: '1 Hz VCT / 5 Hz Masters Supplement',
    selfTeam: 'Cloud9',
    teams: ['Cloud9', 'G2 Esports', 'Sentinels'],
  },
];

function readCsv(filePath: string): Record<string, string>[] {
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/).filter(Boolean);
  const headers = lines[0].split(',');
  const out: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',');
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) row[headers[j]] = cols[j] ?? '';
    out.push(row);
  }
  return out;
}

async function main() {
  try {
    os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {}
  console.log(`Reading GRID starter data from: ${DATA_DIR}`);
  const seriesRows = readCsv(path.join(DATA_DIR, 'val', 'series.csv'));
  const gamesRows = readCsv(path.join(DATA_DIR, 'meta', 'games.csv'));

  const seriesMetaById = new Map<string, { event: string; scheduledDate: string }>();
  for (const r of seriesRows) {
    seriesMetaById.set(r.series_id, { event: r.event, scheduledDate: r.scheduled_start });
  }

  const allTargetTeams = new Set(CIRCUITS.flatMap(c => c.teams));
  const validGamesBySeries = new Map<string, Set<string>>();

  for (const g of gamesRows) {
    if (g.title !== 'val') continue;
    if (g.session_valid.toLowerCase() !== 'true' || g.finished.toLowerCase() !== 'true') continue;
    if (!TARGET_MAPS.has(g.map as MapKey)) continue;
    if (!allTargetTeams.has(g.team1_name) && !allTargetTeams.has(g.team2_name)) continue;
    const feedPath = path.join(DATA_DIR, 'val', `events_${g.series_id}_grid.jsonl.zst`);
    if (!fs.existsSync(feedPath)) continue;

    let set = validGamesBySeries.get(g.series_id);
    if (!set) {
      set = new Set();
      validGamesBySeries.set(g.series_id, set);
    }
    set.add(g.game_id);
  }

  const seriesList = [...validGamesBySeries.entries()];
  console.log(`Found ${seriesList.length} locally available target VALORANT series on Lotus & Haven.`);

  const allRounds: RoundContextRecord[] = [];
  const allCasts: AbilityCastRecord[] = [];
  const allOpRounds: OperatorRoundRecord[] = [];
  let validGamesProcessed = 0;

  // Process up to 2 series concurrently to keep host CPU lightweight
  let cursor = 0;
  let completed = 0;
  const concurrency = 2;

  async function worker() {
    while (cursor < seriesList.length) {
      const [sid, validGameIds] = seriesList[cursor++];
      const sm = seriesMetaById.get(sid) || { event: 'VALORANT Pro', scheduledDate: '2026-01-01T00:00:00Z' };
      const parsed = await parseValorantSeries(
        DATA_DIR,
        { seriesId: sid, event: sm.event, scheduledDate: sm.scheduledDate, validGameIds },
        TARGET_MAPS,
        allTargetTeams
      );
      validGamesProcessed += parsed.validGamesProcessed;
      allRounds.push(...parsed.rounds);
      allCasts.push(...parsed.abilityCasts);
      allOpRounds.push(...parsed.operatorRounds);
      completed++;
      if (completed % 10 === 0 || completed === seriesList.length) {
        console.log(`Parsed ${completed}/${seriesList.length} series (rounds=${allRounds.length}, casts=${allCasts.length}, opHeld=${allOpRounds.filter(o => o.hasOperatorInInventory).length})`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const cards: TacticalCard[] = [];
  for (const circuit of CIRCUITS) {
    const circuitTeamSet = new Set(circuit.teams);
    const cRounds = allRounds.filter(r => circuitTeamSet.has(r.teamName));
    const cCasts = allCasts.filter(c => circuitTeamSet.has(c.teamName));
    const cOp = allOpRounds.filter(o => circuitTeamSet.has(o.teamName));

    for (const teamName of circuit.teams) {
      for (const map of ['lotus', 'haven'] as MapKey[]) {
        const teamMapCards = buildCardsForTeamMap({
          circuit: circuit.id,
          circuitLabel: circuit.label,
          samplingBadge: circuit.samplingBadge,
          selfTeamName: circuit.selfTeam,
          teamName,
          map,
          rounds: cRounds,
          casts: cCasts,
          opRounds: cOp,
        });
        cards.push(...teamMapCards);
      }
    }
  }

  // Sort cards so strongest confirmed drills appear first
  const verdictOrder = { confirmed: 0, monitor: 1, insufficient: 2 };
  cards.sort((a, b) => {
    const vo = verdictOrder[a.verdict] - verdictOrder[b.verdict];
    if (vo !== 0) return vo;
    return b.rate - a.rate;
  });

  const observableUtilityRounds = allRounds.filter(r => r.observableUtility).length;
  const dataset: ScrimCardDataset = {
    schemaVersion: '1.0.0',
    audit: {
      generatedAt: new Date().toISOString(),
      seriesScanned: seriesList.length,
      validGamesProcessed,
      totalRoundsParsed: allRounds.length,
      observableUtilityRounds,
      excludedUnobservableRounds: allRounds.length - observableUtilityRounds,
      abilityCastsJoined: allCasts.length,
      operatorHeldRoundsVerified: allOpRounds.filter(o => o.hasOperatorInInventory).length,
      circuits: CIRCUITS.map(c => ({
        id: c.id,
        label: c.label,
        samplingBadge: c.samplingBadge,
        teams: c.teams,
      })),
    },
    maps: {
      lotus: {
        name: 'lotus',
        displayName: 'Lotus',
        zones: MAP_ZONES.lotus
          .filter(z => z.superRegion !== 'Spawn')
          .map(z => ({ id: z.id, label: z.label, superRegion: z.superRegion, ...worldToNormalized('lotus', z.worldCenter.x, z.worldCenter.y) })),
      },
      haven: {
        name: 'haven',
        displayName: 'Haven',
        zones: MAP_ZONES.haven
          .filter(z => z.superRegion !== 'Spawn')
          .map(z => ({ id: z.id, label: z.label, superRegion: z.superRegion, ...worldToNormalized('haven', z.worldCenter.x, z.worldCenter.y) })),
      },
    },
    cards,
  };

  const validation = validateDatasetAllowlist(dataset);
  if (!validation.ok) {
    console.error('Export validation failed:\n' + validation.errors.join('\n'));
    process.exit(1);
  }

  const outPath = path.resolve(process.cwd(), 'web/public/data/scrimcard_aggregates.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2), 'utf8');
  console.log(`SUCCESS: Wrote ${cards.length} verified TacticalCards to ${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
