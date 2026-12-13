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
    <section className="rounded-2xl bg-panel border border-line p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-leaf" />
            <span>2. Klasifikasikan</span>
          </h2>
          <p className="text-xs text-muted">
            Menentukan kondisi tanah tiap lokasi dari kelima sensor. Dihitung di browser ini.
          </p>
        </div>

        <div className="inline-flex rounded-2xl bg-inset border border-line p-1 text-xs font-bold">
          <button
            onClick={() => onModeChange('rule')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-all ${
              mode === 'rule'
                ? 'bg-leaf text-onleaf'
                : 'text-ink'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Aturan ambang</span>
          </button>
          <button
            onClick={() => onModeChange('knn')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl transition-all ${
              mode === 'knn'
                ? 'bg-leaf text-onleaf'
                : 'text-ink'
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5" />
            <span>Tetangga terdekat (KNN)</span>
          </button>
        </div>
      </div>

      {runError && (
        <div className="rounded-2xl bg-danger/10 border border-danger/30 px-4 py-2.5 text-xs text-danger">
          {runError}
        </div>
      )}

      <div className="flex flex-col sm:flex-row">
        <button
          onClick={onRun}
          disabled={!canRun}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-leaf hover:bg-leaf/90 disabled:opacity-40 text-onleaf text-sm font-bold transition-all"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>Klasifikasikan</span>
        </button>
      </div>

      <details className="border-t border-line pt-3">
        <summary className="cursor-pointer text-sm font-extrabold">
          Lanjutan
          <span className="ml-2 font-normal text-muted">arti tiap kelas, ambang, pengaturan KNN</span>
        </summary>
        <div className="mt-4 space-y-5">
      {/* 4 Soil Condition Classes Legend (Independent from G0-G3 Location Names) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 text-xs">
        {SOIL_CONDITION_CODES.map((code) => {
          const cond = SOIL_CONDITIONS[code];
          return (
            <div
              key={code}
              className="rounded-2xl bg-inset border border-line p-3"
            >
              <div className="flex items-center gap-2 font-bold text-ink">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: cond.color }} />
                <span>{cond.name}</span>
              </div>
              <p className="text-[11px] text-muted mt-1 leading-relaxed">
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
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={thresholds.useDeltaBaseline}
                onChange={(e) => toggleDeltaMode(e.target.checked)}
                className="rounded accent-leaf"
              />
              <span>
                Gunakan <strong>Gap (Sampling − Baseline)</strong>{' '}
                {hasBaselineColumns
                  ? '(memakai kolom base_mq* / fase baseline)'
                  : '(otomatis memakai rata-rata fase baseline tiap sesi/lokasi)'}
              </span>
            </label>

            <button
              onClick={() => toggleDeltaMode(thresholds.useDeltaBaseline)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-leaf"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Kembalikan ambang bawaan</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-inset border border-line p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-danger block">
                Tanah Rusak · {thresholds.useDeltaBaseline ? 'Δ MQ-4 (Metana) ≥' : 'MQ-4 (Metana) ≥'}
              </label>
              <input
                type="number"
                value={thresholds.methaneMq4Threshold}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    methaneMq4Threshold: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-panel border border-line px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-muted block">
                Parameter utama Tanah Rusak (gas metana tinggi)
              </span>
            </div>

            <div className="rounded-2xl bg-inset border border-line p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-soil block">
                Tanah Tercemar · {thresholds.useDeltaBaseline ? 'Δ MQ-3 (Alkohol) ≥' : 'MQ-3 (Alkohol) ≥'}
              </label>
              <input
                type="number"
                value={thresholds.alcoholMq3Threshold}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    alcoholMq3Threshold: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-panel border border-line px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-muted block">
                Parameter utama Tanah Tercemar (alkohol / VOC tinggi)
              </span>
            </div>

            <div className="rounded-2xl bg-inset border border-line p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-leaf block">
                Tanah Normal / Subur · {thresholds.useDeltaBaseline ? 'Δ MQ-135 ≥' : 'MQ-135 ≥'}
              </label>
              <input
                type="number"
                value={thresholds.normalMq135Target}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    normalMq135Target: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-panel border border-line px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-muted block">
                Ambang Subur (di bawah ini &amp; tanpa gas → Tanah Kering)
              </span>
            </div>

            <div className="rounded-2xl bg-inset border border-line p-3.5 space-y-1.5">
              <label className="text-[11px] font-bold text-muted block">
                Validator MQ-2 · {thresholds.useDeltaBaseline ? 'Δ MQ-2 ≥' : 'MQ-2 ≥'}
              </label>
              <input
                type="number"
                value={thresholds.mq2ValidatorThreshold}
                onChange={(e) =>
                  onThresholdsChange({
                    ...thresholds,
                    mq2ValidatorThreshold: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl bg-panel border border-line px-3 py-1.5 text-sm font-mono font-bold"
              />
              <span className="text-[10px] text-muted block">
                Hanya validator penguat keyakinan, bukan pemicu utama
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* MODE B: KNN */
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 rounded-2xl bg-inset border border-line p-4 space-y-3">
            <div className="text-xs font-bold text-ink">
              Dataset Training Referensi KNN (4 Kondisi Tanah)
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => onUseBuiltInTrainingChange(true)}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                  useBuiltInTraining
                    ? 'bg-leaf text-onleaf border-leaf'
                    : 'bg-panel border-line text-ink'
                }`}
              >
                Training Bawaan (160 baris: Kering / Subur / Tercemar / Rusak)
              </button>
              <button
                onClick={() => trainInputRef.current?.click()}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold ${
                  !useBuiltInTraining && customTrainSummary
                    ? 'bg-leaf text-onleaf border-leaf'
                    : 'bg-panel border-line text-ink'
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

            {uploadErr && <div className="text-xs text-danger">{uploadErr}</div>}

            {!useBuiltInTraining && customTrainSummary && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-muted">Kolom Label Training:</span>
                <select
                  value={trainLabelCol}
                  onChange={(e) => onTrainLabelColChange(e.target.value)}
                  className="rounded-xl bg-panel border border-line px-2.5 py-1 font-mono font-semibold"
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

          <div className="rounded-2xl bg-inset border border-line p-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Jumlah Tetangga (K)
              </label>
              <div className="flex gap-1.5">
                {[3, 5, 7, 9].map((kVal) => (
                  <button
                    key={kVal}
                    onClick={() => onKnnKChange(kVal)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-mono font-bold border ${
                      knnK === kVal
                        ? 'bg-ink text-panel border-transparent'
                        : 'bg-panel border-line text-muted'
                    }`}
                  >
                    K={kVal}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={knnNormalize}
                onChange={(e) => onKnnNormalizeChange(e.target.checked)}
                className="rounded accent-leaf"
              />
              <span>Normalisasi Min-Max 5 fitur MQ</span>
            </label>
          </div>
        </div>
      )}
        </div>
      </details>
    </section>
  );
};
