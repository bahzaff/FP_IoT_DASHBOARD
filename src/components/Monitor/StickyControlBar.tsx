import React, { useEffect, useState } from 'react';
import { Fan, Pause, Play } from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { SAMPLING_MIN_SECONDS } from '../../types/sensor';
import { BASELINE_TARGET, SAMPLING_TARGET, STALL_SEC } from './ExperimentWorkflowPanel';

const PHASE_NAME = {
  idle: 'Belum merekam',
  preheating: 'Pemanasan',
  baseline: 'Baseline',
  sampling: 'Sampling',
  purging: 'Bersihkan',
};

/** Bar yang selalu terlihat: status langkah, status data, pompa, dan jeda */
export const StickyControlBar: React.FC = () => {
  const {
    connectionMode,
    phase,
    isTimerRunning,
    formattedRemaining,
    formattedRecordElapsed,
    samplingElapsedSec,
    lastDataAt,
    unsyncedCount,
    dbConnected,
    activeSessionCode,
    activeLogEntry,
    allRecordedRows,
    pumpOn,
    pumpAutoMode,
    togglePump,
    setPumpAutoMode,
    pauseOrResumePhase,
  } = useSensorSession();

  // Hitung ulang "X dtk lalu" tiap detik, juga saat tidak ada data masuk
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const connected = connectionMode !== 'disconnected';
  const ageSec = lastDataAt ? Math.max(0, Math.floor((now - lastDataAt) / 1000)) : null;
  const fresh = connected && ageSec !== null && ageSec < STALL_SEC;
  const dataText = !connected
    ? 'Alat belum terhubung'
    : ageSec === null
    ? 'Belum ada data'
    : ageSec < 120
    ? `Data ${ageSec} dtk lalu`
    : `Data ${Math.floor(ageSec / 60)} mnt lalu`;

  const rows = (p: 'baseline' | 'sampling') =>
    allRecordedRows.filter((r) => r.session_code === activeSessionCode && r.phase === p).length;
  const samplingRows = Math.max(activeLogEntry.sampleCount, rows('sampling'));
  const showSampling = phase === 'sampling' || (phase !== 'baseline' && samplingRows > 0);
  const count = showSampling
    ? phase === 'sampling' ? activeLogEntry.sampleCount : samplingRows
    : phase === 'baseline' ? activeLogEntry.baselineCount : rows('baseline');
  const target = showSampling ? SAMPLING_TARGET : BASELINE_TARGET;

  const recording = phase === 'baseline' || phase === 'sampling';
  const time =
    phase === 'idle' ? null : recording ? formattedRecordElapsed : formattedRemaining;
  const paused = phase !== 'idle' && !isTimerRunning;
  const title = paused
    ? 'Dijeda'
    : phase !== 'idle' || count === 0
    ? PHASE_NAME[phase]
    : count < target
    ? 'Berhenti'
    : showSampling
    ? 'Sampling selesai'
    : 'Baseline selesai';

  // Status simpan: baris yang belum terkonfirmasi di database ditunjukkan terang-terangan
  const pendingDb = dbConnected && unsyncedCount > 0;
  const saveText = !dbConnected
    ? 'Tersimpan di browser ini saja'
    : pendingDb
    ? `${unsyncedCount} baris belum masuk database, dikirim ulang otomatis`
    : 'Semua baris tersimpan di database';

  const button = 'btn h-11 shrink-0 !px-3';
  const quiet = 'border-onside/40 enabled:hover:bg-onside/10';

  return (
    <section
      aria-label="Kontrol cepat"
      className="sticky top-0 z-30 -mx-3 space-y-2 border-b border-onside/15 bg-side px-3 py-2.5 text-onside shadow-lg sm:mx-0 sm:rounded-b-2xl sm:px-4 lg:flex lg:items-center lg:gap-4 lg:space-y-0"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {time && (
          <div className="font-mono text-2xl font-semibold tabular-nums sm:text-3xl">
            {time}
            <span className="sr-only">{recording ? ' waktu berjalan' : ' sisa waktu'}</span>
          </div>
        )}
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-sm font-extrabold">
            {title}
          </div>
          <div className="truncate font-mono text-xs">
            {recording && !paused
              ? showSampling
                ? `${count}/${target} baris, ${Math.min(samplingElapsedSec, SAMPLING_MIN_SECONDS)}/${SAMPLING_MIN_SECONDS} dtk`
                : `${count}/${target} baris` : `${showSampling ? 'Sampling' : 'Baseline'} ${count}/${target}`}
          </div>
          <div className={`truncate text-[11px] ${pendingDb ? 'font-bold text-stale' : 'opacity-75'}`}>
            {saveText}
          </div>
        </div>
        <div
          className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold ${
            connected && !fresh ? 'bg-stale text-onstale' : 'bg-onside/10'
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              !connected ? 'bg-onside/50' : fresh ? 'bg-live' : 'bg-onstale'
            }`}
          />
          {dataText}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={togglePump}
          aria-pressed={pumpOn}
          className={`${button} min-w-[7.5rem] ${pumpOn ? 'bg-onside text-side' : quiet}`}
        >
          <Fan className={`h-4 w-4 ${pumpOn ? 'motion-safe:animate-spin' : ''}`} />
          Pompa {pumpOn ? 'ON' : 'OFF'}
        </button>
        <select
          aria-label="Mode pompa"
          value={pumpAutoMode}
          onChange={(e) => setPumpAutoMode(e.target.value as typeof pumpAutoMode)}
          className="field h-11 min-w-0 flex-1 !px-2 lg:!w-40 lg:flex-none"
        >
          <option value="sampling_purging">Otomatis</option>
          <option value="purging_only">Auto bersih</option>
          <option value="manual">Manual</option>
        </select>
        {phase !== 'idle' && (
          <button onClick={pauseOrResumePhase} className={`${button} ${quiet}`}>
            {isTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {isTimerRunning ? 'Jeda' : 'Lanjutkan'}
          </button>
        )}
      </div>
    </section>
  );
};
