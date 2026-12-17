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
import { Download, Search } from 'lucide-react';
import { gridStroke, tick, tooltipStyle } from '../../utils/chartTheme';
import {
  ALL_SESSION_CODES,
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
        <section className="card space-y-4">
          <div>
            <h3 className="text-base font-bold text-ink">Hasil per lokasi</h3>
            <p className="text-xs text-muted">
              Persentase = bagian baris yang masuk kelas itu, bukan tingkat akurasi.
            </p>
          </div>

          <div
            className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${
              result.locationDiagnoses.length >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'
            }`}
          >
            {result.locationDiagnoses.map((diag) => {
              const liveLocName = soilGroups[diag.locationCode]?.name || diag.locationName;
              return (
                <article
                  key={diag.locationCode}
                  className="rounded-xl border border-line border-t-4 bg-panel p-4 flex flex-col gap-4"
                  style={{ borderTopColor: diag.locationColor }}
                >
                  {/* Lokasi */}
                  <header className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-mono font-bold" style={{ color: diag.locationColor }}>
                        {diag.locationCode}
                      </div>
                      <div className="text-sm font-semibold text-ink leading-snug">{liveLocName}</div>
                    </div>
                    <span className="text-xs text-muted shrink-0">{diag.rowCount} baris</span>
                  </header>

                  {/* Hasil utama */}
                  <div className="border-l-4 pl-3" style={{ borderColor: diag.dominantConditionColor }}>
                    <div className="text-lg font-bold text-ink leading-tight">
                      {diag.dominantConditionName}
                    </div>
                    <div className="text-xs text-muted mt-0.5">
                      {diag.dominantPct}% baris di lokasi ini masuk kelas ini
                    </div>
                  </div>

                  {/* 5 sensor: rata-rata + selisih dari baseline */}
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-muted border-b border-line">
                        <th className="text-left font-medium pb-1.5">Sensor</th>
                        <th className="text-right font-medium pb-1.5">Rata-rata</th>
                        <th className="text-right font-medium pb-1.5">Δ baseline</th>
                      </tr>
                    </thead>
                    <tbody className="font-mono">
                      {SENSOR_KEYS.map((key) => {
                        const isPeak = key === diag.highestSensorKey;
                        const delta = Math.round(diag.sensorDeltas[key]);
                        return (
                          <tr
                            key={key}
                            className={`border-b border-line last:border-0 ${
                              isPeak ? 'text-warn font-bold' : 'text-ink'
                            }`}
                          >
                            <td className="py-1 font-sans">
                              {SENSOR_META[key].label}
                              {key === 'mq2' && <span className="text-muted font-normal"> (cek)</span>}
                              {isPeak && <span className="font-normal"> terbesar</span>}
                            </td>
                            <td className="py-1 text-right">{Math.round(diag.sensorAverages[key])}</td>
                            <td className="py-1 text-right">{delta >= 0 ? `+${delta}` : delta}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <p className="text-xs text-muted leading-relaxed border-t border-line pt-3 mt-auto">
                    {diag.reasonSummary}
                  </p>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 1. Summary KPI Cards (Total + 3 Kondisi Tanah) */}
      <section className="card grid grid-cols-2 lg:grid-cols-4 gap-y-4 lg:divide-x divide-line">
        <div className="lg:pr-5">
          <div className="text-xs font-semibold text-muted">Total baris diproses</div>
          <div className="mt-2 font-mono font-semibold text-3xl text-ink leading-none">
            {result.totalProcessed}
          </div>
          <div className="mt-1.5 text-[11px] text-muted">
            {result.mode === 'knn' ? 'Metode KNN' : 'Metode aturan ambang'}
          </div>
        </div>

        {result.summary.map((item) => (
          <div key={item.code} className="lg:px-5">
            <span
              className="text-xs font-bold text-ink border-b-2 pb-0.5"
              style={{ borderColor: item.color }}
            >
              {item.className}
            </span>
            <div className="mt-2 font-mono font-semibold text-3xl text-ink leading-none">
              {item.count}
            </div>
            <div className="mt-1.5 text-[11px] font-mono text-muted">{item.percentage}% baris</div>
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
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-line pt-5">
        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Distribusi kondisi tanah
              </h3>
              <p className="text-xs text-muted">
                Proporsi hasil tebakan di semua baris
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
                Batang
              </button>
              <button
                onClick={() => setDistChartType('donut')}
                className={`px-2.5 py-1 rounded-lg ${
                  distChartType === 'donut'
                    ? 'bg-panel text-ink'
                    : 'text-muted'
                }`}
              >
                Donat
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
        <div className="flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink">
                Rata-rata 5 sensor per kondisi tanah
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
                Batang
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

      {/* 3. Grafik waktu, titik diwarnai per kondisi tanah */}
      <section className="border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Grafik waktu berwarna per kondisi tanah
            </h3>
            <p className="text-xs text-muted">
              Bacaan sensor sepanjang urutan pengambilan data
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
      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink">
              Tabel hasil klasifikasi
            </h3>
            <p className="text-xs text-muted">
              {filteredRows.length} baris ditampilkan. Saring per kondisi tanah atau kode sesi
              ({ALL_SESSION_CODES[0]} sampai {ALL_SESSION_CODES[ALL_SESSION_CODES.length - 1]}).
            </p>
          </div>

          <button
            onClick={handleExport}
            className="btn-primary text-xs"
          >
            <Download className="h-4 w-4" />
            <span>Unduh hasil (CSV)</span>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => {
                setClassFilter('ALL');
                setPage(1);
              }}
              className={classFilter === 'ALL' ? 'tab-on' : 'tab'}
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
                className={classFilter === s.code ? 'tab-on' : 'tab'}
              >
                {s.className} ({s.count})
              </button>
            ))}

            <select
              value={sessionFilter}
              onChange={(e) => {
                setSessionFilter(e.target.value);
                setPage(1);
              }}
              className="ml-1 rounded-lg bg-inset border border-line px-3 py-1 text-xs font-mono font-semibold text-ink"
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
        <div className="border-y border-line">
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
                  <th className="px-3 py-2.5 font-sans">Kelas tebakan</th>
                  <th className="px-3 py-2.5 font-sans">Cek MQ-2</th>
                  <th className="px-3 py-2.5 font-sans">Keyakinan</th>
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
                          className="inline-block font-sans font-bold text-[11px] text-ink rounded-md border-l-[3px] px-2 py-0.5"
                          style={{ borderColor: color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
                        >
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
