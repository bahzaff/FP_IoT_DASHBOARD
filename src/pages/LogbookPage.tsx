import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Ellipsis, RotateCcw, Trash2 } from 'lucide-react';
import { useSensorSession } from '../context/SensorSessionContext';
import {
  ALL_SESSION_CODES,
  BASELINE_TARGET_ROWS,
  getUlanganFromSession,
  SAMPLING_TARGET_ROWS,
  SessionCode,
  SessionLogEntry,
  SOIL_GROUP_CODES,
  TOTAL_SESI,
  ULANGAN_PER_LOKASI,
} from '../types/sensor';
import { rowSource } from '../utils/dataSource';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DownloadMenu } from '../components/Logbook/DownloadMenu';

type Status = 'belum' | 'sebagian' | 'selesai';

const statusOf = (e: SessionLogEntry): Status =>
  e.completed ? 'selesai' : e.sampleCount > 0 || e.baselineCount > 0 ? 'sebagian' : 'belum';

const STATUS_STYLE: Record<Status, string> = {
  belum: 'border-dashed border-line bg-panel',
  sebagian: 'border-warn bg-warn/15',
  selesai: 'border-leaf bg-leaf text-onleaf',
};

const rb = (n: number) => n.toLocaleString('id-ID');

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
  const simCodes = new Set(
    allRecordedRows.filter((r) => rowSource(r.id) === 'simulator').map((r) => r.session_code)
  );
  const doneCount = logbook.filter((e) => e.completed).length;
  const sessionsWithData = new Set(allRecordedRows.map((r) => r.session_code)).size;
  const openRows = rowsOf(open.code).length;
  const openHasData = openRows > 0 || open.sampleCount > 0 || open.baselineCount > 0;
  const deleteCount = confirm === 'all' ? allRecordedRows.length : openRows;
  const busyElsewhere = phase !== 'idle' && open.code !== activeSessionCode;
  const ulanganOpen = getUlanganFromSession(open.code);

  const facts: [string, string][] = [
    ['Tanggal', open.date || '-'],
    ['Mulai', open.startTime || '-'],
    ['Selesai', open.endTime || '-'],
    ['Data sampling', `${open.sampleCount}/${SAMPLING_TARGET_ROWS}`],
    ['Data baseline', `${open.baselineCount}/${BASELINE_TARGET_ROWS}`],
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
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <div className="text-2xl font-extrabold tabular-nums">
              {doneCount}/{TOTAL_SESI} <span className="text-base font-bold text-muted">sesi selesai</span>
            </div>
            <p className="text-sm text-muted">
              Pilih satu kotak untuk melihat dan mengubah sesinya. Huruf S di pojok berarti isinya data simulator.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-bold">
            {(['belum', 'sebagian', 'selesai'] as Status[]).map((s) => (
              <span key={s} className="flex items-center gap-1.5">
                <span className={`h-4 w-4 rounded border-2 ${STATUS_STYLE[s]}`} />
                {s} ({logbook.filter((e) => statusOf(e) === s).length})
              </span>
            ))}
            <button onClick={() => setOpenCode(activeSessionCode)} className="btn-link !text-xs min-h-11">
              Sesi aktif {activeSessionCode}
            </button>
          </div>
        </div>

        <div className="grid gap-x-10 lg:grid-cols-2">
          {SOIL_GROUP_CODES.map((group) => {
            const entries = logbook.filter((e) => e.groupCode === group);
            const done = entries.filter((e) => e.completed).length;
            return (
              <div key={group} className="border-t border-line py-3">
                <div className="mb-2 flex items-center gap-2 text-sm font-bold">
                  <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: soilGroups[group].color }} />
                  <span className="min-w-0 flex-1 truncate">
                    {group} {soilGroups[group].name}
                  </span>
                  <span className="font-mono tabular-nums">
                    {done}/{ULANGAN_PER_LOKASI}
                  </span>
                </div>
                <div
                  className="mb-3 h-1.5 overflow-hidden rounded-full bg-line"
                  role="img"
                  aria-label={`${done} dari ${ULANGAN_PER_LOKASI} sesi selesai`}
                >
                  <div className="h-full bg-leaf" style={{ width: `${(done / ULANGAN_PER_LOKASI) * 100}%` }} />
                </div>
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                  {entries.map((e) => {
                    const st = statusOf(e);
                    const isActive = e.code === activeSessionCode;
                    return (
                      <button
                        key={e.code}
                        onClick={() => setOpenCode(e.code)}
                        aria-pressed={e.code === open.code}
                        aria-label={`Sesi ${e.code}, ${st}${isActive ? ', sesi aktif' : ''}${
                          simCodes.has(e.code) ? ', data simulator' : ''
                        }`}
                        className={`relative flex min-h-12 flex-col items-center justify-center rounded-lg border-2 py-1 ${
                          STATUS_STYLE[st]
                        } ${e.code === open.code ? 'ring-4 ring-soil' : ''}`}
                      >
                        <span className="font-mono text-xs font-bold">U{getUlanganFromSession(e.code)}</span>
                        <span className="flex h-3.5 items-center text-[10px] font-bold leading-none">
                          {isActive ? 'aktif' : st === 'selesai' ? <Check className="h-3 w-3" /> : st === 'sebagian' ? <Ellipsis className="h-3 w-3" /> : null}
                        </span>
                        {simCodes.has(e.code) && (
                          <span className="absolute right-1 top-0.5 text-[9px] font-extrabold leading-none">S</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card space-y-3 !border-2 !border-soil">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">
            Sesi {open.code}{' '}
            <span className="text-sm font-semibold text-muted">
              ulangan {ulanganOpen} dari {ULANGAN_PER_LOKASI}, sesi ke-{ALL_SESSION_CODES.indexOf(open.code) + 1} dari{' '}
              {TOTAL_SESI}
            </span>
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
        <button
          onClick={() => setConfirm('session')}
          disabled={phase !== 'idle' || !openHasData}
          className="btn-danger"
        >
          <RotateCcw className="h-4 w-4" />
          Reset sesi {open.code}
        </button>
        {phase !== 'idle' ? (
          <p className="text-xs text-muted">
            Tombol reset terkunci selama pengukuran berjalan. Tekan Hentikan di halaman Ukur dulu.
          </p>
        ) : (
          !openHasData && <p className="text-xs text-muted">Sesi ini belum berisi data, jadi tidak ada yang perlu direset.</p>
        )}
      </section>

      <DownloadMenu
        rows={allRecordedRows}
        openCode={open.code}
        soilGroups={soilGroups}
        onExportLogbook={handleExportLogbookCsv}
      />

      <section className="flex flex-wrap gap-2 border-t border-line pt-4">
        <button
          onClick={() => sendToClassification() && navigate('/classification')}
          disabled={!hasData}
          className="btn-primary"
        >
          Klasifikasikan data ini
        </button>
        <button
          onClick={() => setConfirm('all')}
          disabled={phase !== 'idle' || allRecordedRows.length === 0}
          title={allRecordedRows.length === 0 ? 'Belum ada data yang bisa dihapus' : undefined}
          className="btn-danger sm:ml-auto"
        >
          <Trash2 className="h-4 w-4" />
          Reset semua {TOTAL_SESI} sesi
        </button>
      </section>

      {confirm && (
        <ConfirmDialog
          title={confirm === 'all' ? `Reset semua ${TOTAL_SESI} sesi?` : `Reset sesi ${open.code}?`}
          message={`${rb(deleteCount)} baris data sensor${
            confirm === 'all' ? ` dari ${sessionsWithData} sesi dan seluruh lembar catatan` : ' dan catatan sesi ini'
          } akan dihapus${dbConnected ? ', termasuk di database Neon' : ' dari browser ini'}. Tidak bisa dibatalkan.`}
          confirmLabel={`Hapus ${rb(deleteCount)} baris`}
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
