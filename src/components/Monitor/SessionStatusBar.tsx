import React from 'react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { ALL_SESSION_CODES, getGroupFromSession, SessionCode } from '../../types/sensor';

const MODE_LABEL = { wifi: 'WiFi', serial: 'USB', simulator: 'Simulator', disconnected: '' };

export const SessionStatusBar: React.FC = () => {
  const {
    connectionMode,
    isConnecting,
    disconnectAll,
    activeSessionCode,
    setActiveSessionCode,
    soilGroups,
    dbConnected,
    phase,
  } = useSensorSession();

  const connected = connectionMode !== 'disconnected';
  const group = soilGroups[getGroupFromSession(activeSessionCode)];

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
      <label className="flex items-center gap-2 font-bold">
        Sesi
        <select
          value={activeSessionCode}
          onChange={(e) => setActiveSessionCode(e.target.value as SessionCode)}
          disabled={phase !== 'idle'}
          title={phase !== 'idle' ? 'Hentikan langkah yang berjalan dulu' : undefined}
          className="field !w-auto !py-1 font-mono"
        >
          {ALL_SESSION_CODES.map((code, i) => (
            <option key={code} value={code}>
              {code} ({i + 1}/20)
            </option>
          ))}
        </select>
      </label>
      <div className="flex min-w-0 items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: group.color }} />
        <span className="truncate font-semibold">{group.name}</span>
      </div>
    </section>
  );
};
