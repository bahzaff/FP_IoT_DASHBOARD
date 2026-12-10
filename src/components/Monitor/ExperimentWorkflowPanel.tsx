import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FastForward,
  Flame,
  Gauge,
  Pause,
  Play,
  Plus,
  Square,
  Wind,
} from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { SENSOR_META } from '../../types/sensor';

export const ExperimentWorkflowPanel: React.FC = () => {
  const {
    connectionMode,
    startSimulator,
    activeSessionCode,
    activeLogEntry,
    phase,
    isTimerRunning,
    formattedRemaining,
    purgingElapsedSec,
    preheatDurationSec,
    setPreheatDurationSec,
    purgingTargetSec,
    setPurgingTargetSec,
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

  const ensureStreamOrWarn = (action: () => void) => {
    if (connectionMode === 'disconnected') {
      // Conveniently auto-start simulator if user hasn't connected hardware yet? No, keep explicit or prompt.
      void startSimulator().then(action);
      return;
    }
    action();
  };

  return (
    <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 space-y-4">
      {/* Header + Active Timer Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
            <span>Workflow Akuisisi 4 Fase — Sesi</span>
            <span className="px-2 py-0.5 rounded-lg bg-brand-500/15 text-brand-500 font-mono text-xs">
              {activeSessionCode}
            </span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Ikuti urutan Pre-heating → Baseline (15 baris) → Sampling (90 baris) → Purging (±10% baseline)
          </p>
        </div>

        {/* Live Countdown Pill */}
        <div className="flex items-center gap-2">
          {phase !== 'idle' && (
            <>
              <div className="px-3.5 py-1.5 rounded-2xl bg-zinc-900 dark:bg-zinc-950 border border-zinc-700 text-white flex items-center gap-2.5">
                <span className="text-[10px] uppercase tracking-wider font-bold text-brand-400">
                  {phase}
                </span>
                <span className="dot-digits text-2xl leading-none">{formattedRemaining}</span>
              </div>
              <button
                onClick={pauseOrResumePhase}
                className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-brand-500"
                title={isTimerRunning ? 'Jeda timer' : 'Lanjutkan timer'}
              >
                {isTimerRunning ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <button
                onClick={stopPhase}
                className="p-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-500 hover:bg-rose-500/20"
                title="Hentikan fase aktif"
              >
                <Square className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 Phase Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* FASE 1: PRE-HEATING */}
        <div
          className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-all ${
            phase === 'preheating'
              ? 'border-amber-500 bg-amber-500/10'
              : 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-500 flex items-center gap-1">
                <Flame className="h-3.5 w-3.5" /> Fase 1 · Pre-heating
              </span>
              <select
                value={preheatDurationSec}
                onChange={(e) => setPreheatDurationSec(Number(e.target.value))}
                disabled={phase === 'preheating'}
                className="rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2 py-0.5 text-[11px] font-mono"
              >
                <option value={300}>5 mnt</option>
                <option value={420}>7 mnt</option>
                <option value={600}>10 mnt</option>
              </select>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
              Stabilisasi heater 5 sensor MQ sebelum pengujian (5–10 menit).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => ensureStreamOrWarn(() => startPreheating())}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Mulai</span>
            </button>
            <button
              onClick={skipPreheating}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
              title="Lewati Pre-heating saat testing"
            >
              <FastForward className="h-3.5 w-3.5" />
              <span>Skip</span>
            </button>
          </div>
        </div>

        {/* FASE 2: BASELINE (30 dtk · 15 baris) */}
        <div
          className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-all ${
            phase === 'baseline'
              ? 'border-sky-500 bg-sky-500/10'
              : activeLogEntry.baseline
              ? 'border-emerald-500/40 bg-emerald-500/[0.04]'
              : 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-500 flex items-center gap-1">
                <Gauge className="h-3.5 w-3.5" /> Fase 2 · Baseline
              </span>
              <span className="text-[11px] font-mono font-bold text-zinc-600 dark:text-zinc-300">
                {activeLogEntry.baselineCount}/15
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
              30 detik (15 baris @ 2 dtk). Mengunci rata-rata <strong>Baseline Awal</strong>.
            </p>
            {activeLogEntry.baseline && (
              <div className="mt-2 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono text-emerald-700 dark:text-emerald-300 truncate">
                Terkunci: {activeLogEntry.baseline.mq2}/{activeLogEntry.baseline.mq3}/
                {activeLogEntry.baseline.mq4}/{activeLogEntry.baseline.mq8}/
                {activeLogEntry.baseline.mq135}
              </div>
            )}
          </div>
          <button
            onClick={() => ensureStreamOrWarn(startBaselinePhase)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{activeLogEntry.baseline ? 'Ulangi Baseline (30 dtk)' : 'Mulai Baseline (30 dtk)'}</span>
          </button>
        </div>

        {/* FASE 3: SAMPLING (180 dtk · 90 baris) */}
        <div
          className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-all ${
            phase === 'sampling'
              ? 'border-brand-500 bg-brand-500/10'
              : activeLogEntry.completed
              ? 'border-emerald-500/40 bg-emerald-500/[0.04]'
              : 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-500">
                Fase 3 · Sampling
              </span>
              <span className="text-[11px] font-mono font-bold text-zinc-700 dark:text-zinc-200">
                {activeLogEntry.sampleCount}/90
              </span>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
              180 detik (3 mnt). Otomatis berhenti di <strong>90 baris</strong> & catat jam mulai/selesai.
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-brand-500 transition-all duration-300"
                style={{ width: `${Math.min(100, (activeLogEntry.sampleCount / 90) * 100)}%` }}
              />
            </div>
          </div>
          <button
            onClick={() => ensureStreamOrWarn(startSamplingPhase)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-glow transition-colors"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {activeLogEntry.completed ? 'Ulangi Sampling (90 baris)' : 'Mulai Sampling (3 mnt)'}
            </span>
          </button>
        </div>

        {/* FASE 4: PURGING / PEMBERSIHAN (120-180 dtk + Live ±10% Baseline Stability) */}
        <div
          className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 transition-all ${
            phase === 'purging'
              ? baselineStability.ready
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-amber-500 bg-amber-500/10'
              : 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50'
          }`}
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-500 flex items-center gap-1">
                <Wind className="h-3.5 w-3.5" /> Fase 4 · Purging
              </span>
              <select
                value={purgingTargetSec}
                onChange={(e) => setPurgingTargetSec(Number(e.target.value))}
                disabled={phase === 'purging'}
                className="rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-2 py-0.5 text-[11px] font-mono"
              >
                <option value={120}>120 dtk</option>
                <option value={150}>150 dtk</option>
                <option value={180}>180 dtk</option>
              </select>
            </div>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
              Pembersihan chamber ({purgingElapsedSec} dtk). Cek stabilitas ±10% terhadap Baseline Awal.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => ensureStreamOrWarn(() => startPurgingPhase())}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Purging</span>
            </button>
            {phase === 'purging' && (
              <button
                onClick={() => extendPurging(30)}
                className="inline-flex items-center gap-0.5 px-2.5 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-700 dark:text-amber-300 text-xs font-bold"
                title="Perpanjang waktu purging +30 detik"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>30d</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Indikator Stabilitas Baseline (±10% Tolerance Bar) */}
      {activeLogEntry.baseline && (
        <div
          className={`rounded-2xl border p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
            baselineStability.ready
              ? 'bg-emerald-500/10 border-emerald-500/35'
              : 'bg-amber-500/10 border-amber-500/35'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            {baselineStability.ready ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500 text-white text-xs font-bold">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Siap Lanjut Sesi Berikutnya</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500 text-zinc-950 text-xs font-bold">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Perpanjang Purging ({baselineStability.stableCount}/5 sensor stabil ±10%)</span>
              </span>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {baselineStability.items.map((item) => (
                <span
                  key={item.key}
                  className={`px-2 py-0.5 rounded-lg text-[11px] font-mono font-semibold border ${
                    item.withinTolerance
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 border-amber-500/30 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {SENSOR_META[item.key].label}: ±{item.deviationPct}%
                </span>
              ))}
            </div>
          </div>

          <button
            onClick={goToNextSession}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all ${
              baselineStability.ready
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                : 'bg-zinc-900 dark:bg-zinc-800 text-white hover:opacity-90'
            }`}
          >
            <span>Lanjut Sesi Berikutnya</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </section>
  );
};
