import type { MapKey, NormalizedPoint, TacticalZoneDef, UtilityCategory } from './types.ts';

interface MapProjection {
  xMultiplier: number;
  yMultiplier: number;
  xScalarToAdd: number;
  yScalarToAdd: number;
}

// Calibrated directly against official Riot/VALORANT map parameters and verified on GRID plantBomb coordinates.
export const MAP_PROJECTIONS: Record<MapKey, MapProjection> = {
  lotus: {
    xMultiplier: 0.000072,
    yMultiplier: -0.000072,
    xScalarToAdd: 0.454789,
    yScalarToAdd: 0.917752,
  },
  haven: {
    xMultiplier: 0.000075,
    yMultiplier: -0.000075,
    xScalarToAdd: 1.09345,
    yScalarToAdd: 0.642728,
  },
};

export function worldToNormalized(map: MapKey, x: number, y: number): NormalizedPoint {
  const p = MAP_PROJECTIONS[map];
  const u = Math.max(0.02, Math.min(0.98, y * p.xMultiplier + p.xScalarToAdd));
  const v = Math.max(0.02, Math.min(0.98, x * p.yMultiplier + p.yScalarToAdd));
  return { u: Number(u.toFixed(4)), v: Number(v.toFixed(4)) };
}

export function aimVectorToTargetNormalized(
  map: MapKey,
  x: number,
  y: number,
  viewX: number,
  viewY: number,
  rayLengthCm = 950
): NormalizedPoint {
  const tx = x + viewX * rayLengthCm;
  const ty = y + viewY * rayLengthCm;
  return worldToNormalized(map, tx, ty);
}

export const MAP_ZONES: Record<MapKey, TacticalZoneDef[]> = {
  lotus: [
    {
      id: 'lotus_a_site',
      label: 'A Site',
      superRegion: 'A',
      worldCenter: { x: 7736, y: 5557 },
      radiusWorld: 1450,
      drillCounter: 'Rehearse late A-Site utility clear before commit',
      drillOperatorCounter: 'Drill jump-spot + flash clear for A-Site Operator angle',
    },
    {
      id: 'lotus_a_tree',
      label: 'A Tree',
      superRegion: 'A',
      worldCenter: { x: 6150, y: 5557 },
      radiusWorld: 1200,
      drillCounter: 'Rehearse A-Tree break-and-trade protocol against defender trap',
      drillOperatorCounter: 'Smoke A-Tree door timing before scaling A Main',
    },
    {
      id: 'lotus_a_main',
      label: 'A Main',
      superRegion: 'A',
      worldCenter: { x: 5288, y: 4160 },
      radiusWorld: 1350,
      drillCounter: 'Rehearse delayed A-Main entry after baiting early utility',
      drillOperatorCounter: 'Open with A-Main drone/dog clear before dry-swinging Operator',
    },
    {
      id: 'lotus_a_root',
      label: 'A Root',
      superRegion: 'A',
      worldCenter: { x: 4401, y: 3294 },
      radiusWorld: 1250,
      drillCounter: 'Rehearse A-Root anti-aggression hold in pre-scrim drill',
      drillOperatorCounter: 'Pre-smoke A-Root rubble line against early Operator peek',
    },
    {
      id: 'lotus_a_link',
      label: 'A Link',
      superRegion: 'A',
      worldCenter: { x: 6011, y: 2088 },
      radiusWorld: 1300,
      drillCounter: 'Rehearse A-Link silent rotation clear through revolving door',
      drillOperatorCounter: 'Use breakable door timing to flush A-Link Operator hold',
    },
    {
      id: 'lotus_b_main',
      label: 'B Main',
      superRegion: 'B',
      worldCenter: { x: 4877, y: -48 },
      radiusWorld: 1300,
      drillCounter: 'Rehearse B-Main utility-break split before committing to B Site',
      drillOperatorCounter: 'Jump-peek B-Main choke and force Operator off pillar angle',
    },
    {
      id: 'lotus_b_site',
      label: 'B Site',
      superRegion: 'B',
      worldCenter: { x: 6368, y: 668 },
      radiusWorld: 1350,
      drillCounter: 'Rehearse B-Site post-utility crunch with C-Link pinch',
      drillOperatorCounter: 'Isolate B-Site Operator with upper-heaven smoke and flash',
    },
    {
      id: 'lotus_c_link',
      label: 'C Link / Waterfall',
      superRegion: 'C',
      worldCenter: { x: 7504, y: -1378 },
      radiusWorld: 1350,
      drillCounter: 'Rehearse Waterfall flank-watch clear during C-Site exec',
      drillOperatorCounter: 'Smoke Waterfall cross before planting on C Site',
    },
    {
      id: 'lotus_c_mound',
      label: 'C Mound',
      superRegion: 'C',
      worldCenter: { x: 3864, y: -1577 },
      radiusWorld: 1450,
      drillCounter: 'Rehearse C-Mound default hold to absorb early opponent utility',
      drillOperatorCounter: 'Drone C-Mound before wide-swinging C-Long Operator line',
    },
    {
      id: 'lotus_c_main',
      label: 'C Main',
      superRegion: 'C',
      worldCenter: { x: 5311, y: -3148 },
      radiusWorld: 1400,
      drillCounter: 'Rehearse C-Main delayed hit after clearing Sentinel utility',
      drillOperatorCounter: 'Throw C-Main deep smoke to neutralize Bend/Mound Operator',
    },
    {
      id: 'lotus_c_site',
      label: 'C Site',
      superRegion: 'C',
      worldCenter: { x: 6677, y: -4266 },
      radiusWorld: 1550,
      drillCounter: 'Rehearse C-Site back-pillar clear before spike plant',
      drillOperatorCounter: 'Flash Bend + Waterfall to force C-Site Operator off first shot',
    },
    {
      id: 'lotus_atk_spawn',
      label: 'Attacker Spawn',
      superRegion: 'Spawn',
      worldCenter: { x: 1500, y: 500 },
      radiusWorld: 2200,
      drillCounter: 'Check default early-round spacing out of Attacker Spawn',
      drillOperatorCounter: 'Track early Operator rotation out of Spawn before committing',
    },
    {
      id: 'lotus_def_spawn',
      label: 'Defender Spawn',
      superRegion: 'Spawn',
      worldCenter: { x: 9600, y: 500 },
      radiusWorld: 2200,
      drillCounter: 'Anticipate fast Defender Spawn rotate timing across sites',
      drillOperatorCounter: 'Deny Defender Spawn retake Operator sightlines post-plant',
    },
  ],
  haven: [
    {
      id: 'haven_a_site',
      label: 'A Site',
      superRegion: 'A',
      worldCenter: { x: 6309, y: -9226 },
      radiusWorld: 1450,
      drillCounter: 'Rehearse A-Site Sentinel utility clear before Short/Long split',
      drillOperatorCounter: 'Smoke A Heaven + flash back-site to displace A-Site Operator',
    },
    {
      id: 'haven_a_long',
      label: 'A Long',
      superRegion: 'A',
      worldCenter: { x: 6210, y: -6901 },
      radiusWorld: 1450,
      drillCounter: 'Rehearse A-Long delayed default after baiting early utility',
      drillOperatorCounter: 'Mandatory jump-spot or drone on A Long against Operator peek',
    },
    {
      id: 'haven_a_short',
      label: 'A Short / Sewers',
      superRegion: 'A',
      worldCenter: { x: 4200, y: -7600 },
      radiusWorld: 1350,
      drillCounter: 'Rehearse A-Short silent trip-break and double-swing',
      drillOperatorCounter: 'Smoke A-Short cubby before scaling against Operator hold',
    },
    {
      id: 'haven_a_link',
      label: 'A Link',
      superRegion: 'A',
      worldCenter: { x: 4100, y: -9800 },
      radiusWorld: 1300,
      drillCounter: 'Rehearse A-Link rotate denial during B/A split',
      drillOperatorCounter: 'Wall/smoke A-Link cross to isolate Operator retake',
    },
    {
      id: 'haven_b_site',
      label: 'B Site',
      superRegion: 'B',
      worldCenter: { x: 1885, y: -9231 },
      radiusWorld: 1400,
      drillCounter: 'Rehearse B-Site fast-clear against anchor utility stack',
      drillOperatorCounter: 'Flash B-Main doorway to punish B-Site Operator hold',
    },
    {
      id: 'haven_mid_courtyard',
      label: 'Mid Courtyard',
      superRegion: 'Mid',
      worldCenter: { x: 1822, y: -6713 },
      radiusWorld: 1350,
      drillCounter: 'Rehearse Mid-Courtyard default spacing to avoid early info utility',
      drillOperatorCounter: 'Smoke Mid Window before crossing Courtyard against Operator',
    },
    {
      id: 'haven_mid_window',
      label: 'Mid Window',
      superRegion: 'Mid',
      worldCenter: { x: 1950, y: -5568 },
      radiusWorld: 1200,
      drillCounter: 'Rehearse Mid-Window counter-utility timing in pre-scrim drill',
      drillOperatorCounter: 'Avoid dry-peeking Mid Window on full-buy Operator rounds',
    },
    {
      id: 'haven_garage',
      label: 'Garage',
      superRegion: 'C',
      worldCenter: { x: 180, y: -8000 },
      radiusWorld: 1250,
      drillCounter: 'Rehearse Garage utility-break protocol before C-Split commit',
      drillOperatorCounter: 'Drone Garage double-doors before challenging Operator angle',
    },
    {
      id: 'haven_c_window',
      label: 'C Window / Link',
      superRegion: 'C',
      worldCenter: { x: -10, y: -8993 },
      radiusWorld: 1200,
      drillCounter: 'Rehearse C-Window pinch clear from Garage into C Site',
      drillOperatorCounter: 'Pre-flash C-Window when crossing against Garage Operator',
    },
    {
      id: 'haven_c_long',
      label: 'C Long',
      superRegion: 'C',
      worldCenter: { x: -3357, y: -5991 },
      radiusWorld: 1550,
      drillCounter: 'Rehearse C-Long cubby control after absorbing early utility',
      drillOperatorCounter: 'Never dry-peek C Long: open with dog/dart + smoke vs Operator',
    },
    {
      id: 'haven_c_site',
      label: 'C Site',
      superRegion: 'C',
      worldCenter: { x: -2378, y: -9011 },
      radiusWorld: 1550,
      drillCounter: 'Rehearse C-Site back-plat utility clear before plant commit',
      drillOperatorCounter: 'Smoke C-Logs/Plat to force C-Site Operator off first contact',
    },
    {
      id: 'haven_atk_spawn',
      label: 'Attacker Spawn',
      superRegion: 'Spawn',
      worldCenter: { x: 1850, y: -2800 },
      radiusWorld: 2200,
      drillCounter: 'Verify opening spawn-exit utility spacing',
      drillOperatorCounter: 'Respect early Mid/Long Operator lines out of Spawn',
    },
    {
      id: 'haven_def_spawn',
      label: 'Defender Spawn',
      superRegion: 'Spawn',
      worldCenter: { x: 1900, y: -12600 },
      radiusWorld: 2200,
      drillCounter: 'Prepare for fast Defender Spawn rotation timing',
      drillOperatorCounter: 'Hold anti-Operator crossfires against Defender Spawn retake',
    },
  ],
};

export function assignZone(map: MapKey, x: number, y: number): TacticalZoneDef {
  const zones = MAP_ZONES[map];
  let best = zones[0];
  let bestDistSq = Infinity;
  for (const z of zones) {
    const dx = x - z.worldCenter.x;
    const dy = y - z.worldCenter.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = z;
    }
  }
  return best;
}

const PLACEABLE_ABILITIES = new Set([
  'trapwire',
  'cyber-cage',
  'spycam',
  'alarmbot',
  'turret',
  'nanoswarm',
  'trademark',
  'rendezvous',
  'shear',
  'arc-rose',
  'razorvine',
  'barrier-mesh',
  'sonic-sensor',
  'gravnet',
  'stealth-drone',
  'boom-bot',
]);

const RECON_ABILITIES = new Set([
  'recon-bolt',
  'owl-drone',
  'haunt',
  'prowler',
  'seize',
  'zero-point',
  'trailblazer',
  'guiding-light',
  'seekers',
  'dizzy',
  'wingman',
  'wingman-plant',
  'wingman-defuse',
]);

const SMOKE_ABILITIES = new Set([
  'dark-cover',
  'sky-smoke',
  'nebula',
  'nova-pulse',
  'gravity-well',
  'toxic-screen',
  'poison-cloud',
  'ruse',
  'high-tide',
  'cascade',
  'cove',
]);

const STALL_ABILITIES = new Set([
  'snake-bite',
  'incendiary',
  'paint-shells',
  'hot-hands',
  'aftershock',
  'fault-line',
  'frag-ment',
  'slow-orb',
  'barrier-orb',
  'meddle',
  'mosh-pit',
  'shock-bolt',
  'guided-salvo',
]);

export function classifyAbility(abilityId: string): { category: UtilityCategory; isPlaceable: boolean } {
  const a = abilityId.toLowerCase();
  if (PLACEABLE_ABILITIES.has(a)) return { category: 'placeable', isPlaceable: true };
  if (RECON_ABILITIES.has(a)) return { category: 'recon', isPlaceable: false };
  if (SMOKE_ABILITIES.has(a)) return { category: 'smoke', isPlaceable: false };
  if (STALL_ABILITIES.has(a)) return { category: 'stall', isPlaceable: false };
  return { category: 'flash', isPlaceable: false };
}

export function formatAbilityName(abilityId: string): string {
  return abilityId
    .split('-')
    .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}
