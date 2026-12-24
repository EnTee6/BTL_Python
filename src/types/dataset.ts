export type MetricCategory = 'standard' | 'shooting' | 'playing_time' | 'misc' | 'keeper';

export type MetricFormat = 'int' | 'dec1' | 'dec2' | 'pct' | 'signed' | 'currency';

export interface MetricDefinition {
  key: string;
  label: string;
  shortLabel: string;
  category: MetricCategory;
  format: MetricFormat;
  higherIsBetter: boolean;
}

export interface PlayerRecord {
  id: string;
  player_name: string;
  club: string;
  position: string;
  primary_position: string;
  nationality: string;
  age: number | null;
  transfer_value: string | null;
  etv_numeric: number | null;
  source_url?: string | null;
  valuation_date?: string | null;
  [key: string]: string | number | null | undefined;
}

export interface FeatureImportanceItem {
  feature: string;
  importance: number;
}

export interface DatasetSnapshotLog {
  id: string;
  timestamp: string;
  sourceName: string;
  mode: 'initial' | 'merge' | 'replace' | 'reset';
  playersBefore: number;
  playersAfter: number;
  clubsCount: number;
  validEtvCount: number;
  completenessPct: number;
  notes: string;
}

export interface ColumnQualityStat {
  column: string;
  label: string;
  category: string;
  validCount: number;
  missingCount: number;
  completenessPct: number;
}

export interface DatasetQualityReport {
  totalPlayers: number;
  totalClubs: number;
  clubs: string[];
  totalMetricColumns: number;
  overallCompletenessPct: number;
  coreCompletenessPct: number;
  validEtvCount: number;
  missingEtvCount: number;
  duplicateKeys: string[];
  columnStats: ColumnQualityStat[];
  warnings: {
    severity: 'warning' | 'info' | 'critical';
    title: string;
    detail: string;
  }[];
}

export interface StatDistribution {
  mean: number | null;
  median: number | null;
  std: number | null;
  min: number | null;
  max: number | null;
  sum: number | null;
  validCount: number;
}

export interface TeamStatRow {
  club: string;
  playerCount: number;
  metrics: Record<string, StatDistribution>;
}

export interface BestTeamStat {
  statistic: string;
  label: string;
  category: MetricCategory;
  bestTeam: string;
  bestValue: number;
  format: MetricFormat;
}

export interface ClusterPoint {
  id: string;
  playerName: string;
  club: string;
  position: string;
  primaryPosition: string;
  cluster: number;
  pc1: number;
  pc2: number;
  pc3: number;
  goals: number;
  assists: number;
  minutes: number;
  age: number | null;
}

export interface ClusterProfile {
  cluster: number;
  count: number;
  label: string;
  dominantPosition: string;
  avgAge: number | null;
  avgMinutes: number | null;
  avgGoals: number;
  avgAssists: number;
  topPlayers: string[];
}

export type ClusteringResult = { ready: false; reason: string } | {
  ready: true;
  kRange: { k: number; inertia: number; silhouette: number }[];
  optimalK: number;
  activeK: number;
  usedFeatures: string[];
  explainedVariance: [number, number, number];
  points: ClusterPoint[];
  profiles: ClusterProfile[];
};

export interface ValuationModelMetric {
  model: string;
  r2: number;
  mae: number;
  rmse: number;
  cvMae: number;
}

export interface ValuationResult {
  mode: 'trained' | 'reference';
  validEtvCount: number;
  totalPlayers: number;
  holdoutRows: number;
  modelComparison: ValuationModelMetric[];
  featureImportance: FeatureImportanceItem[];
  predictions: {
    id: string;
    playerName: string;
    club: string;
    position: string;
    age: number | null;
    actualEtv: number | null;
    estimatedEtv: number;
    delta: number | null;
  }[];
}
