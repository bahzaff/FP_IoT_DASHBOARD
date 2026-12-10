import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';

export const MeasurementLogbookPanel: React.FC = () => {
  const navigate = useNavigate();
  const {
    logbook,
    activeSessionCode,
    setActiveSessionCode,
    soilGroups,
    updateSessionMeta,
    resetSessionData,
    resetAllAcquisition,
    handleExportDatasetCsv,
    handleExportLogbookCsv,
    sendToClassification,
    allRecordedRows,
    liveWindow,
    rawLogs,
    clearRawLogs,
  } = useSensorSession();

  const [isExpanded, setIsExpanded] = useState(true);
  const [activeTab, setActiveTab] = useState<'logbook' | 'raw'>('logbook');

  const handleSend = () => {
    const ok = sendToClassification();
    if (ok) navigate('/classification');
  };

  const hasData = allRecordedRows.length > 0 || liveWindow.length > 0;

  return (
    <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark overflow-hidden">
      {/* Header Bar + Export Actions */}
      <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/70 dark:border-zinc-800/80">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-1 text-xs font-bold">
            <button
              onClick={() => {
                setActiveTab('logbook');
                setIsExpanded(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors ${
                activeTab === 'logbook'
                  ? 'bg-brand-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>Lembar Catatan Pengukuran (20 Sesi)</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('raw');
                setIsExpanded(true);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-colors ${
                activeTab === 'raw'
                  ? 'bg-brand-600 text-white'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>Raw JSON Log ({rawLogs.length})</span>
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportDatasetCsv}
            disabled={!hasData}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-brand-500/50 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-brand-500" />
            <span>Export Dataset CSV</span>
          </button>

          <button
            onClick={handleExportLogbookCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-emerald-500/50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
            <span>Export Lembar Catatan CSV</span>
          </button>

          <button
            onClick={handleSend}
            disabled={!hasData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold hover:opacity-90 disabled:opacity-40"
          >
            <span>Send to Classification</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={() => setIsExpanded((e) => !e)}
            className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300"
            aria-label="Toggle panel"
          >
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Body */}
      {isExpanded &&
        (activeTab === 'logbook' ? (
          <div className="p-4 space-y-3">
            <div className="overflow-x-auto rounded-2xl border border-zinc-200/80 dark:border-zinc-800">
              <table className="w-full text-xs text-left">
                <thead className="bg-zinc-50 dark:bg-zinc-900/90 text-zinc-500 dark:text-zinc-400 font-semibold">
                  <tr>
                    <th className="px-3 py-2.5">Sesi</th>
                    <th className="px-3 py-2.5">Kode</th>
                    <th className="px-3 py-2.5">Tanggal</th>
                    <th className="px-3 py-2.5">Tempat</th>
                    <th className="px-3 py-2.5">Mulai</th>
                    <th className="px-3 py-2.5">Selesai</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Baseline Awal (MQ 2/3/4/8/135)</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Purging (dtk)</th>
                    <th className="px-3 py-2.5 whitespace-nowrap">Jumlah Data</th>
                    <th className="px-3 py-2.5">Catatan / Anomali</th>
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80 font-mono">
                  {logbook.map((row) => {
                    const grp = soilGroups[row.groupCode];
                    const isSelected = row.code === activeSessionCode;
                    return (
                      <tr
                        key={row.code}
                        onClick={() => setActiveSessionCode(row.code)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-brand-500/[0.08] dark:bg-brand-500/[0.12]'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                        }`}
                      >
                        <td className="px-3 py-2 text-zinc-500">{row.sessionNumber}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold text-white"
                            style={{ backgroundColor: grp.color }}
                          >
                            {row.code}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                          {row.date || '-'}
                        </td>
                        <td className="px-3 py-2 min-w-[140px]" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={row.location}
                            onChange={(e) =>
                              updateSessionMeta(row.code, { location: e.target.value })
                            }
                            className="w-full bg-transparent border-b border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 focus:border-brand-500 focus:outline-none text-xs font-sans text-zinc-800 dark:text-zinc-200"
                          />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                          {row.startTime || '-'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                          {row.endTime || '-'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-[11px] text-zinc-700 dark:text-zinc-200">
                          {row.baseline
                            ? `${row.baseline.mq2} / ${row.baseline.mq3} / ${row.baseline.mq4} / ${row.baseline.mq8} / ${row.baseline.mq135}`
                            : '-'}
                        </td>
                        <td className="px-3 py-2 text-center text-zinc-700 dark:text-zinc-200">
                          {row.purgingDurationSec > 0 ? `${row.purgingDurationSec}s` : '-'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              row.completed
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : row.sampleCount > 0
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {row.sampleCount} / 90
                          </span>
                        </td>
                        <td className="px-3 py-2 min-w-[160px]" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            value={row.notes}
                            onChange={(e) => updateSessionMeta(row.code, { notes: e.target.value })}
                            placeholder="Tambah catatan..."
                            className="w-full bg-transparent border-b border-transparent hover:border-zinc-300 dark:hover:border-zinc-700 focus:border-brand-500 focus:outline-none text-xs font-sans text-zinc-700 dark:text-zinc-200"
                          />
                        </td>
                        <td className="px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => void resetSessionData(row.code)}
                            className="p-1 rounded-lg text-zinc-400 hover:text-rose-500"
                            title={`Reset sesi ${row.code}`}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>
                Klik baris mana saja untuk memilih sesi aktif. Data tersimpan otomatis di IndexedDB &
                localStorage.
              </span>
              <button
                onClick={() => void resetAllAcquisition()}
                className="inline-flex items-center gap-1 text-rose-500 hover:underline font-semibold"
              >
                <Trash2 className="h-3 w-3" />
                <span>Reset Semua 20 Sesi</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[#0c0c0f] p-4">
            <div className="flex items-center justify-between mb-2 text-xs text-zinc-400">
              <span>100 Payload JSON Terakhir (WiFi / Serial / Simulator)</span>
              <button
                onClick={clearRawLogs}
                className="text-zinc-400 hover:text-rose-400 inline-flex items-center gap-1"
              >
                <Trash2 className="h-3 w-3" /> Clear
              </button>
            </div>
            <div className="h-52 overflow-y-auto font-mono text-xs space-y-1">
              {rawLogs.length === 0 ? (
                <div className="h-full flex items-center justify-center text-zinc-500">
                  Belum ada payload masuk.
                </div>
              ) : (
                rawLogs.map((l) => (
                  <div key={l.id} className="flex items-start gap-2">
                    <span className="text-zinc-500 shrink-0">[{l.time}]</span>
                    <span className="px-1.5 rounded bg-white/10 text-[10px] uppercase text-brand-400 shrink-0">
                      {l.source}
                    </span>
                    <span className={l.valid ? 'text-zinc-200 break-all' : 'text-rose-400 break-all'}>
                      {l.raw}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
    </section>
  );
};
