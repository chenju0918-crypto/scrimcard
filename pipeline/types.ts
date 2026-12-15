export type MapKey = 'lotus' | 'haven';
export type CircuitId = 'gc_na' | 'vct_americas';
export type SideKey = 'defender' | 'attacker';
export type BuyTier = 'all' | 'pistol' | 'eco' | 'force' | 'full_buy';
export type UtilityCategory = 'placeable' | 'recon' | 'smoke' | 'stall' | 'flash';
export type LensType = 'utility' | 'operator';
export type VerdictStatus = 'confirmed' | 'monitor' | 'insufficient';

export interface WorldPoint2D {
  x: number;
  y: number;
}

export interface NormalizedPoint {
  u: number;
  v: number;
}

export interface TacticalZoneDef {
  id: string;
  label: string;
  superRegion: 'A' | 'B' | 'C' | 'Mid' | 'Spawn';
  worldCenter: WorldPoint2D;
  radiusWorld: number;
  drillCounter: string;
  drillOperatorCounter: string;
}

export interface AbilityCastRecord {
  seriesId: string;
  gameId: string;
  roundNumber: number;
  map: MapKey;
  teamId: string;
  teamName: string;
  side: SideKey;
  buyTier: Exclude<BuyTier, 'all'>;
  playerId: string;
  playerName: string;
  agent: string;
  ability: string;
  utilityCategory: UtilityCategory;
  isPlaceable: boolean;
  zoneId: string;
  u: number;
  v: number;
  aimU: number;
  aimV: number;
  quality: string;
  samplingHz: number;
}

export interface OperatorRoundRecord {
  seriesId: string;
  gameId: string;
  roundNumber: number;
  map: MapKey;
  teamId: string;
  teamName: string;
  side: SideKey;
  buyTier: Exclude<BuyTier, 'all'>;
  hasOperatorInInventory: boolean;
  operatorPlayerName: string | null;
  operatorAgent: string | null;
  startZoneId: string | null;
  startU: number | null;
  startV: number | null;
  firstContactZoneId: string | null;
  firstContactU: number | null;
  firstContactV: number | null;
  victimU: number | null;
  victimV: number | null;
  gotOperatorKill: boolean;
  gotOpeningOperatorKill: boolean;
  diedFirstWithOperator: boolean;
  wonRound: boolean;
}

export interface RoundContextRecord {
  seriesId: string;
  event: string;
  scheduledDate: string;
  opponentName: string;
  gameId: string;
  map: MapKey;
  roundNumber: number;
  teamId: string;
  teamName: string;
  side: SideKey;
  buyTier: Exclude<BuyTier, 'all'>;
  wonRound: boolean;
  observableUtility: boolean;
  samplingHz: number;
  agentsPlayed: string[];
  playerStartZones: Array<{ playerName: string; agent: string; zoneId: string; u: number; v: number }>;
}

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
  castVectors: Array<{ u: number; v: number; aimU: number; aimV: number; seriesId: string; ability: string; count?: number }>;
  sightlines: Array<{ fromU: number; fromV: number; toU: number; toV: number; seriesId: string; openingKill: boolean; count?: number }>;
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
