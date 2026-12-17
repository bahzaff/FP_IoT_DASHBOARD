import React, { useRef, useState } from 'react';
import Papa from 'papaparse';
import { UploadCloud } from 'lucide-react';
import { CsvImportSummary } from '../../types/sensor';
import { parseAcquisitionCsvFile, parseAcquisitionCsvText } from '../../utils/csvHelper';
import { generateSampleDataset, JUMLAH_BARIS_CONTOH } from '../../utils/sampleDataset';
import { TOTAL_SESI } from '../../types/sensor';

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

  const handleLoadSample = () => {
    setError(null);
    try {
      const rows = generateSampleDataset();
      const csvText = Papa.unparse(rows);
      const summary = parseAcquisitionCsvText(csvText, `contoh_tanah_G0_G3_${JUMLAH_BARIS_CONTOH}baris.csv`);
      onDatasetLoaded(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat data contoh.');
    }
  };

  const activeRows = dataset
    ? onlySamplingPhase && dataset.hasPhaseColumn
      ? dataset.rows.filter((r) => String(r.phase).toLowerCase().trim() === 'sampling')
      : dataset.rows
    : [];

  const previewRows = activeRows.slice(0, 10);

  return (
    <section className="card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-ink">1. Pilih data</h2>
          <p className="text-xs text-muted">
            Kolom standar: <code className="font-mono">timestamp, session_code, phase, mq2, mq3, mq4, mq8, mq135</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onLoadFromNeon && dbConnected && (
            <button
              onClick={onLoadFromNeon}
              className="btn-primary text-xs"
            >
              Muat dari Neon DB ({neonRowCount} baris)
            </button>
          )}

          <button
            onClick={handleLoadSample}
            className="btn-secondary text-xs"
          >
            Pakai data contoh
          </button>
        </div>
      </div>

      {sourceBanner && (
        <div className="border-l-2 border-leaf pl-3 py-1 text-xs text-ink">
          <span>{sourceBanner}</span>
        </div>
      )}

      {error && (
        <div className="border-l-2 border-danger pl-3 py-1 text-xs text-danger">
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
        className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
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
        <UploadCloud className="mx-auto h-5 w-5 text-leaf mb-2" />
        <div className="text-sm font-semibold text-ink">
          Seret & lepas file <code className="font-mono text-leaf">.csv</code> hasil akuisisi
          di sini, atau klik untuk unggah
        </div>
        <p className="text-xs text-muted mt-1">
          Atau klik tombol <strong>Klasifikasikan data ini</strong> di halaman Catatan {TOTAL_SESI} sesi.
        </p>
      </div>

      {/* Validation Badges + Phase Filter + 10-Row Preview */}
      {dataset && (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-muted space-y-0.5">
              <div className="font-semibold text-ink">{dataset.fileName}</div>
              <div>
                <span className="font-mono font-semibold text-leaf">{activeRows.length}</span> baris siap diklasifikasi
                {dataset.missingCellsHandled > 0 && (
                  <span className="text-warn">
                    , {dataset.missingCellsHandled} nilai kosong diisi rata-rata
                  </span>
                )}
              </div>
            </div>

            {dataset.hasPhaseColumn && (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer select-none">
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

          <details className="border-t border-line pt-3">
            <summary className="cursor-pointer text-xs font-semibold">
              Lihat 10 baris pertama ({activeRows.length} dari {dataset.totalRows} baris)
            </summary>
            <div className="overflow-x-auto mt-3">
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
