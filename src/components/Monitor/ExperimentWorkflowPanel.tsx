import React, { useEffect, useState } from 'react';
import { Check, Lock, RotateCcw, Square, TriangleAlert } from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import {
  BASELINE_TARGET_ROWS,
  INTERVAL_KIRIM_MS,
  SAMPLING_MIN_SECONDS,
  SAMPLING_TARGET_ROWS,
  SENSOR_META,
} from '../../types/sensor';
import { rowSource } from '../../utils/dataSource';
import { ConfirmDialog } from '../ConfirmDialog';

const STEPS = [
  { name: 'Hubungkan', term: 'alat ESP32' },
  { name: 'Pemanasan', term: 'pre-heating' },
  { name: 'Baseline', term: 'udara bersih' },
  { name: 'Sampling', term: 'sampel tanah' },
  { name: 'Bersihkan', term: 'purging' },
];

export const BASELINE_TARGET = BASELINE_TARGET_ROWS; // 30 baris, nilai asli di types/sensor.ts
export const SAMPLING_TARGET = SAMPLING_TARGET_ROWS; // 60 baris (dan minimal 60 detik)
/** Data dianggap macet bila tidak ada paket selama ini (alat mengirim tiap 1 detik) */
export const STALL_SEC = 6;

interface PendingConfirm {
  title: string;
  /** 'stop' = pesan dihitung ulang tiap render dari jumlah baris terbaru */
  message: string | 'stop';
  label: string;
  tone: 'danger' | 'primary';
  action: () => void;
}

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
    lastDataAt,
    activeSessionCode,
    activeLogEntry,
    allRecordedRows,
    dbConnected,
    phase,
    isTimerRunning,
    formattedRemaining,
    formattedRecordElapsed,
    samplingElapsedSec,
    remainingSec,
    purgingElapsedSec,
    preheatDurationSec,
    warmedUp,
    startPreheating,
    skipPreheating,
    startBaselinePhase,
    startSamplingPhase,
    startPurgingPhase,
    extendPurging,
    pauseOrResumePhase,
    stopPhase,
    baselineStability,
    goToNextSession,
  } = useSensorSession();

  const [confirm, setConfirm] = useState<PendingConfirm | null>(null);

  const { baseline, baselineCount, sampleCount, completed, purgingDurationSec } = activeLogEntry;
  const connected = connectionMode !== 'disconnected';
  const sessionRows = allRecordedRows.filter((r) => r.session_code === activeSessionCode);
  const baselineRows = sessionRows.filter((r) => r.phase === 'baseline').length;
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

  // ---- Peringatan data macet ----
  const ageSec = lastDataAt ? Math.floor((Date.now() - lastDataAt) / 1000) : null;
  const recording = phase === 'baseline' || phase === 'sampling';
  const stalled = connected && (ageSec === null ? phase !== 'idle' : ageSec >= STALL_SEC);
  const noData = connected && !currentValues;
  // Jangan mulai/lanjut merekam saat data belum ada atau sedang macet
  const blocked = noData || stalled;

  // ---- Konfirmasi ----
  const askRestartSampling = () =>
    setConfirm({
      title: `Ulangi Sampling ${activeSessionCode} dari 0?`,
      message: `${samplingRows} baris Sampling sesi ini akan dihapus${
        dbConnected ? ', termasuk di database Neon' : ' dari browser ini'
      }. Tidak bisa dibatalkan. Kalau hanya terputus, pilih "Lanjutkan" saja.`,
      label: `Hapus ${samplingRows} baris dan ulangi`,
      tone: 'danger',
      action: () => startSamplingPhase('restart'),
    });

  const askRestartBaseline = () =>
    setConfirm({
      title: `Ukur ulang Baseline ${activeSessionCode}?`,
      message: `${baselineRows} baris Baseline lama dihapus${
        dbConnected ? ', termasuk di database Neon' : ' dari browser ini'
      }, lalu Baseline diukur dari 0.${
        samplingRows > 0 ? ` Data Sampling (${samplingRows} baris) tetap ada, tapi dibandingkan dengan Baseline lama.` : ''
      }`,
      label: 'Hapus dan ukur ulang',
      tone: 'danger',
      action: () => startBaselinePhase('restart'),
    });

  // Pesan dihitung ulang tiap render, karena rekaman tetap jalan selama dialog terbuka
  const stopMessage = () => {
    if (phase === 'preheating') return 'Pemanasan berhenti dan nanti mulai lagi dari awal.';
    if (phase === 'purging') return `Waktu bersihkan tercatat ${purgingElapsedSec} detik.`;
    const rows = phase === 'baseline' ? baselineCount : phase === 'sampling' ? sampleCount : 0;
    return `${rows} baris yang sudah terekam tetap tersimpan. Nanti bisa dilanjutkan dari baris ke-${rows + 1}.`;
  };

  // Fase selesai sendiri saat dialog Hentikan terbuka: tutup dialognya
  useEffect(() => {
    if (phase === 'idle') setConfirm((c) => (c?.message === 'stop' ? null : c));
  }, [phase]);

  const askStop = () =>
    setConfirm({
      title: `Hentikan ${STEPS[active].name}?`,
      message: 'stop',
      label: 'Hentikan',
      tone: 'primary',
      action: stopPhase,
    });

  // Jeda/Lanjutkan sudah ada di bar atas; di sini cukup Hentikan
  const stopControls = phase !== 'idle' && (
    <div className="flex gap-2">
      <button onClick={askStop} className="btn-secondary">
        <Square className="h-4 w-4" />
        Hentikan
      </button>
    </div>
  );

  const timer = (text: string, caption?: string) => (
    <div>
      <div className="font-mono text-3xl font-semibold tabular-nums sm:text-4xl">{text}</div>
      {caption && <div className="text-xs text-muted">{caption}</div>}
    </div>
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

  // Sampling selesai bila DUA syarat terpenuhi: waktu dan jumlah data
  const samplingSeconds =
    phase === 'sampling' ? samplingElapsedSec : Math.floor((samplingRows * INTERVAL_KIRIM_MS) / 1000);
  const meter = (label: string, value: number, target: number, unit: string) => {
    const met = value >= target;
    return (
      <div className="w-full">
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-bold">{label}</span>
          <span className="flex items-center gap-1 font-mono font-bold tabular-nums">
            {met && <Check className="h-3.5 w-3.5 text-leaf" aria-label="terpenuhi" />}
            {Math.min(value, target)}/{target} {unit}
          </span>
        </div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-line">
          <div
            className={`h-full ${met ? 'bg-leaf' : 'bg-soil'}`}
            style={{ width: `${Math.min(100, (value / target) * 100)}%` }}
          />
        </div>
      </div>
    );
  };
  const samplingProgress = (rowsNow: number, secNow: number) => {
    const waitRows = rowsNow < SAMPLING_TARGET && secNow >= SAMPLING_MIN_SECONDS;
    const waitTime = rowsNow >= SAMPLING_TARGET && secNow < SAMPLING_MIN_SECONDS;
    return (
      <div className="w-full max-w-md space-y-2.5">
        {meter('Waktu', secNow, SAMPLING_MIN_SECONDS, 'detik')}
        {meter('Data masuk', rowsNow, SAMPLING_TARGET, 'baris')}
        <p className="text-xs text-muted">
          {waitRows
            ? `Waktu sudah cukup. Menunggu ${SAMPLING_TARGET - rowsNow} data lagi.`
            : waitTime
            ? `Data sudah cukup. Menunggu ${SAMPLING_MIN_SECONDS - secNow} detik lagi.`
            : `Sampling selesai sendiri setelah ${SAMPLING_MIN_SECONDS} detik dan ${SAMPLING_TARGET} baris terpenuhi.`}
        </p>
      </div>
    );
  };

  const primary = 'btn-primary w-full !py-3.5 !text-base sm:w-auto sm:!px-10';
  const restartLink = (label: string, onClick: () => void) => (
    <button onClick={onClick} disabled={blocked} className="btn-link min-h-11">
      <RotateCcw className="h-3.5 w-3.5" />
      {label}
    </button>
  );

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
            : `${String(preheatDurationSec / 60).padStart(2, '0')}:00`,
          phase === 'preheating' ? 'Sisa waktu' : undefined
        )}
        {phase === 'idle' ? (
          <>
            <button onClick={() => startPreheating()} className={primary}>
              Mulai pemanasan
            </button>
            <button onClick={skipPreheating} className="btn-link min-h-11">
              Sensor sudah panas? Lewati pemanasan
            </button>
          </>
        ) : (
          stopControls
        )}
      </>
    );
  } else if (active === 2) {
    const partial = phase === 'idle' && !wrongBaseline && baselineRows > 0 && baselineRows < BASELINE_TARGET;
    instruction = wrongBaseline
      ? 'Baseline sesi ini diambil dari sumber lain (Simulator atau alat). Ukur ulang sebelum Sampling.'
      : partial
      ? `Baseline sempat berhenti di ${baselineRows} baris. Lanjutkan sampai ${BASELINE_TARGET} baris.`
      : `Isi chamber (wadah uji) dengan udara bersih. Berhenti sendiri di ${BASELINE_TARGET} baris.`;
    body = (
      <>
        {phase === 'baseline' && timer(formattedRecordElapsed, 'Waktu berjalan')}
        {progress(phase === 'baseline' ? baselineCount : wrongBaseline ? 0 : baselineRows, BASELINE_TARGET)}
        {phase !== 'idle' ? (
          stopControls
        ) : partial ? (
          <>
            <button onClick={() => startBaselinePhase('resume')} disabled={blocked} className={primary}>
              Lanjutkan Baseline (baris {baselineRows + 1}–{BASELINE_TARGET})
            </button>
            {restartLink('Ulangi Baseline dari 0', askRestartBaseline)}
          </>
        ) : (
          <button
            onClick={() => (baselineRows > 0 ? askRestartBaseline() : startBaselinePhase('restart'))}
            disabled={blocked}
            className={primary}
          >
            {wrongBaseline ? 'Ukur ulang Baseline' : `Mulai Baseline (sampai ${BASELINE_TARGET} baris)`}
          </button>
        )}
      </>
    );
  } else if (active === 3) {
    const partial = phase === 'idle' && samplingRows > 0 && samplingRows < SAMPLING_TARGET;
    instruction = partial
      ? `Sampling sempat berhenti di ${samplingRows} baris. Pastikan sampel tanah masih di chamber, lalu lanjutkan.`
      : `Masukkan sampel tanah ke chamber, lalu tutup. Selesai sendiri setelah ${SAMPLING_MIN_SECONDS} detik dan ${SAMPLING_TARGET} baris terpenuhi.`;
    body = (
      <>
        {phase === 'sampling' && timer(formattedRecordElapsed, 'Waktu berjalan')}
        {samplingProgress(phase === 'sampling' ? sampleCount : samplingRows, samplingSeconds)}
        {phase !== 'idle' ? (
          stopControls
        ) : partial ? (
          <>
            <button onClick={() => startSamplingPhase('resume')} disabled={blocked} className={primary}>
              Lanjutkan Sampling (baris {samplingRows + 1}–{SAMPLING_TARGET})
            </button>
            <div className="flex flex-wrap gap-4">
              {restartLink('Ulangi Sampling dari 0', askRestartSampling)}
              {restartLink('Ukur ulang Baseline', askRestartBaseline)}
            </div>
          </>
        ) : (
          <>
            <button onClick={() => startSamplingPhase('restart')} disabled={blocked} className={primary}>
              Mulai Sampling ({SAMPLING_MIN_SECONDS} detik, {SAMPLING_TARGET} baris)
            </button>
            {restartLink('Ukur ulang Baseline', askRestartBaseline)}
          </>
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
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {baselineStability.items.map((item) => (
                <span
                  key={item.key}
                  className={`font-mono text-xs font-semibold ${
                    item.withinTolerance ? 'text-leaf' : 'text-warn'
                  }`}
                >
                  {SENSOR_META[item.key].label} {item.deviationPct}%{' '}
                  {item.withinTolerance ? 'stabil' : 'belum'}
                </span>
              ))}
            </div>
          </div>
        )}
        {stopControls}
        <div className="flex flex-wrap gap-4">
          {!canNext && (
            <button onClick={goToNextSession} className="btn-link min-h-11">
              Lanjut Sesi tanpa menunggu stabil
            </button>
          )}
          {phase === 'idle' && restartLink('Ulangi Sampling dari 0', askRestartSampling)}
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

        {stalled && active > 0 && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border-2 border-warn bg-warn/10 px-3 py-2 text-sm">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
            <div>
              <div className="font-extrabold">
                {ageSec === null ? 'Belum ada data masuk dari alat.' : `Data terakhir masuk ${ageSec} detik lalu.`}
              </div>
              <div>
                Cek alat masih menyala dan laptop di WiFi yang sama.
                {recording && isTimerRunning && ' Perekaman menunggu dan lanjut sendiri begitu data masuk lagi.'}
              </div>
            </div>
          </div>
        )}
        {recording && !isTimerRunning && (
          <p className="text-sm font-semibold text-warn">Dijeda. Data yang masuk sekarang tidak direkam.</p>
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
              <option value={INTERVAL_KIRIM_MS}>Asli (1 detik)</option>
              <option value={250}>Demo cepat (0,25 detik)</option>
            </select>
          </label>
        )}
      </div>

      <ul className="grid gap-x-6 sm:grid-cols-2">
        {STEPS.map((step, i) =>
          i === active ? null : (
            <li key={step.name} className="flex items-center gap-2 border-b border-line py-2 text-xs">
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

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message === 'stop' ? stopMessage() : confirm.message}
          confirmLabel={confirm.label}
          tone={confirm.tone}
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            const run = confirm.action;
            setConfirm(null);
            run();
          }}
        />
      )}
    </section>
  );
};
