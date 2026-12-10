import {
  ClassifiedSoilRow,
  ConditionProfileRow,
  LocationComparisonSummary,
  LocationDiagnosis,
  SENSOR_KEYS,
  SENSOR_META,
  SensorKey,
  SensorProfileRow,
  SOIL_CONDITION_CODES,
  SOIL_CONDITIONS,
  SOIL_GROUP_CODES,
  SoilClassificationResult,
  SoilClassSummary,
  SoilConditionCode,
  SoilGroupCode,
  SoilGroupConfig,
  SoilRuleThresholds,
} from '../types/sensor';

function computeConditionProfiles(rows: ClassifiedSoilRow[]): ConditionProfileRow[] {
  const buckets: Record<SoilConditionCode, ClassifiedSoilRow[]> = {
    KERING: [],
    MENGURAI: [],
    SUBUR: [],
    RUSAK: [],
  };

  for (const r of rows) {
    buckets[r.Predicted_Code].push(r);
  }

  return SENSOR_KEYS.map((key) => {
    const avgOf = (code: SoilConditionCode) => {
      const arr = buckets[code];
      if (!arr.length) return 0;
      const sum = arr.reduce((acc, item) => acc + item[key], 0);
      return Math.round((sum / arr.length) * 10) / 10;
    };

    return {
      sensor: SENSOR_META[key].label,
      sensorKey: key,
      KERING: avgOf('KERING'),
      MENGURAI: avgOf('MENGURAI'),
      SUBUR: avgOf('SUBUR'),
      RUSAK: avgOf('RUSAK'),
    };
  });
}

function buildSummary(rows: ClassifiedSoilRow[]): SoilClassSummary[] {
  const total = rows.length || 1;
  return SOIL_CONDITION_CODES.map((code) => {
    const count = rows.filter((r) => r.Predicted_Code === code).length;
    return {
      code,
      className: SOIL_CONDITIONS[code].name,
      count,
      percentage: Math.round((count / total) * 1000) / 10,
      color: SOIL_CONDITIONS[code].color,
    };
  });
}

function extractAvailableSessions(rows: ClassifiedSoilRow[]): string[] {
  return Array.from(new Set(rows.map((r) => r.session_code).filter(Boolean))).sort();
}

function resolveGroupCode(row: Record<string, string | number | undefined>): SoilGroupCode | null {
  const raw = String(row.group_code || row.session_code || '').trim().toUpperCase();
  if (raw.startsWith('G0')) return 'G0';
  if (raw.startsWith('G1')) return 'G1';
  if (raw.startsWith('G2')) return 'G2';
  if (raw.startsWith('G3')) return 'G3';
  return null;
}

/**
 * Summarizes each location (G0..G3): which sensor is highest and what the dominant soil condition is.
 */
function computeLocationDiagnoses(
  classifiedRows: ClassifiedSoilRow[],
  groups: Record<SoilGroupCode, SoilGroupConfig>
): LocationDiagnosis[] {
  const diagnoses: LocationDiagnosis[] = [];

  for (const locCode of SOIL_GROUP_CODES) {
    const locRows = classifiedRows.filter((r) => resolveGroupCode(r) === locCode);
    if (!locRows.length) continue;

    // Average of all 5 sensors at this location
    const sensorAverages = {} as Record<SensorKey, number>;
    let highestKey: SensorKey = 'mq2';
    let highestAvg = -1;

    for (const key of SENSOR_KEYS) {
      const avg =
        Math.round((locRows.reduce((s, r) => s + r[key], 0) / locRows.length) * 10) / 10;
      sensorAverages[key] = avg;
      if (avg > highestAvg) {
        highestAvg = avg;
        highestKey = key;
      }
    }

    // Dominant predicted soil condition at this location
    const counts: Record<SoilConditionCode, number> = {
      KERING: 0,
      MENGURAI: 0,
      SUBUR: 0,
      RUSAK: 0,
    };
    for (const r of locRows) {
      counts[r.Predicted_Code] += 1;
    }

    let domCode: SoilConditionCode = 'KERING';
    let domCount = -1;
    for (const c of SOIL_CONDITION_CODES) {
      if (counts[c] > domCount) {
        domCount = counts[c];
        domCode = c;
      }
    }

    const domPct = Math.round((domCount / locRows.length) * 1000) / 10;
    const condMeta = SOIL_CONDITIONS[domCode];
    const highestLabel = SENSOR_META[highestKey].label;

    let reasonSummary = `Sensor tertinggi ${highestLabel} (avg ${highestAvg}) → ${condMeta.name}.`;
    if (domCode === 'RUSAK') {
      reasonSummary = `Gas anaerobik tinggi (tertinggi ${highestLabel}: ${highestAvg}, MQ-4: ${sensorAverages.mq4}, MQ-8: ${sensorAverages.mq8}) → indikasi ${condMeta.name}.`;
    } else if (domCode === 'MENGURAI') {
      reasonSummary = `MQ-3 (${sensorAverages.mq3}) & MQ-135 (${sensorAverages.mq135}) menonjol (tertinggi ${highestLabel}) → indikasi ${condMeta.name}.`;
    } else if (domCode === 'SUBUR') {
      reasonSummary = `MQ-135 aktif (${sensorAverages.mq135}) sementara MQ-2/3/4/8 rendah → indikasi ${condMeta.name}.`;
    } else {
      reasonSummary = `Ke-5 sensor relatif rendah (tertinggi ${highestLabel}: ${highestAvg}) → indikasi ${condMeta.name}.`;
    }

    diagnoses.push({
      locationCode: locCode,
      locationName: groups[locCode]?.name || locCode,
      locationColor: groups[locCode]?.color || '#94a3b8',
      rowCount: locRows.length,
      dominantConditionCode: domCode,
      dominantConditionName: condMeta.name,
      dominantConditionColor: condMeta.color,
      dominantPct: domPct,
      highestSensorLabel: highestLabel,
      highestSensorKey: highestKey,
      highestSensorAvg: highestAvg,
      sensorAverages,
      reasonSummary,
    });
  }

  return diagnoses;
}

/**
 * Computes Baseline vs Sampling averages per location (G0..G3) and cross-location profiles.
 */
export function computeLocationComparisons(
  allRows: Record<string, string | number>[],
  groups: Record<SoilGroupCode, SoilGroupConfig>
): {
  perLocation: LocationComparisonSummary[];
  crossLocationSampling: SensorProfileRow[];
  crossLocationDelta: SensorProfileRow[];
} {
  const perLocation: LocationComparisonSummary[] = SOIL_GROUP_CODES.map((code) => {
    const groupRows = allRows.filter((r) => resolveGroupCode(r) === code);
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
      name: groups[code]?.name || code,
      color: groups[code]?.color || '#94a3b8',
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
 * Mode A — Rule-Based 4-Class Soil Condition Classifier (KERING / MENGURAI / SUBUR / RUSAK)
 * Evaluates all 5 sensors together for every row from any location (G0–G3).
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

    let code: SoilConditionCode = 'KERING';
    let confidence = 90;

    if (
      anaerobicPeak >= thresholds.anaerobicHighThreshold ||
      anaerobicAvg >= thresholds.anaerobicHighThreshold * 0.85
    ) {
      code = 'RUSAK';
      const margin = Math.min(1, (anaerobicPeak - thresholds.anaerobicHighThreshold * 0.8) / 220);
      confidence = Math.round((84 + Math.max(0, margin) * 15) * 10) / 10;
    } else if (
      v3 >= thresholds.decomposingMq3Threshold &&
      v135 >= thresholds.bioMq135Threshold * 0.85
    ) {
      code = 'MENGURAI';
      const margin = Math.min(1, (v3 - thresholds.decomposingMq3Threshold) / 200);
      confidence = Math.round((83 + Math.max(0, margin) * 16) * 10) / 10;
    } else if (
      v135 >= thresholds.bioMq135Threshold &&
      v2 < thresholds.cleanLowCeiling &&
      v3 < thresholds.cleanLowCeiling &&
      v4 < thresholds.cleanLowCeiling &&
      v8 < thresholds.cleanLowCeiling
    ) {
      code = 'SUBUR';
      const margin = Math.min(1, (v135 - thresholds.bioMq135Threshold) / 180);
      confidence = Math.round((85 + Math.max(0, margin) * 14) * 10) / 10;
    } else {
      code = 'KERING';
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
      Predicted_Class: SOIL_CONDITIONS[code].name,
      Confidence: Math.min(99.5, Math.max(60, confidence)),
    };
  });

  return {
    mode: 'rule',
    totalProcessed: classified.length,
    rows: classified,
    summary: buildSummary(classified),
    conditionProfiles: computeConditionProfiles(classified),
    locationDiagnoses: computeLocationDiagnoses(classified, groups),
    availableSessions: extractAvailableSessions(classified),
  };
}

function normalizeLabelToConditionCode(rawLabel: string): SoilConditionCode {
  const upper = rawLabel.trim().toUpperCase();
  if (upper.startsWith('G3') || upper.includes('RUSAK') || upper.includes('BUSUK')) return 'RUSAK';
  if (upper.startsWith('G2') || upper.includes('SUBUR')) return 'SUBUR';
  if (upper.startsWith('G1') || upper.includes('MENGURAI') || upper.includes('KOMPOS')) {
    return 'MENGURAI';
  }
  return 'KERING';
}

/**
 * Mode B — Client-Side K-Nearest Neighbors (Euclidean Distance across all 5 MQ sensors)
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
      code: normalizeLabelToConditionCode(String(r[labelColumn])),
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

    const weights: Record<SoilConditionCode, number> = {
      KERING: 0,
      MENGURAI: 0,
      SUBUR: 0,
      RUSAK: 0,
    };
    let totalW = 0;
    for (const n of nearest) {
      const w = 1 / (n.dist + 1e-6);
      weights[n.code] += w;
      totalW += w;
    }

    let bestCode: SoilConditionCode = nearest[0].code;
    let bestW = -1;
    for (const code of SOIL_CONDITION_CODES) {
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
      Predicted_Class: SOIL_CONDITIONS[bestCode].name,
      Confidence: confidence,
    };
  });

  return {
    mode: 'knn',
    totalProcessed: classified.length,
    rows: classified,
    summary: buildSummary(classified),
    conditionProfiles: computeConditionProfiles(classified),
    locationDiagnoses: computeLocationDiagnoses(classified, groups),
    availableSessions: extractAvailableSessions(classified),
  };
}
