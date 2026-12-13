import {
  ClassifiedSoilRow,
  ConditionProfileRow,
  FiveSensorValues,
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
    SUBUR: [],
    TERCEMAR: [],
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
      SUBUR: avgOf('SUBUR'),
      TERCEMAR: avgOf('TERCEMAR'),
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
 * Builds per-session and per-group baseline averages from any `phase === 'baseline'` rows
 * or inline `base_mq*` columns so delta (Sampling - Baseline) is always accurate.
 */
function buildBaselineLookup(allRows: Record<string, string | number>[]) {
  const bySession: Record<string, FiveSensorValues> = {};
  const byGroup: Record<string, FiveSensorValues> = {};
  const sessionMinFallback: Record<string, FiveSensorValues> = {};

  const avgSensorGroup = (rows: Record<string, string | number>[]): FiveSensorValues => {
    const out = {} as FiveSensorValues;
    for (const k of SENSOR_KEYS) {
      out[k] =
        rows.length > 0
          ? Math.round((rows.reduce((s, r) => s + (Number(r[k]) || 0), 0) / rows.length) * 10) / 10
          : 0;
    }
    return out;
  };

  // 1. Group explicit `phase === 'baseline'` rows by session_code and group_code
  const baseBySessionBuckets: Record<string, Record<string, string | number>[]> = {};
  const baseByGroupBuckets: Record<string, Record<string, string | number>[]> = {};
  const allBySessionBuckets: Record<string, Record<string, string | number>[]> = {};

  for (const r of allRows) {
    const sc = String(r.session_code || 'UNLABELED').trim();
    const gc = resolveGroupCode(r) || sc.slice(0, 2);
    const ph = String(r.phase || '').toLowerCase().trim();

    if (!allBySessionBuckets[sc]) allBySessionBuckets[sc] = [];
    allBySessionBuckets[sc].push(r);

    if (ph === 'baseline') {
      if (!baseBySessionBuckets[sc]) baseBySessionBuckets[sc] = [];
      baseBySessionBuckets[sc].push(r);

      if (!baseByGroupBuckets[gc]) baseByGroupBuckets[gc] = [];
      baseByGroupBuckets[gc].push(r);
    }
  }

  for (const [sc, list] of Object.entries(baseBySessionBuckets)) {
    bySession[sc] = avgSensorGroup(list);
  }
  for (const [gc, list] of Object.entries(baseByGroupBuckets)) {
    byGroup[gc] = avgSensorGroup(list);
  }

  // Fallback: minimum observed reading per session so high-baseline sensors are never compared against 0
  for (const [sc, list] of Object.entries(allBySessionBuckets)) {
    const mins = {} as FiveSensorValues;
    for (const k of SENSOR_KEYS) {
      let m = Infinity;
      for (const r of list) {
        const v = Number(r[k]);
        if (Number.isFinite(v) && v < m) m = v;
      }
      mins[k] = Number.isFinite(m) ? m : 0;
    }
    sessionMinFallback[sc] = mins;
  }

  const getBaselineForRow = (row: Record<string, string | number>): FiveSensorValues => {
    const sc = String(row.session_code || 'UNLABELED').trim();
    const gc = resolveGroupCode(row) || sc.slice(0, 2);
    const out = {} as FiveSensorValues;

    for (const k of SENSOR_KEYS) {
      const inlineBase = Number(row[`base_${k}`]);
      if (Number.isFinite(inlineBase) && inlineBase > 0) {
        out[k] = inlineBase;
      } else if (bySession[sc] && bySession[sc][k] > 0) {
        out[k] = bySession[sc][k];
      } else if (byGroup[gc] && byGroup[gc][k] > 0) {
        out[k] = byGroup[gc][k];
      } else {
        out[k] = sessionMinFallback[sc]?.[k] ?? 0;
      }
    }
    return out;
  };

  return { getBaselineForRow };
}

/**
 * Summarizes each location (G0..G3): sensor averages, baseline gaps (Δ), MQ-2 validation,
 * and dominant soil condition.
 */
function computeLocationDiagnoses(
  classifiedRows: ClassifiedSoilRow[],
  groups: Record<SoilGroupCode, SoilGroupConfig>
): LocationDiagnosis[] {
  const diagnoses: LocationDiagnosis[] = [];

  for (const locCode of SOIL_GROUP_CODES) {
    const locRows = classifiedRows.filter((r) => resolveGroupCode(r) === locCode);
    if (!locRows.length) continue;

    const sensorAverages = {} as Record<SensorKey, number>;
    const sensorDeltas = {} as Record<SensorKey, number>;

    // Track highest gap Δ among primary sensors (MQ-3, MQ-4, MQ-135, MQ-8)
    let highestKey: SensorKey = 'mq135';
    let highestDelta = -Infinity;

    for (const key of SENSOR_KEYS) {
      const avg =
        Math.round((locRows.reduce((s, r) => s + r[key], 0) / locRows.length) * 10) / 10;
      const dKey = `delta_${key}` as keyof ClassifiedSoilRow;
      const dAvg =
        Math.round(
          (locRows.reduce((s, r) => s + (Number(r[dKey]) || 0), 0) / locRows.length) * 10
        ) / 10;

      sensorAverages[key] = avg;
      sensorDeltas[key] = dAvg;

      if (key !== 'mq2' && dAvg > highestDelta) {
        highestDelta = dAvg;
        highestKey = key;
      }
    }

    const counts: Record<SoilConditionCode, number> = {
      KERING: 0,
      SUBUR: 0,
      TERCEMAR: 0,
      RUSAK: 0,
    };
    let mq2ValidatedCount = 0;
    for (const r of locRows) {
      counts[r.Predicted_Code] += 1;
      if (r.MQ2_Validator === 'Tervalidasi MQ-2') mq2ValidatedCount += 1;
    }

    let domCode: SoilConditionCode = 'SUBUR';
    let domCount = -1;
    for (const c of SOIL_CONDITION_CODES) {
      if (counts[c] > domCount) {
        domCount = counts[c];
        domCode = c;
      }
    }

    const domPct = Math.round((domCount / locRows.length) * 1000) / 10;
    const mq2ValidatedPct = Math.round((mq2ValidatedCount / locRows.length) * 1000) / 10;
    const condMeta = SOIL_CONDITIONS[domCode];
    const highestLabel = SENSOR_META[highestKey].label;
    const fmtD = (v: number) => (v >= 0 ? `+${v}` : `${v}`);

    let reasonSummary = '';
    if (domCode === 'RUSAK') {
      reasonSummary = `Gap metana MQ-4 tinggi (${fmtD(sensorDeltas.mq4)} vs baseline) → ${condMeta.name}. Validator MQ-2: ${fmtD(sensorDeltas.mq2)} (${mq2ValidatedPct}% tervalidasi).`;
    } else if (domCode === 'TERCEMAR') {
      reasonSummary = `Gap alkohol/VOC MQ-3 tinggi (${fmtD(sensorDeltas.mq3)} vs baseline) → ${condMeta.name}. Validator MQ-2: ${fmtD(sensorDeltas.mq2)} (${mq2ValidatedPct}% tervalidasi).`;
    } else if (domCode === 'KERING') {
      reasonSummary = `Semua sensor sangat dekat baseline (Δ MQ-135 ${fmtD(sensorDeltas.mq135)}, MQ-3 ${fmtD(sensorDeltas.mq3)}, MQ-4 ${fmtD(sensorDeltas.mq4)}) — minim aktivitas biologis → ${condMeta.name}.`;
    } else {
      reasonSummary = `MQ-135 aktif sehat (${fmtD(sensorDeltas.mq135)} vs baseline), sementara gap MQ-3 (${fmtD(sensorDeltas.mq3)}) & MQ-4 (${fmtD(sensorDeltas.mq4)}) rendah → ${condMeta.name}.`;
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
      highestSensorAvg: sensorDeltas[highestKey],
      sensorAverages,
      sensorDeltas,
      mq2ValidatedPct,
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
 * Mode A — Rule-Based 3-Class Soil Classifier (Gap Sampling − Baseline, MQ-2 as Validator Only)
 * - Tanah Rusak: Parameter utama MQ-4 (metana) tinggi
 * - Tanah Tercemar: Parameter utama MQ-3 (alkohol/VOC) tinggi
 * - Tanah Normal / Subur: Parameter utama MQ-135 baik & MQ-3/MQ-4 rendah
 * - MQ-2: Validator penguat keyakinan (tidak pernah memicu Tanah Rusak sendirian!)
 */
export function runSoilRuleClassification(
  inputRows: Record<string, string | number>[],
  thresholds: SoilRuleThresholds,
  groups: Record<SoilGroupCode, SoilGroupConfig>,
  allContextRows?: Record<string, string | number>[]
): SoilClassificationResult {
  const { getBaselineForRow } = buildBaselineLookup(allContextRows ?? inputRows);

  const classified: ClassifiedSoilRow[] = inputRows.map((row, idx) => {
    const mq2 = Number(row.mq2) || 0;
    const mq3 = Number(row.mq3) || 0;
    const mq4 = Number(row.mq4) || 0;
    const mq8 = Number(row.mq8) || 0;
    const mq135 = Number(row.mq135) || 0;

    const base = getBaselineForRow(row);
    const d2 = Math.round((mq2 - base.mq2) * 10) / 10;
    const d3 = Math.round((mq3 - base.mq3) * 10) / 10;
    const d4 = Math.round((mq4 - base.mq4) * 10) / 10;
    const d8 = Math.round((mq8 - base.mq8) * 10) / 10;
    const d135 = Math.round((mq135 - base.mq135) * 10) / 10;

    // Evaluation values: Delta (default) or Raw
    const v2 = thresholds.useDeltaBaseline ? d2 : mq2;
    const v3 = thresholds.useDeltaBaseline ? d3 : mq3;
    const v4 = thresholds.useDeltaBaseline ? d4 : mq4;
    const v135 = thresholds.useDeltaBaseline ? d135 : mq135;

    const isMethaneHigh = v4 >= thresholds.methaneMq4Threshold;
    const isAlcoholHigh = v3 >= thresholds.alcoholMq3Threshold;
    const isMq2Elevated = v2 >= thresholds.mq2ValidatorThreshold;

    let code: SoilConditionCode = 'SUBUR';
    let confidence = 86;
    let mq2ValidatorLabel = 'Normal';

    if (isMethaneHigh || isAlcoholHigh) {
      // Compare margin above threshold if both MQ-4 and MQ-3 exceed their thresholds
      const methaneExcess = v4 - thresholds.methaneMq4Threshold;
      const alcoholExcess = v3 - thresholds.alcoholMq3Threshold;

      if (isMethaneHigh && (!isAlcoholHigh || methaneExcess >= alcoholExcess)) {
        code = 'RUSAK';
        const marginBoost = Math.min(10, Math.max(0, methaneExcess / 20));
        confidence = 80 + marginBoost + (isMq2Elevated ? 8 : -4);
      } else {
        code = 'TERCEMAR';
        const marginBoost = Math.min(10, Math.max(0, alcoholExcess / 20));
        confidence = 80 + marginBoost + (isMq2Elevated ? 8 : -4);
      }

      mq2ValidatorLabel = isMq2Elevated ? 'Tervalidasi MQ-2' : 'MQ-2 Rendah';
    } else if (v135 >= thresholds.normalMq135Target) {
      // Parameter utama MQ-135 naik sehat dari baseline -> Tanah Normal / Subur
      code = 'SUBUR';
      const marginBoost = Math.min(8, Math.max(0, (v135 - thresholds.normalMq135Target) / 5));
      confidence = 87 + marginBoost;
      mq2ValidatorLabel = isMq2Elevated ? 'MQ-2 Naik (Validator)' : 'Normal';
    } else {
      // Semua sensor utama dekat baseline (MQ-135 < target, MQ-3 & MQ-4 rendah) -> Tanah Kering
      code = 'KERING';
      const closeness = Math.max(0, thresholds.normalMq135Target - Math.max(0, v135));
      confidence = 85 + Math.min(10, closeness * 0.8);
      mq2ValidatorLabel = isMq2Elevated ? 'MQ-2 Naik (Validator)' : 'Normal';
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
      delta_mq2: d2,
      delta_mq3: d3,
      delta_mq4: d4,
      delta_mq8: d8,
      delta_mq135: d135,
      MQ2_Validator: mq2ValidatorLabel,
      Predicted_Code: code,
      Predicted_Class: SOIL_CONDITIONS[code].name,
      Confidence: Math.round(Math.min(99.5, Math.max(60, confidence)) * 10) / 10,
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
  if (upper.startsWith('G3') || upper.includes('RUSAK') || upper.includes('BUSUK') || upper.includes('METAN')) {
    return 'RUSAK';
  }
  if (upper.startsWith('G1') || upper.includes('TERCEMAR') || upper.includes('ALKOHOL') || upper.includes('MENGURAI')) {
    return 'TERCEMAR';
  }
  if (upper.startsWith('G0') || upper.includes('KERING') || upper.includes('KOSONG')) {
    return 'KERING';
  }
  return 'SUBUR';
}

/**
 * Mode B — Client-Side K-Nearest Neighbors (Delta-Baseline Euclidean Distance, MQ-2 low validator weight)
 */
export function runSoilKnnClassification(
  testRows: Record<string, string | number>[],
  trainRows: Record<string, string | number>[],
  labelColumn: string,
  groups: Record<SoilGroupCode, SoilGroupConfig>,
  k = 5,
  normalize = true,
  allContextRows?: Record<string, string | number>[],
  useDeltaBaseline = true
): SoilClassificationResult {
  if (!trainRows.length) {
    throw new Error('Dataset training KNN kosong.');
  }

  const testBaseLookup = buildBaselineLookup(allContextRows ?? testRows);
  const trainBaseLookup = buildBaselineLookup(trainRows);

  const extractDelta = (
    r: Record<string, string | number>,
    lookup: ReturnType<typeof buildBaselineLookup>
  ): FiveSensorValues => {
    const base = lookup.getBaselineForRow(r);
    return {
      mq2: Math.round(((Number(r.mq2) || 0) - base.mq2) * 10) / 10,
      mq3: Math.round(((Number(r.mq3) || 0) - base.mq3) * 10) / 10,
      mq4: Math.round(((Number(r.mq4) || 0) - base.mq4) * 10) / 10,
      mq8: Math.round(((Number(r.mq8) || 0) - base.mq8) * 10) / 10,
      mq135: Math.round(((Number(r.mq135) || 0) - base.mq135) * 10) / 10,
    };
  };

  // Feature weights: primary sensors (MQ-3, MQ-4, MQ-135) = 1.0, MQ-8 = 0.7, MQ-2 (validator) = 0.25
  const weightsMap: Record<SensorKey, number> = {
    mq2: 0.25,
    mq3: 1.0,
    mq4: 1.0,
    mq8: 0.7,
    mq135: 1.0,
  };

  const trainFeats = trainRows.map((r) => ({
    row: r,
    feat: useDeltaBaseline
      ? extractDelta(r, trainBaseLookup)
      : {
          mq2: Number(r.mq2) || 0,
          mq3: Number(r.mq3) || 0,
          mq4: Number(r.mq4) || 0,
          mq8: Number(r.mq8) || 0,
          mq135: Number(r.mq135) || 0,
        },
  }));

  const testFeats = testRows.map((r) => {
    const delta = extractDelta(r, testBaseLookup);
    return {
      row: r,
      delta,
      feat: useDeltaBaseline
        ? delta
        : {
            mq2: Number(r.mq2) || 0,
            mq3: Number(r.mq3) || 0,
            mq4: Number(r.mq4) || 0,
            mq8: Number(r.mq8) || 0,
            mq135: Number(r.mq135) || 0,
          },
    };
  });

  const mins: Record<string, number> = {};
  const maxs: Record<string, number> = {};
  for (const key of SENSOR_KEYS) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const item of [...trainFeats, ...testFeats]) {
      const v = item.feat[key];
      if (Number.isFinite(v)) {
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    mins[key] = Number.isFinite(lo) ? lo : 0;
    maxs[key] = Number.isFinite(hi) && hi > lo ? hi : mins[key] + 1;
  }

  const toVec = (feat: FiveSensorValues): number[] =>
    SENSOR_KEYS.map((key) => {
      const norm = normalize ? (feat[key] - mins[key]) / (maxs[key] - mins[key]) : feat[key];
      return norm * weightsMap[key];
    });

  const preparedTrain = trainFeats
    .filter((item) => item.row[labelColumn] !== undefined && String(item.row[labelColumn]).trim() !== '')
    .map((item) => ({
      vec: toVec(item.feat),
      code: normalizeLabelToConditionCode(String(item.row[labelColumn])),
    }));

  if (!preparedTrain.length) {
    throw new Error(`Kolom label "${labelColumn}" kosong pada dataset training.`);
  }

  const effK = Math.max(1, Math.min(k, preparedTrain.length));

  const classified: ClassifiedSoilRow[] = testFeats.map(({ row, delta, feat }, idx) => {
    const vec = toVec(feat);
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

    const voteWeights: Record<SoilConditionCode, number> = {
      KERING: 0,
      SUBUR: 0,
      TERCEMAR: 0,
      RUSAK: 0,
    };
    let totalW = 0;
    for (const n of nearest) {
      const w = 1 / (n.dist + 1e-6);
      voteWeights[n.code] += w;
      totalW += w;
    }

    let bestCode: SoilConditionCode = nearest[0].code;
    let bestW = -1;
    for (const code of SOIL_CONDITION_CODES) {
      if (voteWeights[code] > bestW) {
        bestW = voteWeights[code];
        bestCode = code;
      }
    }

    const confidence = Math.min(100, Math.round((bestW / (totalW || 1)) * 1000) / 10);
    const isMq2Elevated = delta.mq2 >= 50;
    const mq2ValidatorLabel =
      bestCode === 'SUBUR' || bestCode === 'KERING'
        ? isMq2Elevated
          ? 'MQ-2 Naik (Validator)'
          : 'Normal'
        : isMq2Elevated
        ? 'Tervalidasi MQ-2'
        : 'MQ-2 Rendah';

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
      delta_mq2: delta.mq2,
      delta_mq3: delta.mq3,
      delta_mq4: delta.mq4,
      delta_mq8: delta.mq8,
      delta_mq135: delta.mq135,
      MQ2_Validator: mq2ValidatorLabel,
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
