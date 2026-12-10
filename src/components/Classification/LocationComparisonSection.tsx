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
import {
  SOIL_GROUP_CODES,
  SoilGroupCode,
  SoilGroupConfig,
} from '../../types/sensor';
import { computeLocationComparisons } from '../../utils/soilClassifier';
import { useSensorSession } from '../../context/SensorSessionContext';

interface LocationComparisonSectionProps {
  rows: Record<string, string | number>[];
  soilGroups: Record<SoilGroupCode, SoilGroupConfig>;
}

export const LocationComparisonSection: React.FC<LocationComparisonSectionProps> = ({
  rows,
  soilGroups,
}) => {
  const { theme } = useSensorSession();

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

  const gridStroke = theme === 'dark' ? '#27272e' : '#e4e4e7';
  const tickFill = theme === 'dark' ? '#a1a1aa' : '#71717a';

  const crossData =
    crossMetric === 'sampling' ? crossLocationSampling : crossLocationDelta;

  return (
    <section className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* CHART 1: Baseline vs Sampling per Lokasi (G0..G3) */}
        <div className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 flex flex-col space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                <GitCompareArrows className="h-4 w-4 text-brand-500" />
                <span>Perbandingan Baseline vs Sampling per Lokasi</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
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
                      ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-transparent shadow-sm'
                      : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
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
              <div className="h-full rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-xs text-zinc-400">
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
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#18181b' : '#ffffff',
                      borderColor: theme === 'dark' ? '#3f3f46' : '#e4e4e7',
                      borderRadius: '14px',
                      fontSize: '12px',
                      fontFamily: 'JetBrains Mono, monospace',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {activeLocData.hasBaseline && (
                    <Bar
                      dataKey="baseline"
                      name="Baseline Awal"
                      fill="#71717a"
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
                  className="rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 px-2 py-1.5 text-center"
                >
                  <div className="text-[10px] font-mono text-zinc-400">{pt.sensor}</div>
                  <div
                    className={`text-xs font-mono font-bold ${
                      pt.delta >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-500'
                    }`}
                  >
                    {pt.delta >= 0 ? `+${pt.delta}` : pt.delta}
                  </div>
                  <div className="text-[10px] font-mono text-zinc-500">
                    {pt.pctDelta >= 0 ? `+${pt.pctDelta}%` : `${pt.pctDelta}%`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* CHART 2: Perbandingan Antar Lokasi (G0 vs G1 vs G2 vs G3) */}
        <div className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 flex flex-col space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-brand-500" />
                <span>Perbandingan Antar Lokasi (G0 – G3)</span>
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Bandingkan profil 5 sensor antar tempat untuk menentukan klasifikasi sendiri
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 text-[11px] font-semibold">
                <button
                  onClick={() => setCrossMetric('sampling')}
                  className={`px-2 py-1 rounded-lg ${
                    crossMetric === 'sampling'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-500'
                  }`}
                >
                  Nilai Sampling
                </button>
                <button
                  onClick={() => setCrossMetric('delta')}
                  className={`px-2 py-1 rounded-lg ${
                    crossMetric === 'delta'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-500'
                  }`}
                >
                  Δ vs Baseline
                </button>
              </div>

              <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 text-[11px] font-semibold">
                <button
                  onClick={() => setCrossChartType('bar')}
                  className={`px-2 py-1 rounded-lg ${
                    crossChartType === 'bar'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-500'
                  }`}
                >
                  Bar
                </button>
                <button
                  onClick={() => setCrossChartType('radar')}
                  className={`px-2 py-1 rounded-lg ${
                    crossChartType === 'radar'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-500'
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
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#18181b' : '#ffffff',
                      borderColor: theme === 'dark' ? '#3f3f46' : '#e4e4e7',
                      borderRadius: '14px',
                      fontSize: '12px',
                      fontFamily: 'JetBrains Mono, monospace',
                    }}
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
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#18181b' : '#ffffff',
                      borderColor: theme === 'dark' ? '#3f3f46' : '#e4e4e7',
                      borderRadius: '14px',
                      fontSize: '12px',
                    }}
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
