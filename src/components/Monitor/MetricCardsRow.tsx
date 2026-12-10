import React from 'react';
import { CheckCircle2, Database, Gauge, TrendingDown, TrendingUp } from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { SENSOR_KEYS, SENSOR_META } from '../../types/sensor';

export const MetricCardsRow: React.FC = () => {
  const {
    currentValues,
    sensorStats,
    activeSessionCode,
    activeLogEntry,
    completedSessionsCount,
    totalSamplingRows,
  } = useSensorSession();

  const sessionPct = Math.min(100, Math.round((activeLogEntry.sampleCount / 90) * 100));
  const totalPct = Math.min(100, Math.round((totalSamplingRows / 1800) * 100));

  return (
    <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
      {/* 5 Live MQ Sensor KPI Cards */}
      {SENSOR_KEYS.map((key) => {
        const meta = SENSOR_META[key];
        const stat = sensorStats[key];
        const val = currentValues ? currentValues[key] : null;
        const delta = stat.deltaFromBaseline;
        const pct = stat.pctFromBaseline;

        return (
          <div
            key={key}
            className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 hover:border-brand-500/40 shadow-bento dark:shadow-bento-dark p-4 flex flex-col justify-between transition-all"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: meta.color }}
                  />
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                    {meta.label}
                  </h3>
                </div>
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  {meta.gasHint}
                </p>
              </div>
              <div
                className="h-7 w-7 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${meta.color}18`, color: meta.color }}
              >
                <Gauge className="h-3.5 w-3.5" />
              </div>
            </div>

            {/* Real-time Reading + Delta vs Baseline Awal */}
            <div className="mt-3 flex items-end justify-between gap-1">
              <div className="min-w-0">
                {delta !== null ? (
                  <div
                    className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-md ${
                      Math.abs(pct ?? 0) <= 10
                        ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300'
                        : delta > 0
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'bg-sky-500/12 text-sky-600 dark:text-sky-300'
                    }`}
                    title="Delta terhadap Baseline Awal sesi aktif"
                  >
                    {delta > 0 ? (
                      <TrendingUp className="h-2.5 w-2.5" />
                    ) : delta < 0 ? (
                      <TrendingDown className="h-2.5 w-2.5" />
                    ) : null}
                    <span>
                      {delta > 0 ? `+${delta}` : delta} ({pct !== null ? `${pct > 0 ? '+' : ''}${pct}%` : '0%'})
                    </span>
                  </div>
                ) : (
                  <span className="text-[10px] font-mono text-zinc-400">Δ vs Base: --</span>
                )}
              </div>

              <div className="dot-digits text-3xl leading-none text-zinc-900 dark:text-white">
                {val !== null ? Math.round(val) : '---'}
              </div>
            </div>

            {/* Min / Avg / Max */}
            <div className="mt-3 pt-2 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-3 text-[10px] font-mono">
              <div>
                <span className="text-zinc-400 block">MIN</span>
                <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                  {stat.count > 0 ? stat.min : '--'}
                </span>
              </div>
              <div className="text-center">
                <span className="text-zinc-400 block">AVG</span>
                <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                  {stat.count > 0 ? stat.avg : '--'}
                </span>
              </div>
              <div className="text-right">
                <span className="text-zinc-400 block">MAX</span>
                <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                  {stat.count > 0 ? stat.max : '--'}
                </span>
              </div>
            </div>
          </div>
        );
      })}

      {/* 6th Card: Progress Akuisisi (90 rows/session & 12 sessions total) */}
      <div className="rounded-3xl bg-gradient-to-br from-zinc-900 to-zinc-950 dark:from-[#1d1916] dark:to-[#131317] text-white border border-brand-500/30 shadow-bento dark:shadow-bento-dark p-4 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Progress Akuisisi</h3>
            <p className="text-[10px] text-zinc-400 font-mono">Sesi {activeSessionCode}</p>
          </div>
          <div className="h-7 w-7 rounded-xl bg-brand-500/20 text-brand-400 flex items-center justify-center">
            {activeLogEntry.completed ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            ) : (
              <Database className="h-3.5 w-3.5" />
            )}
          </div>
        </div>

        <div className="mt-2 space-y-2">
          <div>
            <div className="flex items-baseline justify-between text-[11px] font-mono">
              <span className="text-zinc-400">Sesi Ini</span>
              <span className="font-bold text-white">
                {activeLogEntry.sampleCount}
                <span className="text-zinc-400">/90</span>
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-brand-500 transition-all duration-300"
                style={{ width: `${sessionPct}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between text-[11px] font-mono">
              <span className="text-zinc-400">Total 20 Sesi</span>
              <span className="font-bold text-emerald-400">
                {completedSessionsCount}/20 ({totalPct}%)
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${totalPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-2 pt-2 border-t border-white/10 flex justify-between text-[10px] font-mono text-zinc-400">
          <span>{totalSamplingRows} baris</span>
          <span>Target 1.800</span>
        </div>
      </div>
    </section>
  );
};
