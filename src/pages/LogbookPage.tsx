import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileSpreadsheet, RotateCcw, Trash2 } from 'lucide-react';
import { useSensorSession } from '../context/SensorSessionContext';
import { SessionCode, SessionLogEntry, SOIL_GROUP_CODES } from '../types/sensor';
import { rowSource } from '../utils/dataSource';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SAMPLING_TARGET } from '../components/Monitor/ExperimentWorkflowPanel';

type Status = 'belum' | 'sebagian' | 'selesai';

const statusOf = (e: SessionLogEntry): Status =>
  e.completed ? 'selesai' : e.sampleCount > 0 || e.baselineCount > 0 ? 'sebagian' : 'belum';

const STATUS_STYLE: Record<Status, string> = {
  belum: 'border-dashed border-line bg-panel',
  sebagian: 'border-warn bg-warn/15',
  selesai: 'border-leaf bg-leaf text-onleaf',
};

export const LogbookPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    logbook,
    activeSessionCode,
    setActiveSessionCode,
    phase,
    soilGroups,
    updateSessionMeta,
    resetSessionData,
    resetAllAcquisition,
    handleExportDatasetCsv,
    handleExportLogbookCsv,
    sendToClassification,
    allRecordedRows,
    liveWindow,
    dbConnected,
  } = useSensorSession();

  const [openCode, setOpenCode] = useState<SessionCode>(activeSessionCode);
  const [confirm, setConfirm] = useState<'session' | 'all' | null>(null);

  const open = logbook.find((e) => e.code === openCode) ?? logbook[0];
  const hasData = allRecordedRows.length > 0 || liveWindow.length > 0;
  const rowsOf = (code: SessionCode) => allRecordedRows.filter((r) => r.session_code === code);
  const hasSim = (code: SessionCode) => rowsOf(code).some((r) => rowSource(r.id) === 'simulator');
  const deleteCount = confirm === 'all' ? allRecordedRows.length : rowsOf(open.code).length;
  const busyElsewhere = phase !== 'idle' && open.code !== activeSessionCode;

  const facts: [string, string][] = [
    ['Tanggal', open.date || '-'],
    ['Mulai', open.startTime || '-'],
    ['Selesai', open.endTime || '-'],
    ['Data sampling', `${open.sampleCount}/${SAMPLING_TARGET}`],
    ['Data baseline', `${open.baselineCount}/15`],
    ['Lama bersihkan', open.purgingDurationSec ? `${open.purgingDurationSec} detik` : '-'],
    [
      'Baseline MQ 2/3/4/8/135',
      open.baseline
        ? `${open.baseline.mq2} / ${open.baseline.mq3} / ${open.baseline.mq4} / ${open.baseline.mq8} / ${open.baseline.mq135}`
        : '-',
    ],
  ];

  return (
    <>
      <section className="card space-y-3">
        <p className="text-sm text-muted">
          Pilih kotak untuk melihat dan mengubah satu sesi. Tanda S berarti berisi data simulator.
        </p>
        <div className="flex flex-wrap gap-3 text-xs font-bold">
          {(['belum', 'sebagian', 'selesai'] as Status[]).map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className={`h-4 w-4 rounded border-2 ${STATUS_STYLE[s]}`} />
              {s} ({logbook.filter((e) => statusOf(e) === s).length})
            </span>
          ))}
        </div>

        {SOIL_GROUP_CODES.map((group) => (
          <div key={group}>
            <div className="mb-1 flex items-center gap-2 text-sm font-bold">
              <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: soilGroups[group].color }} />
              {soilGroups[group].name}
            </div>
            <div className="grid grid-cols-5 gap-2">
              {logbook
                .filter((e) => e.groupCode === group)
                .map((e) => (
                  <button
                    key={e.code}
                    onClick={() => setOpenCode(e.code)}
                    aria-pressed={e.code === open.code}
                    aria-label={`Sesi ${e.code}, ${statusOf(e)}`}
                    className={`rounded-xl border-2 py-2 text-center ${STATUS_STYLE[statusOf(e)]} ${
                      e.code === open.code ? 'ring-4 ring-soil' : ''
                    }`}
                  >
                    <div className="font-mono text-xs font-bold sm:text-sm">{e.code}</div>
                    <div className="text-[10px] sm:text-xs">{statusOf(e)}</div>
                    {hasSim(e.code) && <div className="text-[10px] font-extrabold">S</div>}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">
            Sesi {open.code} <span className="text-sm text-muted">({open.sessionNumber}/20)</span>
          </h2>
          <button
            onClick={() => {
              setActiveSessionCode(open.code);
              navigate('/');
            }}
            disabled={busyElsewhere}
            title={busyElsewhere ? 'Hentikan langkah yang berjalan dulu' : undefined}
            className="btn-primary"
          >
            Ukur sesi ini
          </button>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {facts.map(([k, v]) => (
            <div key={k} className="rounded-xl bg-inset p-2.5">
              <dt className="text-[11px] text-muted">{k}</dt>
              <dd className="font-mono text-sm font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-bold">
            Tempat pengujian
            <input
              value={open.location}
              onChange={(e) => updateSessionMeta(open.code, { location: e.target.value })}
              className="field"
            />
          </label>
          <label className="space-y-1 text-xs font-bold">
            Catatan
            <input
              value={open.notes}
              onChange={(e) => updateSessionMeta(open.code, { notes: e.target.value })}
              placeholder="mis. tanah sangat lembap"
              className="field"
            />
          </label>
        </div>
        <button onClick={() => setConfirm('session')} disabled={phase !== 'idle'} className="btn-danger">
          <RotateCcw className="h-4 w-4" />
          Reset sesi {open.code}
        </button>
        {phase !== 'idle' && (
          <p className="text-xs text-muted">
            Tombol reset terkunci selama pengukuran berjalan. Tekan Hentikan di halaman Ukur dulu.
          </p>
        )}
      </section>

      <section className="card flex flex-wrap gap-2">
        <button
          onClick={() => sendToClassification() && navigate('/classification')}
          disabled={!hasData}
          className="btn-primary"
        >
          Klasifikasikan data ini
        </button>
        <button onClick={handleExportDatasetCsv} disabled={!hasData} className="btn-secondary">
          <Download className="h-4 w-4" />
          Unduh data sensor (CSV)
        </button>
        <button onClick={handleExportLogbookCsv} className="btn-secondary">
          <FileSpreadsheet className="h-4 w-4" />
          Unduh lembar catatan (CSV)
        </button>
        <button onClick={() => setConfirm('all')} disabled={phase !== 'idle'} className="btn-danger sm:ml-auto">
          <Trash2 className="h-4 w-4" />
          Reset Semua 20 sesi
        </button>
      </section>

      {confirm && (
        <ConfirmDialog
          title={confirm === 'all' ? 'Reset semua 20 sesi?' : `Reset sesi ${open.code}?`}
          message={`${deleteCount} baris data sensor${
            confirm === 'all' ? ' dan seluruh lembar catatan' : ' dan catatan sesi ini'
          } akan dihapus${dbConnected ? ', termasuk di database Neon' : ''}. Tidak bisa dibatalkan.`}
          confirmLabel={`Hapus ${deleteCount} baris`}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            void (confirm === 'all' ? resetAllAcquisition() : resetSessionData(open.code));
            setConfirm(null);
          }}
        />
      )}
    </>
  );
};
