export type SensorKey = 'mq2' | 'mq3' | 'mq4' | 'mq8' | 'mq135';

export const SENSOR_KEYS: SensorKey[] = ['mq2', 'mq3', 'mq4', 'mq8', 'mq135'];

export const SENSOR_META: Record<
  SensorKey,
  { key: SensorKey; label: string; gasHint: string; color: string }
> = {
  mq2: { key: 'mq2', label: 'MQ-2', gasHint: 'LPG · Asap · Gas Mudah Terbakar', color: 'var(--mq2)' },
  mq3: { key: 'mq3', label: 'MQ-3', gasHint: 'Alkohol · VOC Penguraian Organik', color: 'var(--mq3)' },
  mq4: { key: 'mq4', label: 'MQ-4', gasHint: 'Metana (CH4) · Anaerobik', color: 'var(--mq4)' },
  mq8: { key: 'mq8', label: 'MQ-8', gasHint: 'Hidrogen (H2) · Pembusukan', color: 'var(--mq8)' },
  mq135: { key: 'mq135', label: 'MQ-135', gasHint: 'CO2 · NH3 · Aktivitas Biologis', color: 'var(--mq135)' },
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
    color: 'var(--g0)',
  },
  G1: {
    code: 'G1',
    name: 'Lokasi 2 (Titik B)',
    description: 'Titik pengambilan sampel tanah lokasi ke-2 (U1–U5).',
    color: 'var(--g1)',
  },
  G2: {
    code: 'G2',
    name: 'Lokasi 3 (Titik C)',
    description: 'Titik pengambilan sampel tanah lokasi ke-3 (U1–U5).',
    color: 'var(--g2)',
  },
  G3: {
    code: 'G3',
    name: 'Lokasi 4 (Titik D)',
    description: 'Titik pengambilan sampel tanah lokasi ke-4 (U1–U5).',
    color: 'var(--g3)',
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
  sampleCount: number; // Target 45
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

export type SoilConditionCode = 'KERING' | 'SUBUR' | 'TERCEMAR' | 'RUSAK';

export const SOIL_CONDITION_CODES: SoilConditionCode[] = [
  'KERING',
  'SUBUR',
  'TERCEMAR',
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
    description: 'Semua sensor utama sangat dekat baseline (Δ MQ-135 < 15, tanpa gas alkohol/metana — minim aktivitas biologis).',
    color: 'var(--kelas-kering)',
  },
  SUBUR: {
    code: 'SUBUR',
    name: 'Tanah Normal / Subur',
    description: 'Parameter utama MQ-135 naik sehat dari baseline (aktivitas biologis), sementara MQ-3 (alkohol) dan MQ-4 (metana) tetap rendah.',
    color: 'var(--kelas-subur)',
  },
  TERCEMAR: {
    code: 'TERCEMAR',
    name: 'Tanah Tercemar',
    description: 'Parameter utama MQ-3 (alkohol/VOC) naik signifikan dari baseline. MQ-2 berperan sebagai validator.',
    color: 'var(--kelas-tercemar)',
  },
  RUSAK: {
    code: 'RUSAK',
    name: 'Tanah Rusak',
    description: 'Parameter utama MQ-4 (gas metana/CH4) naik signifikan dari baseline. MQ-2 berperan sebagai validator.',
    color: 'var(--kelas-rusak)',
  },
};

export interface SoilRuleThresholds {
  useDeltaBaseline: boolean;
  methaneMq4Threshold: number; // Parameter utama Tanah Rusak (MQ-4 metana)
  alcoholMq3Threshold: number; // Parameter utama Tanah Tercemar (MQ-3 alkohol)
  normalMq135Target: number; // Parameter utama Tanah Normal/Subur (MQ-135)
  mq2ValidatorThreshold: number; // MQ-2 sebagai validator saja (bukan pemicu utama)
}

export const DEFAULT_DELTA_RULE_THRESHOLDS: SoilRuleThresholds = {
  useDeltaBaseline: true,
  methaneMq4Threshold: 80,
  alcoholMq3Threshold: 80,
  normalMq135Target: 15,
  mq2ValidatorThreshold: 50,
};

export const DEFAULT_RAW_RULE_THRESHOLDS: SoilRuleThresholds = {
  useDeltaBaseline: false,
  methaneMq4Threshold: 360,
  alcoholMq3Threshold: 320,
  normalMq135Target: 220,
  mq2ValidatorThreshold: 340,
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
  delta_mq2?: number;
  delta_mq3?: number;
  delta_mq4?: number;
  delta_mq8?: number;
  delta_mq135?: number;
  MQ2_Validator: string;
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
  SUBUR: number;
  TERCEMAR: number;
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
  sensorDeltas: Record<SensorKey, number>;
  mq2ValidatedPct: number;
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
