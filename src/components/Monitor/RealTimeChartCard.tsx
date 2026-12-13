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
import { gridStroke, tick, tooltipStyle } from '../../utils/chartTheme';
import { useSensorSession } from '../../context/SensorSessionContext';
import { SENSOR_KEYS, SENSOR_META, SensorKey, SensorReadingRow } from '../../types/sensor';

export const RealTimeChartCard: React.FC = () => {
  const { liveWindow, activeLogEntry, startSimulator, connectionMode } = useSensorSession();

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

  const tickFill = tick.fill;

  return (
    <section className="rounded-2xl bg-panel border border-line p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-extrabold">Grafik 5 sensor</h3>
            {isPaused && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-warn/15 text-warn border border-warn/30">
                Dijeda
              </span>
            )}
          </div>
          <p className="text-xs text-muted">
            90 titik terakhir. Garis putus-putus = baseline sesi{' '}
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
                ? 'bg-leaf/12 border-leaf/30 text-leaf'
                : 'bg-inset border-line text-muted'
            }`}
            title="Tampilkan/sembunyikan garis referensi putus-putus Baseline Awal"
          >
            <Minus className="h-3.5 w-3.5" />
            <span>Garis baseline</span>
          </button>

          {/* Pause / Resume Visual Chart */}
          <button
            onClick={handleTogglePause}
            disabled={liveWindow.length === 0}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-40 ${
              isPaused
                ? 'bg-leaf text-onleaf border-leaf'
                : 'bg-inset border-line text-ink hover:border-leaf/40'
            }`}
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>Lanjutkan grafik</span>
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>Jeda grafik</span>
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
                  ? 'bg-inset border-line text-muted line-through'
                  : 'bg-inset border-line text-ink'
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: hidden ? 'rgb(var(--muted))' : meta.color }}
              />
              <span>{meta.label}</span>
              {hidden ? <EyeOff className="h-3 w-3 opacity-60" /> : <Eye className="h-3 w-3 opacity-60" />}
            </button>
          );
        })}
      </div>

      {/* Chart Area */}
      <div className={`w-full ${data.length ? 'h-[260px] sm:h-[320px]' : 'min-h-[11rem]'}`}>
        {data.length === 0 ? (
          <div className="h-full rounded-2xl border border-dashed border-line bg-inset flex flex-col items-center justify-center text-center p-6">
            <div className="h-12 w-12 rounded-2xl bg-leaf/12 text-leaf flex items-center justify-center mb-3">
              <Radio className="h-6 w-6" />
            </div>
            <h4 className="text-sm font-bold text-ink">
              Menunggu data dari ESP32
            </h4>
            <p className="text-xs text-muted max-w-md mt-1">
              Grafik muncul begitu data masuk. Hubungkan alat di langkah 1, atau coba Simulator.
            </p>
            {connectionMode === 'disconnected' && (
              <button onClick={() => void startSimulator()} className="btn-secondary mt-3">
                <Radio className="h-4 w-4" />
                Coba Simulator (data palsu)
              </button>
            )}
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
                contentStyle={tooltipStyle}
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
