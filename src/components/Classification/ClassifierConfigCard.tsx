import React, { useRef, useState } from 'react';
import { BrainCircuit, Play, RotateCcw, SlidersHorizontal, Upload } from 'lucide-react';
import {
  ClassificationMode,
  CsvImportSummary,
  DEFAULT_DELTA_RULE_THRESHOLDS,
  DEFAULT_RAW_RULE_THRESHOLDS,
  SOIL_CONDITION_CODES,
  SOIL_CONDITIONS,
  SoilGroupCode,
  SoilGroupConfig,
  SoilRuleThresholds,
} from '../../types/sensor';
import { parseAcquisitionCsvFile } from '../../utils/csvHelper';

interface ClassifierConfigCardProps {
  mode: ClassificationMode;
  onModeChange: (m: ClassificationMode) => void;
  soilGroups: Record<SoilGroupCode, SoilGroupConfig>;
  hasBaselineColumns: boolean;
  // Rule-Based props
  thresholds: SoilRuleThresholds;
  onThresholdsChange: (t: SoilRuleThresholds) => void;
  // KNN props
  knnK: number;
  onKnnKChange: (k: number) => void;
  knnNormalize: boolean;
  onKnnNormalizeChange: (v: boolean) => void;
  useBuiltInTraining: boolean;
  onUseBuiltInTrainingChange: (v: boolean) => void;
  customTrainSummary: CsvImportSummary | null;
  onCustomTrainLoaded: (s: CsvImportSummary) => void;
  trainLabelCol: string;
  onTrainLabelColChange: (c: string) => void;
  // Action
  canRun: boolean;
  onRun: () => void;
  runError: string | null;
}

export const ClassifierConfigCard: React.FC<ClassifierConfigCardProps> = ({
  mode,
  onModeChange,
  soilGroups,
  hasBaselineColumns,
  thresholds,
  onThresholdsChange,
  knnK,
  onKnnKChange,
  knnNormalize,
  onKnnNormalizeChange,
  useBuiltInTraining,
  onUseBuiltInTrainingChange,
  customTrainSummary,
  onCustomTrainLoaded,
  trainLabelCol,
  onTrainLabelColChange,
  canRun,
  onRun,
  runError,
}) => {
  const trainInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadErr, setUploadErr] = useState<string | null>(null);

  const toggleDeltaMode = (useDelta: boolean) => {
    onThresholdsChange(
      useDelta ? { ...DEFAULT_DELTA_RULE_THRESHOLDS } : { ...DEFAULT_RAW_RULE_THRESHOLDS }
    );
  };

  const handleTrainUpload = async (file: File) => {
    setUploadErr(null);
    try {
      const summary = await parseAcquisitionCsvFile(file);
      onCustomTrainLoaded(summary);
      onUseBuiltInTrainingChange(false);
      const labelCandidate =
        summary.allColumns.find((c) => ['label', 'group_code', 'class', 'kategori'].includes(c)) ||
        'session_code';
      onTrainLabelColChange(labelCandidate);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Gagal unggah CSV training.');
    }
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-brand-500" />
            <span>2. Classification Engine (Kondisi Tanah · Client-Side)</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Setiap lokasi (G0–G3) membaca seluruh 5 sensor MQ secara bersamaan, lalu mesin menentukan
            sensor tertinggi &amp; kondisi tanahnya
          </p>
        </div>

        <div className="inline-flex rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-1 text-xs font-bold">
          <button
            onClick={() => onModeChange('rule')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-all ${
              mode === 'rule'
                ? 'bg-brand-600 text-white shadow-glow'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Mode A: Rule-Based</span>
          </button>
          <button
            onClick={() => onModeChange('knn')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-all ${
              mode === 'knn'
                ? 'bg-brand-600 text-white shadow-glow'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5" />
            <span>Mode B: KNN (Euclidean)</span>
          </button>
        </div>
      </div>

      {/* 4 Soil Condition Classes Legend (Independent from G0-G3 Location Names) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 text-xs">
        {SOIL_CONDITION_CODES.map((code) => {
          const cond = SOIL_CONDITIONS[code];
          return (
            <div
              key={code}
              className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-3"
            >
              <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-white">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cond.color }} />
                <span>{cond.name}</span>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">
                {cond.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* MODE A: Rule-Based Soil Classifier */}
      {mode === 'rule' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={thresholds.useDeltaBaseline}
                onChange={(e) => toggleDeltaMode(e.target.checked)}
                className="rounded accent-brand-500"
              />
              <span>
                Gunakan <strong>Delta terhadap Baseline Awal</strong>{' '}
                {!hasBaselineColumns && '(memakai fallback baseline standar jika kolom base_mq* tidak ada)'}
              </span>
            </label>

            <button
              onClick={() => toggleDeltaMode(thresholds.useDeltaBaseline)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-brand-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Threshold Default</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-rose-500 block">
                Tanah Rusak · MQ-4 / MQ-8 / MQ-2 ≥
              </label>
              <input
                type="number"
                value={thresholds.anaerobicHighThreshold}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    anaerobicHighThreshold: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-zinc-400 block">Ambang gas anaerobik/pembusukan</span>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-blue-500 block">
                Tanah Mengurai · MQ-3 ≥
              </label>
              <input
                type="number"
                value={thresholds.decomposingMq3Threshold}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    decomposingMq3Threshold: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-zinc-400 block">Ambang alkohol/VOC penguraian</span>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-emerald-500 block">
                Tanah Subur · MQ-135 ≥
              </label>
              <input
                type="number"
                value={thresholds.bioMq135Threshold}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    bioMq135Threshold: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-zinc-400 block">Ambang aktivitas biologis CO2/NH3</span>
            </div>

            <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-slate-400 block">
                Batas Rendah MQ-2/3/4/8 &lt;
              </label>
              <input
                type="number"
                value={thresholds.cleanLowCeiling}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    cleanLowCeiling: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-zinc-400 block">Batas atas sensor rendah (Kering/Subur)</span>
            </div>
          </div>
        </div>
      ) : (
        /* MODE B: KNN */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-4 space-y-3">
            <div className="text-xs font-bold text-zinc-800 dark:text-zinc-100">
              Dataset Training Referensi KNN (G0–G3)
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => onUseBuiltInTrainingChange(true)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                  useBuiltInTraining
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                Training Bawaan (160 baris seimbang G0–G3)
              </button>
              <button
                onClick={() => trainInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                  !useBuiltInTraining && customTrainSummary
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {customTrainSummary ? customTrainSummary.fileName : 'Upload CSV Training'}
                </span>
              </button>
              <input
                ref={trainInputRef}
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleTrainUpload(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {uploadErr && <div className="text-xs text-rose-500">{uploadErr}</div>}

            {!useBuiltInTraining && customTrainSummary && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-zinc-500">Kolom Label Training:</span>
                <select
                  value={trainLabelCol}
                  onChange={(e) => onTrainLabelColChange(e.target.value)}
                  className="rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2.5 py-1 font-mono font-semibold"
                >
                  {customTrainSummary.allColumns.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-zinc-800 dark:text-zinc-100 mb-1.5">
                Jumlah Tetangga (K)
              </label>
              <div className="flex gap-1.5">
                {[3, 5, 7, 9].map((kVal) => (
                  <button
                    key={kVal}
                    onClick={() => onKnnKChange(kVal)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-mono font-bold border ${
                      knnK === kVal
                        ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-transparent'
                        : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-500'
                    }`}
                  >
                    K={kVal}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={knnNormalize}
                onChange={(e) => onKnnNormalizeChange(e.target.checked)}
                className="rounded accent-brand-500"
              />
              <span>Normalisasi Min-Max 5 fitur MQ</span>
            </label>
          </div>
        </div>
      )}

      {runError && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-500">
          {runError}
        </div>
      )}

      <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800/80 flex justify-end">
        <button
          onClick={onRun}
          disabled={!canRun}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-brand-600 hover:bg-brand-500 disabled:opacity-40 text-white text-sm font-bold shadow-glow transition-all"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Run Classification</span>
        </button>
      </div>
    </section>
  );
};
