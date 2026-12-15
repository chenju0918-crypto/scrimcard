import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCardsForTeamMap, computeLoso, evaluateVerdict } from '../pipeline/analytics.ts';
import { validateDatasetAllowlist } from '../pipeline/validateExport.ts';
import type { AbilityCastRecord, OperatorRoundRecord, RoundContextRecord, ScrimCardDataset } from '../pipeline/types.ts';

test('LOSO downgrades single-series skew from confirmed to monitor/insufficient', () => {
  const breakdown = [
    { seriesId: 's1', event: 'GC NA', date: '2026-04-01', opponent: 'Team A', hits: 8, observableRounds: 10, rate: 0.8, shareOfHits: 0.8 },
    { seriesId: 's2', event: 'GC NA', date: '2026-04-10', opponent: 'Team B', hits: 1, observableRounds: 10, rate: 0.1, shareOfHits: 0.1 },
    { seriesId: 's3', event: 'GC NA', date: '2026-04-18', opponent: 'Team C', hits: 1, observableRounds: 10, rate: 0.1, shareOfHits: 0.1 },
  ];
  assert.equal(evaluateVerdict(10, 30, 3), 'confirmed');
  const loso = computeLoso(breakdown, 10, 30);
  assert.ok(loso);
  assert.equal(loso.droppedSeriesId, 's1');
  assert.equal(loso.remainingHits, 2);
  assert.equal(loso.remainingRounds, 20);
  assert.equal(loso.remainingSeriesCount, 2);
  assert.notEqual(loso.verdictAfterDrop, 'confirmed');
});

test('Observable denominator excludes unobservable utility rounds cleanly', () => {
  const rounds: RoundContextRecord[] = [];
  const casts: AbilityCastRecord[] = [];

  for (let s = 1; s <= 3; s++) {
    for (let r = 1; r <= 6; r++) {
      const observable = r <= 4; // 2 rounds per series have missing supplement
      rounds.push({
        seriesId: `s${s}`,
        event: 'GC NA',
        scheduledDate: `2026-04-0${s}T00:00:00Z`,
        opponentName: `Opp ${s}`,
        gameId: `g${s}`,
        map: 'lotus',
        roundNumber: r,
        teamId: 't1',
        teamName: 'Test Squad',
        side: 'defender',
        buyTier: 'full_buy',
        wonRound: true,
        observableUtility: observable,
        samplingHz: 5,
        agentsPlayed: ['cypher'],
        playerStartZones: [],
      });
      if (observable && r <= 3) {
        casts.push({
          seriesId: `s${s}`,
          gameId: `g${s}`,
          roundNumber: r,
          map: 'lotus',
          teamId: 't1',
          teamName: 'Test Squad',
          side: 'defender',
          buyTier: 'full_buy',
          playerId: 'p1',
          playerName: 'Anchor',
          agent: 'cypher',
          ability: 'trapwire',
          utilityCategory: 'placeable',
          isPlaceable: true,
          zoneId: 'lotus_a_main',
          u: 0.75,
          v: 0.53,
          aimU: 0.77,
          aimV: 0.50,
          quality: 'ok',
          samplingHz: 5,
        });
      }
    }
  }

  const cards = buildCardsForTeamMap({
    circuit: 'gc_na',
    circuitLabel: 'Game Changers NA',
    samplingBadge: '5 Hz',
    selfTeamName: 'Cloud9 GC',
    teamName: 'Test Squad',
    map: 'lotus',
    rounds,
    casts,
    opRounds: [],
  });

  const placeableCard = cards.find(c => c.utilityCategory === 'placeable' && c.buyTier === 'all');
  assert.ok(placeableCard);
  assert.equal(placeableCard.observableRounds, 12);
  assert.equal(placeableCard.excludedUnobservableRounds, 6);
  assert.equal(placeableCard.hits, 9);
  assert.equal(placeableCard.rate, 0.75);
  assert.equal(placeableCard.verdict, 'confirmed');
  assert.equal(placeableCard.loso?.verdictAfterDrop, 'confirmed');
  // 3 casts per series in same zone & direction collapse into 1 aggregated flow cluster per series
  assert.ok(placeableCard.castVectors.every(v => (v.count || 0) >= 1));
  assert.equal(placeableCard.castVectors.length, 3);
});

test('Operator profiler uses verified inventory rounds, not kill-only proxy', () => {
  const rounds: RoundContextRecord[] = [];
  const opRounds: OperatorRoundRecord[] = [];
  for (let s = 1; s <= 3; s++) {
    for (let r = 1; r <= 4; r++) {
      const hasOp = r <= 2; // 50% buy rate, even if only 1 round had an Operator kill
      rounds.push({
        seriesId: `s${s}`,
        event: 'GC NA',
        scheduledDate: `2026-05-0${s}T00:00:00Z`,
        opponentName: `Opp ${s}`,
        gameId: `g${s}`,
        map: 'haven',
        roundNumber: r,
        teamId: 't1',
        teamName: 'Op Squad',
        side: 'defender',
        buyTier: 'full_buy',
        wonRound: true,
        observableUtility: true,
        samplingHz: 5,
        agentsPlayed: ['jett'],
        playerStartZones: [],
      });
      opRounds.push({
        seriesId: `s${s}`,
        gameId: `g${s}`,
        roundNumber: r,
        map: 'haven',
        teamId: 't1',
        teamName: 'Op Squad',
        side: 'defender',
        buyTier: 'full_buy',
        hasOperatorInInventory: hasOp,
        operatorPlayerName: hasOp ? 'Sniper' : null,
        operatorAgent: hasOp ? 'jett' : null,
        startZoneId: hasOp ? 'haven_c_long' : null,
        startU: hasOp ? 0.64 : null,
        startV: hasOp ? 0.89 : null,
        firstContactZoneId: hasOp && r === 1 ? 'haven_c_long' : null,
        firstContactU: hasOp && r === 1 ? 0.64 : null,
        firstContactV: hasOp && r === 1 ? 0.89 : null,
        victimU: hasOp && r === 1 ? 0.61 : null,
        victimV: hasOp && r === 1 ? 0.81 : null,
        gotOperatorKill: hasOp && r === 1,
        gotOpeningOperatorKill: hasOp && r === 1,
        diedFirstWithOperator: false,
        wonRound: true,
      });
    }
  }

  const cards = buildCardsForTeamMap({
    circuit: 'gc_na',
    circuitLabel: 'Game Changers NA',
    samplingBadge: '5 Hz',
    selfTeamName: 'Cloud9 GC',
    teamName: 'Op Squad',
    map: 'haven',
    rounds,
    casts: [],
    opRounds,
  });

  const opCard = cards.find(c => c.lens === 'operator' && c.side === 'defender');
  assert.ok(opCard?.operatorStats);
  assert.equal(opCard.operatorStats.opHeldRounds, 6);
  assert.equal(opCard.operatorStats.opKillRounds, 3);
  assert.equal(opCard.operatorStats.opBuyRate, 0.5);
});

test('Export allowlist validator rejects raw GRID event fields', () => {
  const badDataset = {
    schemaVersion: '1.0.0',
    audit: {
      generatedAt: '2026-12-12T00:00:00Z',
      seriesScanned: 1,
      validGamesProcessed: 1,
      totalRoundsParsed: 1,
      observableUtilityRounds: 1,
      excludedUnobservableRounds: 0,
      abilityCastsJoined: 0,
      operatorHeldRoundsVerified: 0,
      circuits: [],
    },
    maps: { lotus: { name: 'lotus', displayName: 'Lotus', zones: [] }, haven: { name: 'haven', displayName: 'Haven', zones: [] } },
    cards: [{ seriesState: { leak: true } } as any],
  } as unknown as ScrimCardDataset;

  const res = validateDatasetAllowlist(badDataset);
  assert.equal(res.ok, false);
  assert.ok(res.errors.some(e => e.includes('seriesState')));

  const nestedLeakDataset = {
    ...badDataset,
    cards: [
      {
        id: 'nested-test',
        hits: 1,
        observableRounds: 2,
        rate: 0.5,
        castVectors: [{ u: 0.5, v: 0.5, aimU: 0.6, aimV: 0.6, seriesId: 's1', ability: 'Smoke', roundNumber: 3 }],
        sightlines: [],
      } as any,
    ],
  } as unknown as ScrimCardDataset;

  const nestedRes = validateDatasetAllowlist(nestedLeakDataset);
  assert.equal(nestedRes.ok, false);
  assert.ok(nestedRes.errors.some(e => e.includes('roundNumber')));

  const dummyVec = { u: 0.5, v: 0.5, aimU: 0.6, aimV: 0.6, seriesId: 's1', ability: 'Smoke', count: 1 };
  const dummySl = { fromU: 0.5, fromV: 0.5, toU: 0.6, toV: 0.6, seriesId: 's1', openingKill: false, count: 1 };
  const capOkDataset = {
    ...badDataset,
    cards: [
      {
        id: 'cap-ok',
        hits: 1,
        observableRounds: 2,
        rate: 0.5,
        castVectors: Array.from({ length: 100 }, () => ({ ...dummyVec })),
        sightlines: Array.from({ length: 40 }, () => ({ ...dummySl })),
      } as any,
    ],
  } as unknown as ScrimCardDataset;
  assert.equal(validateDatasetAllowlist(capOkDataset).ok, true);

  const capFailDataset = {
    ...badDataset,
    cards: [
      {
        id: 'cap-fail',
        hits: 1,
        observableRounds: 2,
        rate: 0.5,
        castVectors: Array.from({ length: 101 }, () => ({ ...dummyVec })),
        sightlines: Array.from({ length: 41 }, () => ({ ...dummySl })),
      } as any,
    ],
  } as unknown as ScrimCardDataset;
  const capFailRes = validateDatasetAllowlist(capFailDataset);
  assert.equal(capFailRes.ok, false);
  assert.ok(capFailRes.errors.some(e => e.includes('castVectors')));
  assert.ok(capFailRes.errors.some(e => e.includes('sightlines')));
});
