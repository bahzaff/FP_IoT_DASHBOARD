import React from 'react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { SENSOR_KEYS, SENSOR_META } from '../../types/sensor';

export const MetricCardsRow: React.FC = () => {
  const { currentValues, sensorStats } = useSensorSession();

  return (
    <section aria-label="Pembacaan sensor" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {SENSOR_KEYS.map((key) => {
        const meta = SENSOR_META[key];
        const stat = sensorStats[key];
        const pct = stat.pctFromBaseline;
        return (
          <div key={key} className="card !p-3 !border-t-4" style={{ borderTopColor: meta.color }}>
            <div className="text-sm font-extrabold">{meta.label}</div>
            <div className="truncate text-[11px] text-muted" title={meta.gasHint}>
              {meta.gasHint}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {currentValues ? Math.round(currentValues[key]) : '–'}
            </div>
            <div className="font-mono text-[11px] text-muted">
              {currentValues && pct !== null ? `${pct > 0 ? '+' : ''}${pct}% dari baseline` : 'belum ada pembanding'}
            </div>
            {stat.count > 0 && (
              <div className="font-mono text-[11px] text-muted" title="minimum / rata-rata / maksimum">
                {stat.min} / {stat.avg} / {stat.max}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
};
