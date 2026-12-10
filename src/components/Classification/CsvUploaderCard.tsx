import React, { useRef, useState } from 'react';
import Papa from 'papaparse';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  Filter,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { CsvImportSummary } from '../../types/sensor';
import { parseAcquisitionCsvFile, parseAcquisitionCsvText } from '../../utils/csvHelper';
import { generateSample1080Dataset } from '../../utils/sampleDataset';

interface CsvUploaderCardProps {
  dataset: CsvImportSummary | null;
  onlySamplingPhase: boolean;
  onOnlySamplingPhaseChange: (val: boolean) => void;
  onDatasetLoaded: (summary: CsvImportSummary) => void;
  onLoadFromNeon?: () => void;
  neonRowCount?: number;
  dbConnected?: boolean;
  sourceBanner?: string | null;
}

export const CsvUploaderCard: React.FC<CsvUploaderCardProps> = ({
  dataset,
  onlySamplingPhase,
  onOnlySamplingPhaseChange,
  onDatasetLoaded,
  onLoadFromNeon,
  neonRowCount = 0,
  dbConnected = false,
  sourceBanner,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const summary = await parseAcquisitionCsvFile(file);
      onDatasetLoaded(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca file CSV.');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFile(file);
  };

  const handleLoadSample1080 = () => {
    setError(null);
    try {
      const rows = generateSample1080Dataset();
      const csvText = Papa.unparse(rows);
      const summary = parseAcquisitionCsvText(csvText, 'sample_tanah_G0_G3_1800baris.csv');
      onDatasetLoaded(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat dataset sampel 1.800 baris.');
    }
  };

  const activeRows = dataset
    ? onlySamplingPhase && dataset.hasPhaseColumn
      ? dataset.rows.filter((r) => String(r.phase).toLowerCase().trim() === 'sampling')
      : dataset.rows
    : [];

  const previewRows = activeRows.slice(0, 10);

  return (
    <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-brand-500" />
            <span>1. CSV Input & Persiapan Data Tanah</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Kolom standar: <code className="font-mono">timestamp, session_code, phase, mq2, mq3, mq4, mq8, mq135</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLoadFromNeon && (dbConnected || neonRowCount > 0) && (
            <button
              onClick={onLoadFromNeon}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm transition-all"
            >
              <Database className="h-3.5 w-3.5" />
              <span>Muat dari Neon DB ({neonRowCount} baris)</span>
            </button>
          )}

          <button
            onClick={handleLoadSample1080}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-glow transition-all"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Load Sample Dataset (1.800 baris G0–G3)</span>
          </button>
        </div>
      </div>

      {sourceBanner && (
        <div className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{sourceBanner}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Drag & Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all ${
          isDragging
            ? 'border-brand-500 bg-brand-500/10'
            : 'border-zinc-300 dark:border-zinc-700 hover:border-brand-500/60 bg-zinc-50/70 dark:bg-zinc-900/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = '';
          }}
          className="hidden"
        />
        <div className="mx-auto h-11 w-11 rounded-2xl bg-brand-500/12 text-brand-500 flex items-center justify-center mb-2.5">
          <UploadCloud className="h-5 w-5" />
        </div>
        <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
          Seret & lepas file <code className="font-mono text-brand-500">.csv</code> hasil akuisisi
          di sini, atau klik untuk unggah
        </div>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Atau klik tombol <strong>Send to Classification</strong> dari halaman Live Monitoring.
        </p>
      </div>

      {/* Validation Badges + Phase Filter + 10-Row Preview */}
      {dataset && (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-semibold">
                <Database className="h-3.5 w-3.5 text-brand-500" />
                {dataset.fileName}
              </span>
              <span className="px-3 py-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-mono font-semibold">
                {activeRows.length} baris siap diklasifikasi
              </span>
              {dataset.missingCellsHandled > 0 && (
                <span className="px-3 py-1 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 font-mono font-semibold">
                  {dataset.missingCellsHandled} missing values diimputasi
                </span>
              )}
            </div>

            {dataset.hasPhaseColumn && (
              <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer select-none">
                <Filter className="h-3.5 w-3.5 text-brand-500" />
                <input
                  type="checkbox"
                  checked={onlySamplingPhase}
                  onChange={(e) => onOnlySamplingPhaseChange(e.target.checked)}
                  className="rounded accent-brand-500"
                />
                <span>Hanya fase &quot;sampling&quot; ({dataset.samplingRowsCount} baris)</span>
              </label>
            )}
          </div>

          {/* 10-Row Preview Table */}
          <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
            <div className="px-4 py-2 bg-zinc-50 dark:bg-zinc-900/80 border-b border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                Preview Data (10 baris pertama)
              </span>
              <span className="font-mono text-zinc-400">
                Total: {activeRows.length} / {dataset.totalRows} baris
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-zinc-50/60 dark:bg-zinc-900/40 text-zinc-500 dark:text-zinc-400 font-mono">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">timestamp</th>
                    <th className="px-3 py-2">session_code</th>
                    <th className="px-3 py-2">phase</th>
                    <th className="px-3 py-2">mq2</th>
                    <th className="px-3 py-2">mq3</th>
                    <th className="px-3 py-2">mq4</th>
                    <th className="px-3 py-2">mq8</th>
                    <th className="px-3 py-2">mq135</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 font-mono">
                  {previewRows.map((row, i) => (
                    <tr key={i} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                      <td className="px-3 py-1.5 text-zinc-400">{i + 1}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{String(row.timestamp ?? '')}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap font-bold text-brand-500">
                        {String(row.session_code ?? '')}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{String(row.phase ?? '')}</td>
                      <td className="px-3 py-1.5">{String(row.mq2 ?? '')}</td>
                      <td className="px-3 py-1.5">{String(row.mq3 ?? '')}</td>
                      <td className="px-3 py-1.5">{String(row.mq4 ?? '')}</td>
                      <td className="px-3 py-1.5">{String(row.mq8 ?? '')}</td>
                      <td className="px-3 py-1.5">{String(row.mq135 ?? '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
