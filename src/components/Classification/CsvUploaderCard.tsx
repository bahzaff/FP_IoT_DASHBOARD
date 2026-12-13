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
    <section className="rounded-2xl bg-panel border border-line p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-leaf" />
            <span>1. Pilih data</span>
          </h2>
          <p className="text-xs text-muted">
            Kolom standar: <code className="font-mono">timestamp, session_code, phase, mq2, mq3, mq4, mq8, mq135</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLoadFromNeon && dbConnected && (
            <button
              onClick={onLoadFromNeon}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-leaf hover:bg-leaf/90 text-onleaf text-xs font-bold transition-all"
            >
              <Database className="h-3.5 w-3.5" />
              <span>Muat dari Neon DB ({neonRowCount} baris)</span>
            </button>
          )}

          <button
            onClick={handleLoadSample1080}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-leaf hover:bg-leaf/90 text-onleaf text-xs font-bold transition-all"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Pakai data contoh (1.800 baris)</span>
          </button>
        </div>
      </div>

      {sourceBanner && (
        <div className="flex items-center gap-2 rounded-2xl bg-leaf/10 border border-leaf/25 px-4 py-2.5 text-xs text-leaf">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{sourceBanner}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-2xl bg-danger/10 border border-danger/30 px-4 py-2.5 text-xs text-danger">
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
            ? 'border-leaf bg-leaf/10'
            : 'border-line hover:border-leaf/60 bg-inset'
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
        <div className="mx-auto h-11 w-11 rounded-2xl bg-leaf/12 text-leaf flex items-center justify-center mb-2.5">
          <UploadCloud className="h-5 w-5" />
        </div>
        <div className="text-sm font-semibold text-ink">
          Seret & lepas file <code className="font-mono text-leaf">.csv</code> hasil akuisisi
          di sini, atau klik untuk unggah
        </div>
        <p className="text-xs text-muted mt-1">
          Atau klik tombol <strong>Klasifikasikan data ini</strong> di halaman Catatan 20 sesi.
        </p>
      </div>

      {/* Validation Badges + Phase Filter + 10-Row Preview */}
      {dataset && (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-inset border border-line font-semibold">
                <Database className="h-3.5 w-3.5 text-leaf" />
                {dataset.fileName}
              </span>
              <span className="px-3 py-1 rounded-full bg-leaf/12 text-leaf font-mono font-semibold">
                {activeRows.length} baris siap diklasifikasi
              </span>
              {dataset.missingCellsHandled > 0 && (
                <span className="px-3 py-1 rounded-full bg-warn/12 text-warn font-mono font-semibold">
                  {dataset.missingCellsHandled} nilai kosong diisi rata-rata
                </span>
              )}
            </div>

            {dataset.hasPhaseColumn && (
              <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-2xl bg-inset border border-line text-xs font-semibold text-ink cursor-pointer select-none">
                <Filter className="h-3.5 w-3.5 text-leaf" />
                <input
                  type="checkbox"
                  checked={onlySamplingPhase}
                  onChange={(e) => onOnlySamplingPhaseChange(e.target.checked)}
                  className="rounded accent-leaf"
                />
                <span>Hanya fase &quot;sampling&quot; ({dataset.samplingRowsCount} baris)</span>
              </label>
            )}
          </div>

          <details className="rounded-2xl border border-line overflow-hidden">
            <summary className="cursor-pointer px-4 py-2 text-xs font-semibold">
              Lihat 10 baris pertama ({activeRows.length} dari {dataset.totalRows} baris)
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-inset text-muted font-mono">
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
                <tbody className="divide-y divide-line font-mono">
                  {previewRows.map((row, i) => (
                    <tr key={i} className="hover:bg-inset">
                      <td className="px-3 py-1.5 text-muted">{i + 1}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap">{String(row.timestamp ?? '')}</td>
                      <td className="px-3 py-1.5 whitespace-nowrap font-bold text-leaf">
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
          </details>
        </div>
      )}
    </section>
  );
};
