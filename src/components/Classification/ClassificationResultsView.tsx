import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Filter, Search } from 'lucide-react';
import {
  SENSOR_KEYS,
  SENSOR_META,
  SensorKey,
  SOIL_GROUP_CODES,
  SoilClassificationResult,
  SoilGroupCode,
  SoilGroupConfig,
} from '../../types/sensor';
import { useSensorSession } from '../../context/SensorSessionContext';
import { downloadGenericCsv } from '../../utils/csvHelper';

interface ClassificationResultsViewProps {
  result: SoilClassificationResult;
  soilGroups: Record<SoilGroupCode, SoilGroupConfig>;
  sourceFileName: string;
}

export const ClassificationResultsView: React.FC<ClassificationResultsViewProps> = ({
  result,
  soilGroups,
  sourceFileName,
}) => {
  const { theme } = useSensorSession();

  const [distChartType, setDistChartType] = useState<'donut' | 'bar'>('bar');
  const [profileChartType, setProfileChartType] = useState<'radar' | 'grouped_bar'>('radar');
  const [tsSensor, setTsSensor] = useState<SensorKey>('mq135');

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 20;

  const gridStroke = theme === 'dark' ? '#27272e' : '#e4e4e7';
  const tickFill = theme === 'dark' ? '#a1a1aa' : '#71717a';

  // Downsample time-series scatter gently if > 600 points for smooth rendering while keeping all classes visible
  const timeSeriesByClass = useMemo(() => {
    const groups: Record<SoilGroupCode, { x: number; y: number; session: string }[]> = {
      G0: [],
      G1: [],
      G2: [],
      G3: [],
    };
    const step = result.rows.length > 600 ? Math.ceil(result.rows.length / 600) : 1;
    for (let i = 0; i < result.rows.length; i += step) {
      const r = result.rows[i];
      groups[r.Predicted_Code].push({
        x: r.__index,
        y: r[tsSensor],
        session: r.session_code,
      });
    }
    return groups;
  }, [result.rows, tsSensor]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return result.rows.filter((r) => {
      if (classFilter !== 'ALL' && r.Predicted_Code !== classFilter) return false;
      if (sessionFilter !== 'ALL' && r.session_code !== sessionFilter) return false;
      if (!q) return true;
      return (
        r.session_code.toLowerCase().includes(q) ||
        r.Predicted_Class.toLowerCase().includes(q) ||
        r.timestamp.toLowerCase().includes(q)
      );
    });
  }, [result.rows, classFilter, sessionFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleExport = () => {
    const rows = result.rows.map(({ __index, ...rest }) => rest);
    const base = sourceFileName.replace(/\.csv$/i, '');
    downloadGenericCsv(`${base}_classified_${result.mode}.csv`, rows);
  };

  return (
    <div className="space-y-5">
      {/* 1. Summary KPI Cards (Total + G0–G3) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 flex flex-col justify-between">
          <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            Total Baris Diproses
          </div>
          <div className="mt-3 flex items-end justify-between">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-brand-500/15 text-brand-500 uppercase">
              {result.mode === 'knn' ? 'KNN' : 'Rule-Based'}
            </span>
            <div className="dot-digits text-4xl text-zinc-900 dark:text-white leading-none">
              {result.totalProcessed}
            </div>
          </div>
        </div>

        {result.summary.map((item) => (
          <div
            key={item.code}
            className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100 truncate">
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                <span className="truncate">{item.className}</span>
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0"
                style={{ backgroundColor: `${item.color}22`, color: item.color }}
              >
                {item.percentage}%
              </span>
            </div>
            <div className="mt-3 flex items-end justify-between">
              <span className="text-[11px] text-zinc-400">Baris</span>
              <div className="dot-digits text-4xl text-zinc-900 dark:text-white leading-none">
                {item.count}
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* 2. Distribution Chart + Sensor Profile Chart (Radar / Grouped Bar) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Distribution Chart */}
        <div className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Distribusi 4 Kelas Tanah (G0 – G3)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Proporsi hasil prediksi sesuai warna kelas
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setDistChartType('bar')}
                className={`px-2.5 py-1 rounded-lg ${
                  distChartType === 'bar'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-500'
                }`}
              >
                Bar
              </button>
              <button
                onClick={() => setDistChartType('donut')}
                className={`px-2.5 py-1 rounded-lg ${
                  distChartType === 'donut'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-500'
                }`}
              >
                Donut
              </button>
            </div>
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {distChartType === 'donut' ? (
                <PieChart>
                  <Pie
                    data={result.summary}
                    dataKey="count"
                    nameKey="className"
                    cx="50%"
                    cy="50%"
                    innerRadius={64}
                    outerRadius={100}
                    paddingAngle={4}
                  >
                    {result.summary.map((s) => (
                      <Cell key={s.code} fill={s.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#18181b' : '#ffffff',
                      borderColor: theme === 'dark' ? '#3f3f46' : '#e4e4e7',
                      borderRadius: '14px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              ) : (
                <BarChart data={result.summary} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="code"
                    tick={{ fontSize: 12, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis tick={{ fontSize: 11, fill: tickFill }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: theme === 'dark' ? '#18181b' : '#ffffff',
                      borderColor: theme === 'dark' ? '#3f3f46' : '#e4e4e7',
                      borderRadius: '14px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Jumlah Baris" radius={[10, 10, 0, 0]}>
                    {result.summary.map((s) => (
                      <Cell key={s.code} fill={s.color} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Sensor Profile Chart (Radar Chart / Grouped Bar Chart) */}
        <div className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Profil Rata-Rata 5 Sensor MQ per Kelas
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Pola sidik jari gas (MQ-2, 3, 4, 8, 135) pada G0 – G3
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setProfileChartType('radar')}
                className={`px-2.5 py-1 rounded-lg ${
                  profileChartType === 'radar'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-500'
                }`}
              >
                Radar
              </button>
              <button
                onClick={() => setProfileChartType('grouped_bar')}
                className={`px-2.5 py-1 rounded-lg ${
                  profileChartType === 'grouped_bar'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                    : 'text-zinc-500'
                }`}
              >
                Grouped Bar
              </button>
            </div>
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {profileChartType === 'radar' ? (
                <RadarChart data={result.sensorProfiles} cx="50%" cy="50%" outerRadius="74%">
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
                      name={`${code} ${soilGroups[code].name}`}
                      dataKey={code}
                      stroke={soilGroups[code].color}
                      fill={soilGroups[code].color}
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                  ))}
                </RadarChart>
              ) : (
                <BarChart
                  data={result.sensorProfiles}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="sensor"
                    tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis tick={{ fontSize: 11, fill: tickFill }} tickLine={false} axisLine={false} />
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
                    <Bar
                      key={code}
                      dataKey={code}
                      name={`${code} ${soilGroups[code].name}`}
                      fill={soilGroups[code].color}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* 3. Time-Series Annotated Chart (Colored by Predicted Soil Class) */}
      <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Time-Series Annotated Chart (Warna sesuai Kelas Prediksi)
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Visualisasi sebaran pembacaan sensor sepanjang urutan waktu akuisisi
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {SENSOR_KEYS.map((key) => (
              <button
                key={key}
                onClick={() => setTsSensor(key)}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold border transition-colors ${
                  tsSensor === key
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {SENSOR_META[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 14, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis
                type="number"
                dataKey="x"
                name="Urutan Sampel"
                tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                type="number"
                dataKey="y"
                name={SENSOR_META[tsSensor].label}
                tick={{ fontSize: 11, fill: tickFill, fontFamily: 'JetBrains Mono' }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                cursor={{ strokeDasharray: '3 3' }}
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
                <Scatter
                  key={code}
                  name={`${code} — ${soilGroups[code].name}`}
                  data={timeSeriesByClass[code]}
                  fill={soilGroups[code].color}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* 4. Classified Data Table + Filters (Class + Session Code) + Export */}
      <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Tabel Hasil Klasifikasi Kondisi Tanah
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {filteredRows.length} baris ditampilkan · Filter berdasarkan kelas (G0–G3) atau kode sesi
              (G0_U1–G3_U5)
            </p>
          </div>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-glow"
          >
            <Download className="h-4 w-4" />
            <span>Export Classified CSV</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-zinc-400 mr-1" />
            <button
              onClick={() => {
                setClassFilter('ALL');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                classFilter === 'ALL'
                  ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-transparent'
                  : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              Semua ({result.totalProcessed})
            </button>
            {result.summary.map((s) => (
              <button
                key={s.code}
                onClick={() => {
                  setClassFilter(s.code);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                  classFilter === s.code
                    ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-transparent'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                <span>
                  {s.code} ({s.count})
                </span>
              </button>
            ))}

            {/* Session Code Filter */}
            <select
              value={sessionFilter}
              onChange={(e) => {
                setSessionFilter(e.target.value);
                setPage(1);
              }}
              className="ml-1 rounded-full bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 py-1 text-xs font-mono font-semibold text-zinc-800 dark:text-zinc-200"
            >
              <option value="ALL">Semua Sesi</option>
              {result.availableSessions.map((sc) => (
                <option key={sc} value={sc}>
                  Sesi: {sc}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-60">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari sesi / kelas..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs focus:outline-none focus:border-brand-500"
            />
          </div>
        </div>

        {/* Table */}
        <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-zinc-50 dark:bg-zinc-900/80 text-zinc-500 dark:text-zinc-400 font-mono">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">timestamp</th>
                  <th className="px-3 py-2.5">session_code</th>
                  <th className="px-3 py-2.5">mq2</th>
                  <th className="px-3 py-2.5">mq3</th>
                  <th className="px-3 py-2.5">mq4</th>
                  <th className="px-3 py-2.5">mq8</th>
                  <th className="px-3 py-2.5">mq135</th>
                  <th className="px-3 py-2.5">Predicted_Class</th>
                  <th className="px-3 py-2.5">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 font-mono">
                {pagedRows.map((row) => {
                  const color = soilGroups[row.Predicted_Code].color;
                  return (
                    <tr key={row.__index} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                      <td className="px-3 py-2 text-zinc-400">{row.__index}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                        {row.timestamp}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-bold text-zinc-800 dark:text-zinc-100">
                        {row.session_code}
                      </td>
                      <td className="px-3 py-2">{row.mq2}</td>
                      <td className="px-3 py-2">{row.mq3}</td>
                      <td className="px-3 py-2">{row.mq4}</td>
                      <td className="px-3 py-2">{row.mq8}</td>
                      <td className="px-3 py-2">{row.mq135}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-sans font-bold text-[11px]"
                          style={{ backgroundColor: `${color}22`, color }}
                        >
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                          {row.Predicted_Class}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-bold text-zinc-700 dark:text-zinc-200">
                        {row.Confidence}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>
              Halaman {safePage} dari {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 font-semibold"
              >
                Prev
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 disabled:opacity-40 font-semibold"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
