import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eye, EyeOff, Minus, Pause, Play, Radio } from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { SENSOR_KEYS, SENSOR_META, SensorKey, SensorReadingRow } from '../../types/sensor';

export const RealTimeChartCard: React.FC = () => {
  const { liveWindow, activeLogEntry, startSimulator, theme } = useSensorSession();

  const [hiddenSensors, setHiddenSensors] = useState<Partial<Record<SensorKey, boolean>>>({});
  const [showBaselineRef, setShowBaselineRef] = useState<boolean>(true);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [pausedSnapshot, setPausedSnapshot] = useState<SensorReadingRow[]>([]);

  const handleTogglePause = () => {
    if (!isPaused) {
      setPausedSnapshot(liveWindow);
      setIsPaused(true);
    } else {
      setIsPaused(false);
    }
  };

  const toggleSensor = (key: SensorKey) => {
    setHiddenSensors((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const data = useMemo(() => (isPaused ? pausedSnapshot : liveWindow), [isPaused, pausedSnapshot, liveWindow]);

  const gridStroke = theme === 'dark' ? '#27272e' : '#e4e4e7';
  const tickFill = theme === 'dark' ? '#a1a1aa' : '#71717a';

  return (
    <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Real-Time Multi-Line Chart (5 Sensor MQ)
            </h3>
            {isPaused && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
                Chart Paused
              </span>
            )}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Sliding window 90 titik terakhir (interval 2 dtk) · Garis putus-putus = Baseline Awal sesi{' '}
            <code className="font-mono">{activeLogEntry.code}</code>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Toggle Dashed Baseline Reference Lines */}
          <button
            onClick={() => setShowBaselineRef((v) => !v)}
            disabled={!activeLogEntry.baseline}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-40 ${
              showBaselineRef && activeLogEntry.baseline
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-500'
            }`}
            title="Tampilkan/sembunyikan garis referensi putus-putus Baseline Awal"
          >
            <Minus className="h-3.5 w-3.5" />
            <span>Garis Baseline</span>
          </button>

          {/* Pause / Resume Visual Chart */}
          <button
            onClick={handleTogglePause}
            disabled={liveWindow.length === 0}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-40 ${
              isPaused
                ? 'bg-brand-600 text-white border-brand-600'
                : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-brand-500/40'
            }`}
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Pause Chart</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Show / Hide Sensor Checkboxes */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        {SENSOR_KEYS.map((key) => {
          const meta = SENSOR_META[key];
          const hidden = !!hiddenSensors[key];
          return (
            <button
              key={key}
              onClick={() => toggleSensor(key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all ${
                hidden
                  ? 'bg-zinc-100/60 dark:bg-zinc-900/40 border-zinc-200 dark:border-zinc-800 text-zinc-400 line-through'
                  : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: hidden ? '#71717a' : meta.color }}
              />
              <span>{meta.label}</span>
              {hidden ? <EyeOff className="h-3 w-3 opacity-60" /> : <Eye className="h-3 w-3 opacity-60" />}
            </button>
          );
        })}
      </div>

      {/* Chart Area */}
      <div className="h-[340px] w-full">
        {data.length === 0 ? (
          <div className="h-full rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/30 flex flex-col items-center justify-center text-center p-6">
            <div className="h-12 w-12 rounded-2xl bg-brand-500/12 text-brand-500 flex items-center justify-center mb-3">
              <Radio className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
              Menunggu Aliran Data ESP32 (Interval 2 Detik)
            </h4>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mt-1">
              Hubungkan ESP32 lewat <strong>Connect WiFi / Endpoint</strong>, <strong>USB Serial</strong>,
              atau aktifkan <strong>Simulator Mode</strong> untuk langsung mencoba seluruh alur 4 fase
              (Pre-heating → Baseline → Sampling → Purging).
            </p>
            <button
              onClick={() => void startSimulator()}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-glow"
            >
              <Radio className="h-3.5 w-3.5" />
              <span>Aktifkan Simulator Mode (2 dtk)</span>
            </button>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 10, right: 16, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
              <XAxis
                dataKey="timeLabel"
                stroke={tickFill}
                tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
                minTickGap={26}
              />
              <YAxis
                stroke={tickFill}
                tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
                domain={['auto', 'auto']}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: theme === 'dark' ? '#18181b' : '#ffffff',
                  borderColor: theme === 'dark' ? '#3f3f46' : '#e4e4e7',
                  borderRadius: '16px',
                  fontSize: '12px',
                  fontFamily: 'JetBrains Mono, monospace',
                }}
              />

              {/* Dashed Reference Lines for Locked Baseline Awal */}
              {showBaselineRef &&
                activeLogEntry.baseline &&
                SENSOR_KEYS.map((key) => {
                  if (hiddenSensors[key]) return null;
                  return (
                    <ReferenceLine
                      key={`base-${key}`}
                      y={activeLogEntry.baseline![key]}
                      stroke={SENSOR_META[key].color}
                      strokeDasharray="5 5"
                      strokeOpacity={0.55}
                    />
                  );
                })}

              {SENSOR_KEYS.map((key) => {
                if (hiddenSensors[key]) return null;
                const meta = SENSOR_META[key];
                return (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    name={meta.label}
                    stroke={meta.color}
                    strokeWidth={2.2}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                    isAnimationActive={false}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
};
