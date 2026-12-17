import React from 'react';
import { useSensorSession } from '../../context/SensorSessionContext';
import {
  ALL_SESSION_CODES,
  getGroupFromSession,
  getUlanganFromSession,
  SessionCode,
  SoilGroupCode,
  SOIL_GROUP_CODES,
  TOTAL_SESI,
  ULANGAN_PER_LOKASI,
} from '../../types/sensor';

const MODE_LABEL = { wifi: 'WiFi', serial: 'USB', simulator: 'Simulator', disconnected: '' };

export const SessionStatusBar: React.FC = () => {
  const {
    connectionMode,
    isConnecting,
    disconnectAll,
    activeSessionCode,
    setActiveSessionCode,
    logbook,
    soilGroups,
    dbConnected,
    phase,
  } = useSensorSession();

  const connected = connectionMode !== 'disconnected';
  const groupCode = getGroupFromSession(activeSessionCode);
  const ulangan = getUlanganFromSession(activeSessionCode);
  const group = soilGroups[groupCode];
  const pilih = (g: SoilGroupCode, n: number) => setActiveSessionCode(`${g}_U${n}` as SessionCode);
  const statusOf = new Map(
    logbook.map((e) => [e.code, e.completed ? 'selesai' : e.sampleCount > 0 || e.baselineCount > 0 ? 'sebagian' : ''])
  );

  // Segar atau tidaknya data ditampilkan di StickyControlBar; di sini hanya sumbernya
  const status = isConnecting
    ? 'Menghubungkan…'
    : !connected
    ? 'Alat belum terhubung'
    : `Sumber data: ${MODE_LABEL[connectionMode]}`;

  return (
    <section className="card !py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-sm">
      <div className="flex items-center gap-2 font-bold">
        {status}
        {connected && (
          <button onClick={() => void disconnectAll()} className="btn-link !text-xs">
            Putuskan
          </button>
        )}
      </div>
      <span className="text-muted">
        {dbConnected ? 'Database tersambung' : 'Rekaman disimpan di browser ini saja'}
      </span>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <label className="flex min-w-0 items-center gap-2 font-bold">
          <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: group.color }} />
          Lokasi
          <select
            value={groupCode}
            onChange={(e) => pilih(e.target.value as SoilGroupCode, ulangan)}
            disabled={phase !== 'idle'}
            title={phase !== 'idle' ? 'Hentikan langkah yang berjalan dulu' : undefined}
            className="field !w-auto min-w-0 !py-1"
          >
            {SOIL_GROUP_CODES.map((g) => (
              <option key={g} value={g}>
                {g} {soilGroups[g].name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 font-bold">
          Ulangan
          <select
            value={ulangan}
            onChange={(e) => pilih(groupCode, Number(e.target.value))}
            disabled={phase !== 'idle'}
            title={phase !== 'idle' ? 'Hentikan langkah yang berjalan dulu' : undefined}
            className="field !w-auto !py-1 font-mono"
          >
            {Array.from({ length: ULANGAN_PER_LOKASI }, (_, i) => i + 1).map((n) => {
              const st = statusOf.get(`${groupCode}_U${n}` as SessionCode);
              return (
                <option key={n} value={n}>
                  U{n}
                  {st ? ` (${st})` : ''}
                </option>
              );
            })}
          </select>
        </label>
        <span className="font-mono text-xs text-muted">
          Sesi ke-{ALL_SESSION_CODES.indexOf(activeSessionCode) + 1} dari {TOTAL_SESI}
        </span>
      </div>
    </section>
  );
};
