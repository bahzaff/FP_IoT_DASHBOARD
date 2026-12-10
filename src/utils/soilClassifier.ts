import {
  ClassifiedSoilRow,
  LocationComparisonSummary,
  SENSOR_KEYS,
  SENSOR_META,
  SensorProfileRow,
  SOIL_GROUP_CODES,
  SoilClassificationResult,
  SoilClassSummary,
  SoilGroupCode,
  SoilGroupConfig,
  SoilRuleThresholds,
} from '../types/sensor';

function formatGroupLabel(
  code: SoilGroupCode,
  groups: Record<SoilGroupCode, SoilGroupConfig>
): string {
  return `${code} — ${groups[code]?.name ?? code}`;
}

export function computeClassSensorProfiles(rows: ClassifiedSoilRow[]): SensorProfileRow[] {
  const buckets: Record<SoilGroupCode, ClassifiedSoilRow[]> = {
    G0: [],
    G1: [],
    G2: [],
    G3: [],
  };

  for (const r of rows) {
    buckets[r.Predicted_Code].push(r);
  }

  return SENSOR_KEYS.map((key) => {
    const avgOf = (code: SoilGroupCode) => {
      const arr = buckets[code];
      if (!arr.length) return 0;
      const sum = arr.reduce((acc, item) => acc + item[key], 0);
      return Math.round((sum / arr.length) * 10) / 10;
    };

    return {
      sensor: SENSOR_META[key].label,
      sensorKey: key,
      G0: avgOf('G0'),
      G1: avgOf('G1'),
      G2: avgOf('G2'),
      G3: avgOf('G3'),
    };
  });
}

function buildSummary(
  rows: ClassifiedSoilRow[],
  groups: Record<SoilGroupCode, SoilGroupConfig>
): SoilClassSummary[] {
  const total = rows.length || 1;
  return SOIL_GROUP_CODES.map((code) => {
    const count = rows.filter((r) => r.Predicted_Code === code).length;
    return {
      code,
      className: formatGroupLabel(code, groups),
      count,
      percentage: Math.round((count / total) * 1000) / 10,
      color: groups[code].color,
    };
  });
}

function extractAvailableSessions(rows: ClassifiedSoilRow[]): string[] {
  return Array.from(new Set(rows.map((r) => r.session_code).filter(Boolean))).sort();
}

/**
 * Computes Baseline vs Sampling averages per location (G0..G3) and cross-location profiles.
 * Baseline is derived from `phase === 'baseline'` rows if available, otherwise from `base_mq*` columns.
 */
export function computeLocationComparisons(
  allRows: Record<string, string | number>[],
  groups: Record<SoilGroupCode, SoilGroupConfig>
): {
  perLocation: LocationComparisonSummary[];
  crossLocationSampling: SensorProfileRow[];
  crossLocationDelta: SensorProfileRow[];
} {
  const resolveGroup = (row: Record<string, string | number>): SoilGroupCode | null => {
    const raw = String(row.group_code || row.session_code || '').trim().toUpperCase();
    if (raw.startsWith('G0')) return 'G0';
    if (raw.startsWith('G1')) return 'G1';
    if (raw.startsWith('G2')) return 'G2';
    if (raw.startsWith('G3')) return 'G3';
    return null;
  };

  const perLocation: LocationComparisonSummary[] = SOIL_GROUP_CODES.map((code) => {
    const groupRows = allRows.filter((r) => resolveGroup(r) === code);
    const baselineRows = groupRows.filter(
      (r) => String(r.phase || '').toLowerCase().trim() === 'baseline'
    );
    const samplingRows = groupRows.filter((r) => {
      const ph = String(r.phase || '').toLowerCase().trim();
      return ph === 'sampling' || ph === '';
    });

    const hasInlineBase = samplingRows.some(
      (r) => r.base_mq2 !== undefined && Number(r.base_mq2) > 0
    );
    const hasBaseline = baselineRows.length > 0 || hasInlineBase;

    const points = SENSOR_KEYS.map((key) => {
      const samplingAvg =
        samplingRows.length > 0
          ? Math.round(
              (samplingRows.reduce((s, r) => s + (Number(r[key]) || 0), 0) /
                samplingRows.length) *
                10
            ) / 10
          : 0;

      let baselineAvg = 0;
      if (baselineRows.length > 0) {
        baselineAvg =
          Math.round(
            (baselineRows.reduce((s, r) => s + (Number(r[key]) || 0), 0) /
              baselineRows.length) *
              10
          ) / 10;
      } else if (hasInlineBase) {
        const validBaseRows = samplingRows.filter((r) => Number(r[`base_${key}`]) > 0);
        baselineAvg =
          validBaseRows.length > 0
            ? Math.round(
                (validBaseRows.reduce((s, r) => s + (Number(r[`base_${key}`]) || 0), 0) /
                  validBaseRows.length) *
                  10
              ) / 10
            : 0;
      }

      const delta = hasBaseline ? Math.round((samplingAvg - baselineAvg) * 10) / 10 : 0;
      const pctDelta =
        hasBaseline && baselineAvg > 0
          ? Math.round(((samplingAvg - baselineAvg) / baselineAvg) * 1000) / 10
          : 0;

      return {
        sensor: SENSOR_META[key].label,
        sensorKey: key,
        baseline: baselineAvg,
        sampling: samplingAvg,
        delta,
        pctDelta,
      };
    });

    return {
      code,
      name: groups[code]?.name ?? code,
      color: groups[code]?.color ?? '#94a3b8',
      samplingCount: samplingRows.length,
      baselineCount: baselineRows.length,
      hasBaseline,
      points,
    };
  });

  const crossLocationSampling: SensorProfileRow[] = SENSOR_KEYS.map((key, idx) => ({
    sensor: SENSOR_META[key].label,
    sensorKey: key,
    G0: perLocation[0].points[idx].sampling,
    G1: perLocation[1].points[idx].sampling,
    G2: perLocation[2].points[idx].sampling,
    G3: perLocation[3].points[idx].sampling,
  }));

  const crossLocationDelta: SensorProfileRow[] = SENSOR_KEYS.map((key, idx) => ({
    sensor: SENSOR_META[key].label,
    sensorKey: key,
    G0: perLocation[0].points[idx].delta,
    G1: perLocation[1].points[idx].delta,
    G2: perLocation[2].points[idx].delta,
    G3: perLocation[3].points[idx].delta,
  }));

  return {
    perLocation,
    crossLocationSampling,
    crossLocationDelta,
  };
}

/**
 * Mode A — Rule-Based 4-Class Soil Classifier (G0–G3)
 * Supports raw sensor values OR delta against Baseline Awal (when base_mq* columns exist).
 */
export function runSoilRuleClassification(
  inputRows: Record<string, string | number>[],
  thresholds: SoilRuleThresholds,
  groups: Record<SoilGroupCode, SoilGroupConfig>
): SoilClassificationResult {
  const classified: ClassifiedSoilRow[] = inputRows.map((row, idx) => {
    const mq2 = Number(row.mq2) || 0;
    const mq3 = Number(row.mq3) || 0;
    const mq4 = Number(row.mq4) || 0;
    const mq8 = Number(row.mq8) || 0;
    const mq135 = Number(row.mq135) || 0;

    // Optional delta evaluation against baseline columns
    const getVal = (val: number, baseKey: string, fallbackBase: number) => {
      if (!thresholds.useDeltaBaseline) return val;
      const base = Number(row[baseKey]);
      return Number.isFinite(base) && base > 0 ? val - base : val - fallbackBase;
    };

    const v2 = getVal(mq2, 'base_mq2', 120);
    const v3 = getVal(mq3, 'base_mq3', 110);
    const v4 = getVal(mq4, 'base_mq4', 105);
    const v8 = getVal(mq8, 'base_mq8', 115);
    const v135 = getVal(mq135, 'base_mq135', 225);

    const anaerobicAvg = (v4 + v8 + v2) / 3;
    const anaerobicPeak = Math.max(v4, v8, v2);

    let code: SoilGroupCode = 'G0';
    let confidence = 90;

    // G3: Tanah Rusak — MQ-4, MQ-8, MQ-2 tinggi (anaerobik/membusuk) & MQ-135 ikut naik
    if (
      anaerobicPeak >= thresholds.anaerobicHighThreshold ||
      anaerobicAvg >= thresholds.anaerobicHighThreshold * 0.85
    ) {
      code = 'G3';
      const margin = Math.min(1, (anaerobicPeak - thresholds.anaerobicHighThreshold * 0.8) / 220);
      confidence = Math.round((84 + Math.max(0, margin) * 15) * 10) / 10;
    }
    // G1: Tanah Mengurai — MQ-3 tinggi & MQ-135 sedang-tinggi
    else if (
      v3 >= thresholds.decomposingMq3Threshold &&
      v135 >= thresholds.bioMq135Threshold * 0.85
    ) {
      code = 'G1';
      const margin = Math.min(1, (v3 - thresholds.decomposingMq3Threshold) / 200);
      confidence = Math.round((83 + Math.max(0, margin) * 16) * 10) / 10;
    }
    // G2: Tanah Subur — MQ-135 sedang-tinggi, sementara MQ-2/3/4/8 rendah
    else if (
      v135 >= thresholds.bioMq135Threshold &&
      v2 < thresholds.cleanLowCeiling &&
      v3 < thresholds.cleanLowCeiling &&
      v4 < thresholds.cleanLowCeiling &&
      v8 < thresholds.cleanLowCeiling
    ) {
      code = 'G2';
      const margin = Math.min(1, (v135 - thresholds.bioMq135Threshold) / 180);
      confidence = Math.round((85 + Math.max(0, margin) * 14) * 10) / 10;
    }
    // G0: Tanah Kering — Semua sensor rendah
    else {
      code = 'G0';
      const maxAll = Math.max(v2, v3, v4, v8);
      const closeness = Math.max(0, 1 - maxAll / Math.max(1, thresholds.cleanLowCeiling));
      confidence = Math.round((82 + closeness * 16) * 10) / 10;
    }

    return {
      ...row,
      __index: idx + 1,
      timestamp: String(row.timestamp ?? `Row_${idx + 1}`),
      session_code: String(row.session_code ?? 'UNLABELED'),
      phase: String(row.phase ?? 'sampling'),
      mq2,
      mq3,
      mq4,
      mq8,
      mq135,
      Predicted_Code: code,
      Predicted_Class: formatGroupLabel(code, groups),
      Confidence: Math.min(99.5, Math.max(60, confidence)),
    };
  });

  return {
    mode: 'rule',
    totalProcessed: classified.length,
    rows: classified,
    summary: buildSummary(classified, groups),
    sensorProfiles: computeClassSensorProfiles(classified),
    availableSessions: extractAvailableSessions(classified),
  };
}

function normalizeLabelToGroupCode(rawLabel: string): SoilGroupCode {
  const upper = rawLabel.trim().toUpperCase();
  if (upper.startsWith('G3') || upper.includes('RUSAK') || upper.includes('BUSUK')) return 'G3';
  if (upper.startsWith('G2') || upper.includes('SUBUR')) return 'G2';
  if (upper.startsWith('G1') || upper.includes('MENGURAI') || upper.includes('KOMPOS')) return 'G1';
  return 'G0';
}

/**
 * Mode B — Client-Side K-Nearest Neighbors (Euclidean Distance across 5 MQ sensors)
 */
export function runSoilKnnClassification(
  testRows: Record<string, string | number>[],
  trainRows: Record<string, string | number>[],
  labelColumn: string,
  groups: Record<SoilGroupCode, SoilGroupConfig>,
  k = 5,
  normalize = true
): SoilClassificationResult {
  if (!trainRows.length) {
    throw new Error('Dataset training KNN kosong.');
  }

  // Min-Max normalization bounds
  const mins: Record<string, number> = {};
  const maxs: Record<string, number> = {};
  for (const key of SENSOR_KEYS) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const r of [...trainRows, ...testRows]) {
      const v = Number(r[key]);
      if (Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    mins[key] = Number.isFinite(lo) ? lo : 0;
    maxs[key] = Number.isFinite(hi) && hi > lo ? hi : mins[key] + 1;
  }

  const toVec = (r: Record<string, string | number>): number[] =>
    SENSOR_KEYS.map((key) => {
      const val = Number(r[key]) || 0;
      if (!normalize) return val;
      return (val - mins[key]) / (maxs[key] - mins[key]);
    });

  const preparedTrain = trainRows
    .filter((r) => r[labelColumn] !== undefined && String(r[labelColumn]).trim() !== '')
    .map((r) => ({
      vec: toVec(r),
      code: normalizeLabelToGroupCode(String(r[labelColumn])),
    }));

  if (!preparedTrain.length) {
    throw new Error(`Kolom label "${labelColumn}" kosong pada dataset training.`);
  }

  const effK = Math.max(1, Math.min(k, preparedTrain.length));

  const classified: ClassifiedSoilRow[] = testRows.map((row, idx) => {
    const vec = toVec(row);
    const dists = preparedTrain.map((tr) => {
      let sumSq = 0;
      for (let i = 0; i < vec.length; i++) {
        const d = vec[i] - tr.vec[i];
        sumSq += d * d;
      }
      return { code: tr.code, dist: Math.sqrt(sumSq) };
    });

    dists.sort((a, b) => a.dist - b.dist);
    const nearest = dists.slice(0, effK);

    const weights: Record<SoilGroupCode, number> = { G0: 0, G1: 0, G2: 0, G3: 0 };
    let totalW = 0;
    for (const n of nearest) {
      const w = 1 / (n.dist + 1e-6);
      weights[n.code] += w;
      totalW += w;
    }

    let bestCode: SoilGroupCode = nearest[0].code;
    let bestW = -1;
    for (const code of SOIL_GROUP_CODES) {
      if (weights[code] > bestW) {
        bestW = weights[code];
        bestCode = code;
      }
    }

    const confidence = Math.min(100, Math.round((bestW / (totalW || 1)) * 1000) / 10);

    return {
      ...row,
      __index: idx + 1,
      timestamp: String(row.timestamp ?? `Row_${idx + 1}`),
      session_code: String(row.session_code ?? 'UNLABELED'),
      phase: String(row.phase ?? 'sampling'),
      mq2: Number(row.mq2) || 0,
      mq3: Number(row.mq3) || 0,
      mq4: Number(row.mq4) || 0,
      mq8: Number(row.mq8) || 0,
      mq135: Number(row.mq135) || 0,
      Predicted_Code: bestCode,
      Predicted_Class: formatGroupLabel(bestCode, groups),
      Confidence: confidence,
    };
  });

  return {
    mode: 'knn',
    totalProcessed: classified.length,
    rows: classified,
    summary: buildSummary(classified, groups),
    sensorProfiles: computeClassSensorProfiles(classified),
    availableSessions: extractAvailableSessions(classified),
  };
}
