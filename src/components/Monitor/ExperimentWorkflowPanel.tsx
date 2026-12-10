import React, { useState } from 'react';
import { Check, Lock, Pause, Play, Square } from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { SENSOR_META } from '../../types/sensor';
import { rowSource } from '../../utils/dataSource';
import { ConfirmDialog } from '../ConfirmDialog';

const STEPS = [
  { name: 'Hubungkan', term: 'alat ESP32' },
  { name: 'Pemanasan', term: 'pre-heating' },
  { name: 'Baseline', term: 'udara bersih' },
  { name: 'Sampling', term: 'sampel tanah' },
  { name: 'Bersihkan', term: 'purging' },
];

export const ExperimentWorkflowPanel: React.FC = () => {
  const {
    connectionMode,
    isConnecting,
    isWebSerialSupported,
    connectWifi,
    connectSerial,
    startSimulator,
    simulatorIntervalMs,
    setSimulatorIntervalMs,
    currentValues,
    activeSessionCode,
    activeLogEntry,
    allRecordedRows,
    dbConnected,
    phase,
    isTimerRunning,
    formattedRemaining,
    remainingSec,
    purgingElapsedSec,
    preheatDurationSec,
    warmedUp,
    startPreheating,
    startBaselinePhase,
    startSamplingPhase,
    startPurgingPhase,
    extendPurging,
    pauseOrResumePhase,
    stopPhase,
    baselineStability,
    goToNextSession,
  } = useSensorSession();

  const [confirmRedo, setConfirmRedo] = useState(false);

  const { baseline, baselineCount, sampleCount, completed, purgingDurationSec } = activeLogEntry;
  const connected = connectionMode !== 'disconnected';
  const sessionRows = allRecordedRows.filter((r) => r.session_code === activeSessionCode);
  const samplingRows = Math.max(sampleCount, sessionRows.filter((r) => r.phase === 'sampling').length);

  // Baseline simulator tidak boleh dipakai untuk sampel dari alat, dan sebaliknya
  const lastBaselineRow = [...sessionRows].reverse().find((r) => r.phase === 'baseline');
  const baselineSource = lastBaselineRow ? rowSource(lastBaselineRow.id) : '';
  const wrongBaseline =
    connected &&
    baselineSource !== '' &&
    (baselineSource === 'simulator') !== (connectionMode === 'simulator');
  const baselineOk = !!baseline && !wrongBaseline;

  const phaseStep = { idle: -1, preheating: 1, baseline: 2, sampling: 3, purging: 4 }[phase];
  const active =
    phaseStep >= 0
      ? phaseStep
      : !connected
      ? 0
      : completed
      ? 4
      : baselineOk
      ? 3
      : warmedUp
      ? 2
      : 1;

  const done = [
    connected,
    warmedUp,
    baselineOk,
    completed,
    completed && purgingDurationSec > 0 && baselineStability.ready,
  ];

  const lockReason = (i: number) => {
    if (!connected) return 'Hubungkan alat dulu';
    if (phase !== 'idle') return `Tunggu ${STEPS[active].name} selesai`;
    return `Selesaikan ${STEPS[Math.max(active, i - 1)].name} dulu`;
  };

  const sampling = () => (samplingRows > 0 ? setConfirmRedo(true) : startSamplingPhase());
  const noData = connected && !currentValues;

  const stopControls = phase !== 'idle' && (
    <div className="flex gap-2">
      <button onClick={pauseOrResumePhase} className="btn-secondary">
        {isTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        {isTimerRunning ? 'Jeda' : 'Lanjutkan'}
      </button>
      <button onClick={stopPhase} className="btn-secondary">
        <Square className="h-4 w-4" />
        Hentikan
      </button>
    </div>
  );

  const timer = (text: string) => (
    <div className="font-mono text-4xl font-semibold tabular-nums sm:text-5xl">{text}</div>
  );

  const progress = (value: number, target: number) => (
    <div className="w-full">
      <div className="font-mono text-sm font-bold">
        {value}/{target} baris
      </div>
      <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-line">
        <div className="h-full bg-leaf" style={{ width: `${Math.min(100, (value / target) * 100)}%` }} />
      </div>
    </div>
  );

  const primary = 'btn-primary w-full !py-3.5 !text-base sm:w-auto sm:!px-10';

  let instruction = '';
  let body: React.ReactNode = null;

  if (active === 0) {
    instruction = 'Nyalakan alat ESP32, lalu hubungkan. Tidak ada alat? Coba Simulator.';
    body = (
      <>
        <button onClick={() => void connectWifi()} disabled={isConnecting} className={primary}>
          Hubungkan alat lewat WiFi
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => void connectSerial()}
            disabled={!isWebSerialSupported || isConnecting}
            className="btn-secondary"
          >
            Pakai kabel USB
          </button>
          <button onClick={() => void startSimulator()} className="btn-secondary">
            Coba Simulator (data palsu)
          </button>
        </div>
      </>
    );
  } else if (active === 1) {
    instruction = `Biarkan sensor memanas ${preheatDurationSec / 60} menit. Lamanya bisa diubah di Lanjutan.`;
    body = (
      <>
        {timer(
          phase === 'preheating'
            ? formattedRemaining
            : `${String(preheatDurationSec / 60).padStart(2, '0')}:00`
        )}
        {phase === 'idle' ? (
          <button onClick={() => startPreheating()} className={primary}>
            Mulai pemanasan
          </button>
        ) : (
          stopControls
        )}
      </>
    );
  } else if (active === 2) {
    instruction = wrongBaseline
      ? 'Baseline sesi ini diambil dari sumber lain (Simulator atau alat). Ukur ulang sebelum Sampling.'
      : 'Isi chamber (wadah uji) dengan udara bersih. Berhenti sendiri di 15 baris.';
    body = (
      <>
        {phase === 'baseline' && timer(formattedRemaining)}
        {progress(phase === 'idle' && !baselineOk ? 0 : baselineCount, 15)}
        {phase === 'idle' ? (
          <button onClick={startBaselinePhase} disabled={noData} className={primary}>
            Mulai Baseline (30 detik)
          </button>
        ) : (
          stopControls
        )}
      </>
    );
  } else if (active === 3) {
    instruction = 'Masukkan sampel tanah ke chamber, lalu tutup. Berhenti sendiri di 90 baris.';
    body = (
      <>
        {phase === 'sampling' && timer(formattedRemaining)}
        {progress(sampleCount, 90)}
        {phase === 'idle' ? (
          <>
            <button onClick={sampling} disabled={noData} className={primary}>
              {samplingRows > 0 ? 'Ulangi Sampling' : 'Mulai Sampling (3 menit)'}
            </button>
            <button onClick={startBaselinePhase} disabled={noData} className="btn-link">
              Ukur ulang Baseline
            </button>
          </>
        ) : (
          stopControls
        )}
      </>
    );
  } else {
    const stable = baselineStability.ready;
    const purged = phase === 'purging' || purgingDurationSec > 0;
    const canNext = purged && stable;
    instruction = !purged
      ? 'Keluarkan sampel tanah, lalu alirkan udara bersih sampai sensor kembali ke baseline.'
      : stable
      ? 'Sensor sudah stabil (dalam ±10% dari baseline). Lanjut ke sesi berikutnya.'
      : 'Tunggu sampai kelima sensor kembali dalam ±10% dari baseline.';
    body = (
      <>
        {phase === 'purging' && (
          <div className="flex items-baseline gap-3">
            {timer(formattedRemaining)}
            <span className="text-sm text-muted">sudah {purgingElapsedSec} detik</span>
          </div>
        )}
        {canNext ? (
          <button onClick={goToNextSession} className={primary}>
            Lanjut Sesi Berikutnya
          </button>
        ) : phase === 'idle' ? (
          <button onClick={() => startPurgingPhase()} className={primary}>
            Mulai Bersihkan
          </button>
        ) : remainingSec === 0 ? (
          <button onClick={() => extendPurging(30)} className={primary}>
            Tambah 30 detik
          </button>
        ) : null}
        {purged && baselineStability.items.length > 0 && (
          <div>
            <div className="mb-1.5 text-sm font-bold">
              {baselineStability.stableCount}/5 sensor stabil (±10%)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {baselineStability.items.map((item) => (
                <span
                  key={item.key}
                  className={`rounded-lg border px-2 py-1 font-mono text-xs font-semibold ${
                    item.withinTolerance ? 'border-leaf bg-leaf/10' : 'border-warn bg-warn/10'
                  }`}
                >
                  {item.withinTolerance ? '✓' : '…'} {SENSOR_META[item.key].label} {item.deviationPct}%
                </span>
              ))}
            </div>
          </div>
        )}
        {stopControls}
        <div className="flex flex-wrap gap-4">
          {!canNext && (
            <button onClick={goToNextSession} className="btn-link">
              Lanjut Sesi tanpa menunggu stabil
            </button>
          )}
          {phase === 'idle' && (
            <button onClick={sampling} disabled={!connected} className="btn-link">
              Ulangi Sampling
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <section className="space-y-3">
      <ol className="grid grid-cols-5 gap-1 sm:gap-2">
        {STEPS.map((step, i) => (
          <li
            key={step.name}
            aria-current={i === active ? 'step' : undefined}
            className={`min-w-0 border-t-4 pt-1.5 ${
              i === active ? 'border-soil' : done[i] ? 'border-leaf' : 'border-line'
            }`}
          >
            <div className="flex items-center gap-1 text-xs font-extrabold">
              {done[i] && i !== active ? <Check className="h-3.5 w-3.5 text-leaf" /> : i + 1}
            </div>
            <div className={`truncate text-[11px] sm:text-sm ${i === active ? 'font-extrabold' : 'text-muted'}`}>
              {step.name}
            </div>
          </li>
        ))}
      </ol>

      <div className="card space-y-3 !border-2 !border-soil">
        <div>
          <h2 className="text-xl font-extrabold">
            {active + 1}. {STEPS[active].name}
            <span className="ml-2 text-xs font-semibold text-muted">{STEPS[active].term}</span>
          </h2>
          <p className="mt-1 text-sm">{instruction}</p>
        </div>
        {noData && active > 1 && phase === 'idle' && (
          <p className="text-sm font-semibold text-warn">Belum ada data masuk dari alat.</p>
        )}
        <div className="flex flex-col items-start gap-3">{body}</div>
        {connectionMode === 'simulator' && (
          <label className="flex items-center gap-2 text-xs text-muted">
            Kecepatan simulator
            <select
              value={simulatorIntervalMs}
              onChange={(e) => setSimulatorIntervalMs(Number(e.target.value))}
              className="field !w-auto !py-1 !text-xs"
            >
              <option value={2000}>Asli (2 detik)</option>
              <option value={500}>Demo cepat (0,5 detik)</option>
            </select>
          </label>
        )}
      </div>

      <ul className="grid gap-1.5 sm:grid-cols-2">
        {STEPS.map((step, i) =>
          i === active ? null : (
            <li key={step.name} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-xs">
              {done[i] ? (
                <Check className="h-4 w-4 shrink-0 text-leaf" />
              ) : (
                <Lock className="h-4 w-4 shrink-0 text-muted" />
              )}
              <span className="font-bold">
                {i + 1}. {step.name}
              </span>
              <span className="text-muted">{done[i] ? 'Selesai' : lockReason(i)}</span>
            </li>
          )
        )}
      </ul>

      {confirmRedo && (
        <ConfirmDialog
          title={`Ulangi Sampling sesi ${activeSessionCode}?`}
          message={`${samplingRows} baris data sampling sesi ini akan dihapus${
            dbConnected ? ', termasuk di database Neon' : ''
          }. Tidak bisa dibatalkan.`}
          confirmLabel={`Hapus ${samplingRows} baris dan ulangi`}
          onCancel={() => setConfirmRedo(false)}
          onConfirm={() => {
            setConfirmRedo(false);
            startSamplingPhase();
          }}
        />
      )}
    </section>
  );
};
