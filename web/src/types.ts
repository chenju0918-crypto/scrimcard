export type MapKey = 'lotus' | 'haven';
export type CircuitId = 'gc_na' | 'vct_americas';
export type SideKey = 'defender' | 'attacker';
export type BuyTier = 'all' | 'pistol' | 'eco' | 'force' | 'full_buy';
export type UtilityCategory = 'placeable' | 'recon' | 'smoke' | 'stall' | 'flash';
export type LensType = 'utility' | 'operator';
export type VerdictStatus = 'confirmed' | 'monitor' | 'insufficient';

export interface SeriesContribution {
  seriesId: string;
  event: string;
  date: string;
  opponent: string;
  hits: number;
  observableRounds: number;
  rate: number;
  shareOfHits: number;
}

export interface ZoneDensityBucket {
  zoneId: string;
  label: string;
  superRegion: 'A' | 'B' | 'C' | 'Mid' | 'Spawn';
  u: number;
  v: number;
  hits: number;
  rate: number;
  avgAimDx: number;
  avgAimDy: number;
  topAbility: string;
}

export interface LosoImpactResult {
  droppedSeriesId: string;
  droppedSeriesLabel: string;
  droppedSeriesDate: string;
  remainingHits: number;
  remainingRounds: number;
  remainingSeriesCount: number;
  remainingRate: number;
  rateDelta: number;
  verdictAfterDrop: VerdictStatus;
  explanation: string;
}

export interface SelfScoutOverlap {
  selfTeamName: string;
  zoneId: string;
  zoneLabel: string;
  selfHits: number;
  selfObservableRounds: number;
  selfSeriesCount: number;
  selfRate: number;
  overlapSummary: string;
  zonePoints: Array<{ u: number; v: number; weight: number }>;
}

export interface TacticalCard {
  id: string;
  circuit: CircuitId;
  circuitLabel: string;
  samplingBadge: string;
  map: MapKey;
  teamName: string;
  lens: LensType;
  side: SideKey;
  buyTier: BuyTier;
  abilityFilter: string;
  utilityCategory: UtilityCategory | 'operator';
  spatialSemantics: 'Placeable Cast Origin' | 'Cast Origin + Aim Ray' | 'Verified Operator Inventory + Contact Sightline';
  headlineDrill: string;
  actionDetail: string;
  primaryZoneId: string;
  primaryZoneLabel: string;
  primaryAbilityLabel: string;
  primaryPlayerLabel: string | null;
  hits: number;
  observableRounds: number;
  excludedUnobservableRounds: number;
  seriesCount: number;
  rate: number;
  verdict: VerdictStatus;
  verdictReason: string;
  loso: LosoImpactResult | null;
  seriesBreakdown: SeriesContribution[];
  zoneHeatmap: ZoneDensityBucket[];
  castVectors: Array<{ u: number; v: number; aimU: number; aimV: number; seriesId: string; ability: string }>;
  sightlines: Array<{ fromU: number; fromV: number; toU: number; toV: number; seriesId: string; openingKill: boolean; playerName: string }>;
  operatorStats?: {
    fullBuyRounds: number;
    opHeldRounds: number;
    opBuyRate: number;
    opKillRounds: number;
    openingOpKillRounds: number;
    opRoundWinRate: number;
    primaryOpPlayer: string;
    primaryOpAgent: string;
  };
  selfOverlap: SelfScoutOverlap | null;
}

export interface PipelineAuditStats {
  generatedAt: string;
  seriesScanned: number;
  validGamesProcessed: number;
  totalRoundsParsed: number;
  observableUtilityRounds: number;
  excludedUnobservableRounds: number;
  abilityCastsJoined: number;
  operatorHeldRoundsVerified: number;
  circuits: Array<{ id: CircuitId; label: string; samplingBadge: string; teams: string[] }>;
}

export interface ScrimCardDataset {
  schemaVersion: string;
  audit: PipelineAuditStats;
  maps: Record<MapKey, {
    name: string;
    displayName: string;
    zones: Array<{ id: string; label: string; superRegion: string; u: number; v: number }>;
  }>;
  cards: TacticalCard[];
}
