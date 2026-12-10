export type SensorKey = 'mq2' | 'mq3' | 'mq4' | 'mq8' | 'mq135';

export const SENSOR_KEYS: SensorKey[] = ['mq2', 'mq3', 'mq4', 'mq8', 'mq135'];

export const SENSOR_META: Record<
  SensorKey,
  { key: SensorKey; label: string; gasHint: string; color: string }
> = {
  mq2: { key: 'mq2', label: 'MQ-2', gasHint: 'LPG · Asap · Gas Mudah Terbakar', color: '#f97316' },
  mq3: { key: 'mq3', label: 'MQ-3', gasHint: 'Alkohol · VOC Penguraian Organik', color: '#38bdf8' },
  mq4: { key: 'mq4', label: 'MQ-4', gasHint: 'Metana (CH4) · Anaerobik', color: '#10b981' },
  mq8: { key: 'mq8', label: 'MQ-8', gasHint: 'Hidrogen (H2) · Pembusukan', color: '#eab308' },
  mq135: { key: 'mq135', label: 'MQ-135', gasHint: 'CO2 · NH3 · Aktivitas Biologis', color: '#a855f7' },
};

export type SoilGroupCode = 'G0' | 'G1' | 'G2' | 'G3';

export const SOIL_GROUP_CODES: SoilGroupCode[] = ['G0', 'G1', 'G2', 'G3'];

export interface SoilGroupConfig {
  code: SoilGroupCode;
  name: string;
  description: string;
  color: string;
}

export const DEFAULT_SOIL_GROUPS: Record<SoilGroupCode, SoilGroupConfig> = {
  G0: {
    code: 'G0',
    name: 'Lokasi 1 (Titik A)',
    description: 'Titik pengambilan sampel tanah lokasi ke-1 (U1–U5).',
    color: '#94a3b8', // Slate / Gray
  },
  G1: {
    code: 'G1',
    name: 'Lokasi 2 (Titik B)',
    description: 'Titik pengambilan sampel tanah lokasi ke-2 (U1–U5).',
    color: '#3b82f6', // Blue
  },
  G2: {
    code: 'G2',
    name: 'Lokasi 3 (Titik C)',
    description: 'Titik pengambilan sampel tanah lokasi ke-3 (U1–U5).',
    color: '#10b981', // Emerald / Green
  },
  G3: {
    code: 'G3',
    name: 'Lokasi 4 (Titik D)',
    description: 'Titik pengambilan sampel tanah lokasi ke-4 (U1–U5).',
    color: '#f43f5e', // Rose / Red
  },
};

export type SessionCode =
  | 'G0_U1'
  | 'G0_U2'
  | 'G0_U3'
  | 'G0_U4'
  | 'G0_U5'
  | 'G1_U1'
  | 'G1_U2'
  | 'G1_U3'
  | 'G1_U4'
  | 'G1_U5'
  | 'G2_U1'
  | 'G2_U2'
  | 'G2_U3'
  | 'G2_U4'
  | 'G2_U5'
  | 'G3_U1'
  | 'G3_U2'
  | 'G3_U3'
  | 'G3_U4'
  | 'G3_U5';

export const ALL_SESSION_CODES: SessionCode[] = [
  'G0_U1',
  'G0_U2',
  'G0_U3',
  'G0_U4',
  'G0_U5',
  'G1_U1',
  'G1_U2',
  'G1_U3',
  'G1_U4',
  'G1_U5',
  'G2_U1',
  'G2_U2',
  'G2_U3',
  'G2_U4',
  'G2_U5',
  'G3_U1',
  'G3_U2',
  'G3_U3',
  'G3_U4',
  'G3_U5',
];

export function getGroupFromSession(code: SessionCode): SoilGroupCode {
  return code.slice(0, 2) as SoilGroupCode;
}

export type ExperimentPhase = 'idle' | 'preheating' | 'baseline' | 'sampling' | 'purging';

export interface FiveSensorValues {
  mq2: number;
  mq3: number;
  mq4: number;
  mq8: number;
  mq135: number;
}

export interface SensorReadingRow extends FiveSensorValues {
  id: string;
  timestamp: string; // Local ISO e.g. 2026-12-08T16:50:00
  timeLabel: string; // HH:mm:ss
  session_code: SessionCode;
  group_code: SoilGroupCode;
  phase: ExperimentPhase;
  base_mq2?: number;
  base_mq3?: number;
  base_mq4?: number;
  base_mq8?: number;
  base_mq135?: number;
}

export interface SessionLogEntry {
  sessionNumber: number; // 1..12
  code: SessionCode;
  groupCode: SoilGroupCode;
  date: string;
  location: string;
  startTime: string;
  endTime: string;
  baseline: FiveSensorValues | null;
  purgingDurationSec: number;
  sampleCount: number; // Target 90
  baselineCount: number; // Target 15
  notes: string;
  completed: boolean;
}

export type ConnectionMode = 'wifi' | 'serial' | 'simulator' | 'disconnected';
export type WifiTransport = 'local_endpoint' | 'websocket' | 'http_poll';
export type BaudRate = 9600 | 115200;

export interface RawPayloadLog {
  id: string;
  time: string;
  source: ConnectionMode;
  raw: string;
  valid: boolean;
  error?: string;
}

export interface SensorStatsItem {
  key: SensorKey;
  current: number;
  deltaFromBaseline: number | null;
  pctFromBaseline: number | null;
  min: number;
  max: number;
  avg: number;
  sum: number;
  count: number;
}

// Classification types
export type ClassificationMode = 'rule' | 'knn';

export type SoilConditionCode = 'KERING' | 'MENGURAI' | 'SUBUR' | 'RUSAK';

export const SOIL_CONDITION_CODES: SoilConditionCode[] = [
  'KERING',
  'MENGURAI',
  'SUBUR',
  'RUSAK',
];

export interface SoilConditionMeta {
  code: SoilConditionCode;
  name: string;
  description: string;
  color: string;
}

export const SOIL_CONDITIONS: Record<SoilConditionCode, SoilConditionMeta> = {
  KERING: {
    code: 'KERING',
    name: 'Tanah Kering',
    description: 'Semua 5 sensor rendah (mendekati baseline, minim aktivitas penguraian).',
    color: '#94a3b8', // Slate
  },
  MENGURAI: {
    code: 'MENGURAI',
    name: 'Tanah Mengurai',
    description: 'MQ-3 tinggi & MQ-135 sedang–tinggi (proses penguraian organik/kompos).',
    color: '#3b82f6', // Blue
  },
  SUBUR: {
    code: 'SUBUR',
    name: 'Tanah Subur',
    description: 'MQ-135 sedang–tinggi, sementara MQ-2, MQ-3, MQ-4, MQ-8 rendah (matang & sehat).',
    color: '#10b981', // Emerald
  },
  RUSAK: {
    code: 'RUSAK',
    name: 'Tanah Rusak',
    description: 'MQ-4, MQ-8, & MQ-2 tinggi, MQ-135 ikut naik (terlalu basah/anaerobik/membusuk).',
    color: '#f43f5e', // Rose
  },
};

export interface SoilRuleThresholds {
  useDeltaBaseline: boolean;
  anaerobicHighThreshold: number; // MQ-4 / MQ-8 / MQ-2 high -> G3 Tanah Rusak
  decomposingMq3Threshold: number; // MQ-3 high -> G1 Tanah Mengurai
  bioMq135Threshold: number; // MQ-135 medium-high -> G1 / G2
  cleanLowCeiling: number; // Max ceiling for MQ-2/3/4/8 in G2 Tanah Subur
}

export const DEFAULT_RAW_RULE_THRESHOLDS: SoilRuleThresholds = {
  useDeltaBaseline: false,
  anaerobicHighThreshold: 360,
  decomposingMq3Threshold: 300,
  bioMq135Threshold: 330,
  cleanLowCeiling: 260,
};

export const DEFAULT_DELTA_RULE_THRESHOLDS: SoilRuleThresholds = {
  useDeltaBaseline: true,
  anaerobicHighThreshold: 220,
  decomposingMq3Threshold: 170,
  bioMq135Threshold: 110,
  cleanLowCeiling: 120,
};

export interface CsvImportSummary {
  fileName: string;
  totalRows: number;
  samplingRowsCount: number;
  hasPhaseColumn: boolean;
  hasSessionColumn: boolean;
  hasBaselineColumns: boolean;
  missingCellsHandled: number;
  allColumns: string[];
  rows: Record<string, string | number>[];
}

export interface ClassifiedSoilRow extends Record<string, string | number | undefined> {
  __index: number;
  timestamp: string;
  session_code: string;
  phase: string;
  mq2: number;
  mq3: number;
  mq4: number;
  mq8: number;
  mq135: number;
  Predicted_Code: SoilConditionCode;
  Predicted_Class: string;
  Confidence: number;
}

export interface SoilClassSummary {
  code: SoilConditionCode;
  className: string;
  count: number;
  percentage: number;
  color: string;
}

export interface SensorProfileRow {
  sensor: string;
  sensorKey: SensorKey;
  G0: number;
  G1: number;
  G2: number;
  G3: number;
}

export interface ConditionProfileRow {
  sensor: string;
  sensorKey: SensorKey;
  KERING: number;
  MENGURAI: number;
  SUBUR: number;
  RUSAK: number;
}

export interface LocationDiagnosis {
  locationCode: SoilGroupCode;
  locationName: string;
  locationColor: string;
  rowCount: number;
  dominantConditionCode: SoilConditionCode;
  dominantConditionName: string;
  dominantConditionColor: string;
  dominantPct: number;
  highestSensorLabel: string;
  highestSensorKey: SensorKey;
  highestSensorAvg: number;
  sensorAverages: Record<SensorKey, number>;
  reasonSummary: string;
}

export interface SoilClassificationResult {
  mode: ClassificationMode;
  totalProcessed: number;
  rows: ClassifiedSoilRow[];
  summary: SoilClassSummary[];
  conditionProfiles: ConditionProfileRow[];
  locationDiagnoses: LocationDiagnosis[];
  availableSessions: string[];
}

export interface LocationBaselineSamplingPoint {
  sensor: string;
  sensorKey: SensorKey;
  baseline: number;
  sampling: number;
  delta: number;
  pctDelta: number;
}

export interface LocationComparisonSummary {
  code: SoilGroupCode;
  name: string;
  color: string;
  samplingCount: number;
  baselineCount: number;
  hasBaseline: boolean;
  points: LocationBaselineSamplingPoint[];
}
