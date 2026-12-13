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
import { Download, Filter, Flame, MapPin, Search } from 'lucide-react';
import { gridStroke, tick, tooltipStyle } from '../../utils/chartTheme';
import {
  SENSOR_KEYS,
  SENSOR_META,
  SensorKey,
  SOIL_CONDITION_CODES,
  SOIL_CONDITIONS,
  SoilClassificationResult,
  SoilConditionCode,
  SoilGroupCode,
  SoilGroupConfig,
} from '../../types/sensor';
import { downloadGenericCsv } from '../../utils/csvHelper';

interface ClassificationResultsViewProps {
  result: SoilClassificationResult;
  soilGroups: Record<SoilGroupCode, SoilGroupConfig>;
  sourceFileName: string;
  children?: React.ReactNode;
}

export const ClassificationResultsView: React.FC<ClassificationResultsViewProps> = ({
  result,
  soilGroups,
  sourceFileName,
  children,
}) => {
  const [distChartType, setDistChartType] = useState<'donut' | 'bar'>('bar');
  const [profileChartType, setProfileChartType] = useState<'radar' | 'grouped_bar'>('radar');
  const [tsSensor, setTsSensor] = useState<SensorKey>('mq135');

  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [sessionFilter, setSessionFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 20;

  const tickFill = tick.fill;

  const timeSeriesByCondition = useMemo(() => {
    const groups: Record<SoilConditionCode, { x: number; y: number; session: string }[]> = {
      KERING: [],
      SUBUR: [],
      TERCEMAR: [],
      RUSAK: [],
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
    // kolom source dipindah ke paling akhir
    const rows = result.rows.map(({ __index, ...rest }) => {
      const { source, ...others } = rest as Record<string, string | number>;
      return source === undefined ? others : { ...others, source };
    });
    const base = sourceFileName.replace(/\.csv$/i, '');
    downloadGenericCsv(`${base}_classified_${result.mode}.csv`, rows);
  };

  return (
    <div className="space-y-5">
      {/* 0. Ringkasan Hasil & Sensor Tertinggi per Tempat (G0..G3) */}
      {result.locationDiagnoses.length > 0 && (
        <section className="rounded-2xl bg-panel border border-line p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-ink flex items-center gap-2">
              <MapPin className="h-4 w-4 text-leaf" />
              <span>Hasil per lokasi</span>
            </h3>
            <p className="text-xs text-muted">
              Persentase = bagian baris yang masuk kelas itu, bukan tingkat akurasi.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {result.locationDiagnoses.map((diag) => {
              const liveLocName = soilGroups[diag.locationCode]?.name || diag.locationName;
              return (
                <div
                  key={diag.locationCode}
                  className="rounded-2xl bg-inset border border-line p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink min-w-0">
                        <span
                          className="px-2 py-0.5 rounded-md font-mono text-[10px] text-panel"
                          style={{ backgroundColor: diag.locationColor }}
                        >
                          {diag.locationCode}
                        </span>
                        <span>{liveLocName}</span>
                      </span>
                      <span className="text-[10px] font-mono text-muted shrink-0">
                        {diag.rowCount} baris
                      </span>
                    </div>

                    {/* Predicted Condition Pill */}
                    <div
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${diag.dominantConditionColor} 22%, transparent)`,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: diag.dominantConditionColor }}
                      />
                      <span>
                        {diag.dominantConditionName}: {diag.dominantPct}% baris
                      </span>
                    </div>

                    {/* Highest Sensor Highlight */}
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-warn">
                      <Flame className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Gap tertinggi: <strong>{diag.highestSensorLabel}</strong> (Δ{' '}
                        {diag.sensorDeltas[diag.highestSensorKey] >= 0 ? '+' : ''}
                        {diag.sensorDeltas[diag.highestSensorKey]} · avg {diag.highestSensorAvg})
                      </span>
                    </div>
                  </div>

                  {/* All 5 Sensors Mini Strip (Avg + Delta vs Baseline) */}
                  <div className="grid grid-cols-5 gap-1 pt-2 border-t border-line text-center font-mono">
                    {SENSOR_KEYS.map((key) => {
                      const isPeak = key === diag.highestSensorKey;
                      const delta = Math.round(diag.sensorDeltas[key]);
                      return (
                        <div
                          key={key}
                          className={`rounded-lg py-1 px-0.5 ${
                            isPeak
                              ? 'bg-warn/15 text-ink font-bold'
                              : 'text-ink'
                          }`}
                        >
                          <div className="text-[9px] opacity-80">
                            {SENSOR_META[key].label}
                            {key === 'mq2' ? '*' : ''}
                          </div>
                          <div className="text-[11px]">{Math.round(diag.sensorAverages[key])}</div>
                          <div className="text-[9px] text-muted">
                            {delta >= 0 ? `+${delta}` : delta}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-[11px] text-muted leading-relaxed">
                    {diag.reasonSummary}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 1. Summary KPI Cards (Total + 4 Kondisi Tanah) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-panel border border-line p-5 flex flex-col justify-between">
          <div className="text-xs font-semibold text-muted">
            Total Baris Diproses
          </div>
          <div className="mt-3 flex items-end justify-between">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-leaf/15 text-ink">
              {result.mode === 'knn' ? 'KNN' : 'Rule-Based'}
            </span>
            <div className="font-mono font-semibold text-3xl text-ink leading-none">
              {result.totalProcessed}
            </div>
          </div>
        </div>

        {result.summary.map((item) => (
          <div
            key={item.code}
            className="rounded-2xl bg-panel border border-line p-5 flex flex-col justify-between"
          >
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink">
              <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
              {item.className}
            </span>
            <div className="mt-3 flex items-end justify-between gap-2">
              <span
                className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold"
                style={{ backgroundColor: `color-mix(in srgb, ${item.color} 22%, transparent)` }}
              >
                {item.percentage}% baris
              </span>
              <div className="font-mono font-semibold text-3xl text-ink leading-none">
                {item.count}
              </div>
            </div>
          </div>
        ))}
      </section>

      <details className="card">
        <summary className="cursor-pointer text-sm font-extrabold">
          Detail
          <span className="ml-2 font-normal text-muted">grafik perbandingan dan sebaran</span>
        </summary>
        <div className="mt-4 space-y-5">
      {children}
      {/* 2. Distribution Chart + Sensor Profile Chart (per Kondisi Tanah) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-panel border border-line p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Distribusi Hasil Kondisi Tanah
              </h3>
              <p className="text-xs text-muted">
                Proporsi hasil prediksi seluruh sampel
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-inset border border-line p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setDistChartType('bar')}
                className={`px-2.5 py-1 rounded-lg ${
                  distChartType === 'bar'
                    ? 'bg-panel text-ink'
                    : 'text-muted'
                }`}
              >
                Bar
              </button>
              <button
                onClick={() => setDistChartType('donut')}
                className={`px-2.5 py-1 rounded-lg ${
                  distChartType === 'donut'
                    ? 'bg-panel text-ink'
                    : 'text-muted'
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
                    contentStyle={tooltipStyle}
                  />
                </PieChart>
              ) : (
                <BarChart data={result.summary} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="className"
                    tick={{ fontSize: 11, fill: tickFill }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis tick={{ fontSize: 11, fill: tickFill }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={tooltipStyle}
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

        {/* Sensor Profile Chart per Kondisi Tanah */}
        <div className="rounded-2xl bg-panel border border-line p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Profil Rata-Rata 5 Sensor per Kondisi Tanah
              </h3>
              <p className="text-xs text-muted">
                Pola gas (MQ-2, 3, 4, 8, 135) pada tiap hasil klasifikasi
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-inset border border-line p-0.5 text-[11px] font-semibold">
              <button
                onClick={() => setProfileChartType('radar')}
                className={`px-2.5 py-1 rounded-lg ${
                  profileChartType === 'radar'
                    ? 'bg-panel text-ink'
                    : 'text-muted'
                }`}
              >
                Radar
              </button>
              <button
                onClick={() => setProfileChartType('grouped_bar')}
                className={`px-2.5 py-1 rounded-lg ${
                  profileChartType === 'grouped_bar'
                    ? 'bg-panel text-ink'
                    : 'text-muted'
                }`}
              >
                Grouped Bar
              </button>
            </div>
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {profileChartType === 'radar' ? (
                <RadarChart data={result.conditionProfiles} cx="50%" cy="50%" outerRadius="74%">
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
                  {SOIL_CONDITION_CODES.map((code) => (
                    <Radar
                      key={code}
                      name={SOIL_CONDITIONS[code].name}
                      dataKey={code}
                      stroke={SOIL_CONDITIONS[code].color}
                      fill={SOIL_CONDITIONS[code].color}
                      fillOpacity={0.18}
                      strokeWidth={2}
                    />
                  ))}
                </RadarChart>
              ) : (
                <BarChart
                  data={result.conditionProfiles}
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
                    contentStyle={tooltipStyle}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {SOIL_CONDITION_CODES.map((code) => (
                    <Bar
                      key={code}
                      dataKey={code}
                      name={SOIL_CONDITIONS[code].name}
                      fill={SOIL_CONDITIONS[code].color}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* 3. Time-Series Annotated Chart */}
      <section className="rounded-2xl bg-panel border border-line p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Time-Series Annotated Chart (Warna sesuai Kondisi Tanah)
            </h3>
            <p className="text-xs text-muted">
              Visualisasi pembacaan sensor sepanjang urutan waktu akuisisi
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {SENSOR_KEYS.map((key) => (
              <button
                key={key}
                onClick={() => setTsSensor(key)}
                className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold border transition-colors ${
                  tsSensor === key
                    ? 'bg-leaf text-onleaf border-leaf'
                    : 'bg-inset border-line text-ink'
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
                contentStyle={tooltipStyle}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {SOIL_CONDITION_CODES.map((code) => (
                <Scatter
                  key={code}
                  name={SOIL_CONDITIONS[code].name}
                  data={timeSeriesByCondition[code]}
                  fill={SOIL_CONDITIONS[code].color}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </section>

        </div>
      </details>

      {/* 4. Classified Data Table + Export */}
      <section className="rounded-2xl bg-panel border border-line p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Tabel Hasil Klasifikasi Kondisi Tanah
            </h3>
            <p className="text-xs text-muted">
              {filteredRows.length} baris ditampilkan · Filter berdasarkan kondisi tanah atau kode
              sesi (G0_U1–G3_U5)
            </p>
          </div>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-leaf hover:bg-leaf/90 text-onleaf text-xs font-bold"
          >
            <Download className="h-4 w-4" />
            <span>Unduh hasil (CSV)</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="h-3.5 w-3.5 text-muted mr-1" />
            <button
              onClick={() => {
                setClassFilter('ALL');
                setPage(1);
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                classFilter === 'ALL'
                  ? 'bg-ink text-panel border-transparent'
                  : 'bg-inset border-line text-ink'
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
                    ? 'bg-ink text-panel border-transparent'
                    : 'bg-inset border-line text-ink'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} />
                <span>
                  {s.className} ({s.count})
                </span>
              </button>
            ))}

            <select
              value={sessionFilter}
              onChange={(e) => {
                setSessionFilter(e.target.value);
                setPage(1);
              }}
              className="ml-1 rounded-full bg-inset border border-line px-3 py-1 text-xs font-mono font-semibold text-ink"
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
            <Search className="h-3.5 w-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari sesi / kelas..."
              className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-inset border border-line text-xs focus:outline-none focus:border-leaf"
            />
          </div>
        </div>

        {/* Table */}
        <div className="rounded-2xl border border-line overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-inset text-muted font-mono">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">timestamp</th>
                  <th className="px-3 py-2.5">session_code</th>
                  <th className="px-3 py-2.5">mq2 (Δ)</th>
                  <th className="px-3 py-2.5">mq3 (Δ)</th>
                  <th className="px-3 py-2.5">mq4 (Δ)</th>
                  <th className="px-3 py-2.5">mq8 (Δ)</th>
                  <th className="px-3 py-2.5">mq135 (Δ)</th>
                  <th className="px-3 py-2.5">Predicted_Class</th>
                  <th className="px-3 py-2.5">MQ2_Validator</th>
                  <th className="px-3 py-2.5">Confidence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line font-mono">
                {pagedRows.map((row) => {
                  const color = SOIL_CONDITIONS[row.Predicted_Code].color;
                  const fmtDelta = (d: number | undefined) => {
                    if (d === undefined || Number.isNaN(d)) return '--';
                    return d >= 0 ? `+${Math.round(d)}` : `${Math.round(d)}`;
                  };
                  return (
                    <tr key={row.__index} className="hover:bg-inset">
                      <td className="px-3 py-2 text-muted">{row.__index}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-ink">
                        {row.timestamp}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-bold text-ink">
                        {row.session_code}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.mq2} <span className="text-[10px] text-muted">({fmtDelta(row.delta_mq2)})</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.mq3} <span className="text-[10px] text-muted">({fmtDelta(row.delta_mq3)})</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.mq4} <span className="text-[10px] text-muted">({fmtDelta(row.delta_mq4)})</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.mq8} <span className="text-[10px] text-muted">({fmtDelta(row.delta_mq8)})</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {row.mq135} <span className="text-[10px] text-muted">({fmtDelta(row.delta_mq135)})</span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-sans font-bold text-[11px]"
                          style={{ backgroundColor: `color-mix(in srgb, ${color} 22%, transparent)` }}
                        >
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
                          {row.Predicted_Class}
                        </span>
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-sans text-[11px] text-muted">
                        {row.MQ2_Validator}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-bold text-ink">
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
          <div className="flex items-center justify-between text-xs text-muted">
            <span>
              Halaman {safePage} dari {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-3 py-1.5 rounded-xl bg-inset border border-line disabled:opacity-40 font-semibold"
              >
                Sebelumnya
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-3 py-1.5 rounded-xl bg-inset border border-line disabled:opacity-40 font-semibold"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
