import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GitCompareArrows, Layers } from 'lucide-react';
import { gridStroke, tick, tooltipStyle } from '../../utils/chartTheme';
import {
  SOIL_GROUP_CODES,
  SoilGroupCode,
  SoilGroupConfig,
} from '../../types/sensor';
import { computeLocationComparisons } from '../../utils/soilClassifier';

interface LocationComparisonSectionProps {
  rows: Record<string, string | number>[];
  soilGroups: Record<SoilGroupCode, SoilGroupConfig>;
}

export const LocationComparisonSection: React.FC<LocationComparisonSectionProps> = ({
  rows,
  soilGroups,
}) => {
  const { perLocation, crossLocationSampling, crossLocationDelta } = useMemo(
    () => computeLocationComparisons(rows, soilGroups),
    [rows, soilGroups]
  );

  // Default to the first location that has sampling rows
  const defaultLoc =
    perLocation.find((loc) => loc.samplingCount > 0)?.code ?? 'G0';
  const [selectedLoc, setSelectedLoc] = useState<SoilGroupCode>(defaultLoc);
  const [crossMetric, setCrossMetric] = useState<'sampling' | 'delta'>('sampling');
  const [crossChartType, setCrossChartType] = useState<'bar' | 'radar'>('bar');

  const activeLocData =
    perLocation.find((l) => l.code === selectedLoc) || perLocation[0];

  const tickFill = tick.fill;

  const crossData =
    crossMetric === 'sampling' ? crossLocationSampling : crossLocationDelta;

  return (
    <section className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* CHART 1: Baseline vs Sampling per Lokasi (G0..G3) */}
        <div className="rounded-2xl bg-panel border border-line p-5 flex flex-col space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <GitCompareArrows className="h-4 w-4 text-leaf" />
                <span>Perbandingan Baseline vs Sampling per Lokasi</span>
              </h3>
              <p className="text-xs text-muted">
                Rata-rata Baseline Awal dibanding fase Sampling pada lokasi terpilih
              </p>
            </div>
          </div>

          {/* Location Selector Pills (G0..G3) */}
          <div className="flex flex-wrap gap-1.5">
            {perLocation.map((loc) => {
              const isSelected = loc.code === activeLocData.code;
              return (
                <button
                  key={loc.code}
                  onClick={() => setSelectedLoc(loc.code)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
                    isSelected
                      ? 'bg-ink text-panel border-transparent'
                      : 'bg-inset border-line text-ink'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: loc.color }}
                  />
                  <span>
                    {loc.code} · {loc.name}
                  </span>
                  <span className="font-mono text-[10px] opacity-75">
                    ({loc.samplingCount})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Grouped Bar Chart: Baseline vs Sampling */}
          <div className="h-[250px] w-full">
            {activeLocData.samplingCount === 0 ? (
              <div className="h-full rounded-2xl border border-dashed border-line flex items-center justify-center text-xs text-muted">
                Belum ada data untuk lokasi {activeLocData.code} ({activeLocData.name}).
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={activeLocData.points}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="sensor"
                    tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {activeLocData.hasBaseline && (
                    <Bar
                      dataKey="baseline"
                      name="Baseline Awal"
                      fill="rgb(var(--muted))"
                      radius={[6, 6, 0, 0]}
                    />
                  )}
                  <Bar
                    dataKey="sampling"
                    name={`Sampling (${activeLocData.code})`}
                    fill={activeLocData.color}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* 5 Delta Summary Pills */}
          {activeLocData.samplingCount > 0 && activeLocData.hasBaseline && (
            <div className="grid grid-cols-5 gap-1.5 pt-1">
              {activeLocData.points.map((pt) => (
                <div
                  key={pt.sensorKey}
                  className="rounded-xl bg-inset border border-line px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-mono text-muted">{pt.sensor}</div>
                  <div
                    className={`text-xs font-mono font-bold ${
                      pt.delta >= 0
                        ? 'text-leaf'
                        : 'text-danger'
                    }`}
                  >
                    {pt.delta >= 0 ? `+${pt.delta}` : pt.delta}
                  </div>
                  <div className="text-[10px] font-mono text-muted">
                    {pt.pctDelta >= 0 ? `+${pt.pctDelta}%` : `${pt.pctDelta}%`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* CHART 2: Perbandingan Antar Lokasi (G0 vs G1 vs G2 vs G3) */}
        <div className="rounded-2xl bg-panel border border-line p-5 flex flex-col space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                <Layers className="h-4 w-4 text-leaf" />
                <span>Perbandingan Antar Lokasi (G0 – G3)</span>
              </h3>
              <p className="text-xs text-muted">
                Bandingkan profil 5 sensor antar tempat untuk menentukan klasifikasi sendiri
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-xl bg-inset border border-line p-0.5 text-[11px] font-semibold">
                <button
                  onClick={() => setCrossMetric('sampling')}
                  className={`px-2 py-1 rounded-lg ${
                    crossMetric === 'sampling'
                      ? 'bg-panel text-ink'
                      : 'text-muted'
                  }`}
                >
                  Nilai Sampling
                </button>
                <button
                  onClick={() => setCrossMetric('delta')}
                  className={`px-2 py-1 rounded-lg ${
                    crossMetric === 'delta'
                      ? 'bg-panel text-ink'
                      : 'text-muted'
                  }`}
                >
                  Δ vs Baseline
                </button>
              </div>

              <div className="inline-flex rounded-xl bg-inset border border-line p-0.5 text-[11px] font-semibold">
                <button
                  onClick={() => setCrossChartType('bar')}
                  className={`px-2 py-1 rounded-lg ${
                    crossChartType === 'bar'
                      ? 'bg-panel text-ink'
                      : 'text-muted'
                  }`}
                >
                  Bar
                </button>
                <button
                  onClick={() => setCrossChartType('radar')}
                  className={`px-2 py-1 rounded-lg ${
                    crossChartType === 'radar'
                      ? 'bg-panel text-ink'
                      : 'text-muted'
                  }`}
                >
                  Radar
                </button>
              </div>
            </div>
          </div>

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {crossChartType === 'bar' ? (
                <BarChart
                  data={crossData}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="sensor"
                    tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {SOIL_GROUP_CODES.map((code) => (
                    <Bar
                      key={code}
                      dataKey={code}
                      name={`${code} · ${soilGroups[code].name}`}
                      fill={soilGroups[code].color}
                      radius={[5, 5, 0, 0]}
                    />
                  ))}
                </BarChart>
              ) : (
                <RadarChart data={crossData} cx="50%" cy="50%" outerRadius="74%">
                  <PolarGrid stroke={gridStroke} />
                  <PolarAngleAxis
                    dataKey="sensor"
                    tick={{ fill: tickFill, fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  />
                  <PolarRadiusAxis tick={{ fill: tickFill, fontSize: 10 }} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {SOIL_GROUP_CODES.map((code) => (
                    <Radar
                      key={code}
                      name={`${code} · ${soilGroups[code].name}`}
                      dataKey={code}
                      stroke={soilGroups[code].color}
                      fill={soilGroups[code].color}
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                  ))}
                </RadarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
};
