import React from 'react';
import { Fan, Send, Trash2 } from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { BaudRate, WifiTransport } from '../../types/sensor';

const TRANSPORTS: { id: WifiTransport; label: string }[] = [
  { id: 'local_endpoint', label: 'Alat mengirim ke laptop (HTTP POST)' },
  { id: 'websocket', label: 'WebSocket' },
  { id: 'http_poll', label: 'Laptop membaca alat (HTTP GET)' },
];

export const AdvancedPanel: React.FC = () => {
  const {
    connectionMode,
    wifiTransport,
    setWifiTransport,
    wsUrl,
    setWsUrl,
    httpPollUrl,
    setHttpPollUrl,
    baudRate,
    setBaudRate,
    connectWifi,
    sendTestWifiPacket,
    preheatDurationSec,
    setPreheatDurationSec,
    purgingTargetSec,
    setPurgingTargetSec,
    skipPreheating,
    phase,
    pumpOn,
    pumpAutoMode,
    togglePump,
    setPumpAutoMode,
    activeSessionCode,
    activeLogEntry,
    updateSessionMeta,
    rawLogs,
    clearRawLogs,
  } = useSensorSession();

  const label = 'block space-y-1 text-xs font-bold';

  return (
    <details className="card">
      <summary className="cursor-pointer text-sm font-extrabold">
        Lanjutan
        <span className="ml-2 font-normal text-muted">koneksi, pompa, durasi, catatan, data mentah</span>
      </summary>

      <div className="mt-4 space-y-5">
        <div className="space-y-2">
          <h3 className="text-sm font-extrabold">Koneksi WiFi dan USB</h3>
          <div className="flex flex-wrap gap-1.5">
            {TRANSPORTS.map((t) => (
              <button
                key={t.id}
                onClick={() => setWifiTransport(t.id)}
                className={wifiTransport === t.id ? 'tab-on' : 'tab border border-line'}
              >
                {t.label}
              </button>
            ))}
          </div>
          {wifiTransport === 'local_endpoint' && (
            <div className="space-y-2 text-sm">
              <p className="text-muted">
                Arahkan ESP32 mengirim ke{' '}
                <code className="break-all font-mono text-ink">{window.location.origin}/api/sensor</code> (pakai IP
                laptop) setiap 2 detik.
              </p>
              <button onClick={() => void sendTestWifiPacket()} className="btn-secondary">
                <Send className="h-4 w-4" />
                Kirim 1 paket uji
              </button>
              <p className="text-xs text-muted">
                Paket uji berisi angka contoh dan tercatat sebagai data alat. Jangan kirim saat sedang merekam.
              </p>
            </div>
          )}
          {wifiTransport === 'websocket' && (
            <input
              aria-label="Alamat WebSocket"
              value={wsUrl}
              onChange={(e) => setWsUrl(e.target.value)}
              className="field font-mono"
            />
          )}
          {wifiTransport === 'http_poll' && (
            <input
              aria-label="Alamat HTTP alat"
              value={httpPollUrl}
              onChange={(e) => setHttpPollUrl(e.target.value)}
              className="field font-mono"
            />
          )}
          <div className="flex flex-wrap items-end gap-3">
            <button onClick={() => void connectWifi()} className="btn-secondary">
              Hubungkan dengan cara ini
            </button>
            <label className={label}>
              Kecepatan USB (baud)
              <select
                value={baudRate}
                onChange={(e) => setBaudRate(Number(e.target.value) as BaudRate)}
                disabled={connectionMode === 'serial'}
                className="field font-mono"
              >
                <option value={115200}>115200</option>
                <option value={9600}>9600</option>
              </select>
            </label>
          </div>
        </div>

        <div className="space-y-2 border-t border-line pt-4">
          <h3 className="text-sm font-extrabold">Pompa dan durasi</h3>
          <div className="flex flex-wrap items-end gap-3">
            <button onClick={togglePump} className={pumpOn ? 'btn-primary' : 'btn-secondary'}>
              <Fan className={`h-4 w-4 ${pumpOn ? 'motion-safe:animate-spin' : ''}`} />
              Pompa {pumpOn ? 'menyala' : 'mati'}
            </button>
            <label className={label}>
              Pompa otomatis
              <select
                value={pumpAutoMode}
                onChange={(e) => setPumpAutoMode(e.target.value as typeof pumpAutoMode)}
                className="field"
              >
                <option value="sampling_purging">Saat Sampling dan Bersihkan</option>
                <option value="purging_only">Saat Bersihkan saja</option>
                <option value="manual">Manual</option>
              </select>
            </label>
            <label className={label}>
              Lama pemanasan
              <select
                value={preheatDurationSec}
                onChange={(e) => setPreheatDurationSec(Number(e.target.value))}
                disabled={phase === 'preheating'}
                className="field"
              >
                <option value={300}>5 menit</option>
                <option value={420}>7 menit</option>
                <option value={600}>10 menit</option>
              </select>
            </label>
            <label className={label}>
              Lama bersihkan
              <select
                value={purgingTargetSec}
                onChange={(e) => setPurgingTargetSec(Number(e.target.value))}
                disabled={phase === 'purging'}
                className="field"
              >
                <option value={120}>120 detik</option>
                <option value={150}>150 detik</option>
                <option value={180}>180 detik</option>
              </select>
            </label>
            <button
              onClick={skipPreheating}
              disabled={connectionMode === 'disconnected' || (phase !== 'idle' && phase !== 'preheating')}
              className="btn-secondary"
            >
              Lewati pemanasan (uji coba)
            </button>
          </div>
        </div>

        <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-2">
          <label className={label}>
            Tempat pengujian sesi {activeSessionCode}
            <input
              value={activeLogEntry.location}
              onChange={(e) => updateSessionMeta(activeSessionCode, { location: e.target.value })}
              className="field"
            />
          </label>
          <label className={label}>
            Catatan sesi {activeSessionCode}
            <input
              value={activeLogEntry.notes}
              onChange={(e) => updateSessionMeta(activeSessionCode, { notes: e.target.value })}
              placeholder="mis. tanah sangat lembap"
              className="field"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-line pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold">Data mentah ({rawLogs.length} terakhir)</h3>
            <button onClick={clearRawLogs} className="btn-link !text-xs">
              <Trash2 className="h-3 w-3" />
              Bersihkan log
            </button>
          </div>
          <div className="h-44 space-y-1 overflow-y-auto rounded-xl bg-inset p-3 font-mono text-xs">
            {rawLogs.length === 0 && <div className="text-muted">Belum ada data masuk.</div>}
            {rawLogs.map((l) => (
              <div key={l.id} className={`break-all ${l.valid ? '' : 'text-danger'}`}>
                [{l.time}] {l.source}: {l.raw}
              </div>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
};
