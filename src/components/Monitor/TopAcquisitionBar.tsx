import React, { useState } from 'react';
import {
  CheckCircle2,
  Fan,
  MapPin,
  Plug,
  Radio,
  Send,
  Settings2,
  StickyNote,
  Unplug,
  Usb,
  Wifi,
} from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import {
  ALL_SESSION_CODES,
  BaudRate,
  getGroupFromSession,
  SessionCode,
  WifiTransport,
} from '../../types/sensor';

export const TopAcquisitionBar: React.FC = () => {
  const {
    connectionMode,
    isConnecting,
    wifiTransport,
    setWifiTransport,
    wsUrl,
    setWsUrl,
    httpPollUrl,
    setHttpPollUrl,
    baudRate,
    setBaudRate,
    isWebSerialSupported,
    simulatorIntervalMs,
    setSimulatorIntervalMs,
    connectWifi,
    connectSerial,
    startSimulator,
    disconnectAll,
    sendTestWifiPacket,
    activeSessionCode,
    setActiveSessionCode,
    logbook,
    activeLogEntry,
    updateSessionMeta,
    soilGroups,
    pumpOn,
    pumpAutoMode,
    togglePump,
    setPumpAutoMode,
  } = useSensorSession();

  const [showWifiConfig, setShowWifiConfig] = useState(false);

  const activeGroup = soilGroups[getGroupFromSession(activeSessionCode)];

  return (
    <section className="rounded-3xl bg-white dark:bg-surface-cardDark border border-zinc-200/80 dark:border-zinc-800/90 shadow-bento dark:shadow-bento-dark p-4 sm:p-5 space-y-4">
      {/* Row 1: Hardware Connection Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {/* Mode 1: WiFi / Endpoint (Utama) */}
          <button
            onClick={() =>
              connectionMode === 'wifi' ? void disconnectAll() : void connectWifi()
            }
            disabled={isConnecting}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all ${
              connectionMode === 'wifi'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-brand-600 hover:bg-brand-500 text-white shadow-glow'
            }`}
          >
            <Wifi className="h-4 w-4" />
            <span>
              {connectionMode === 'wifi'
                ? 'WiFi Aktif (Disconnect)'
                : 'Connect WiFi / Endpoint'}
            </span>
          </button>

          {/* WiFi Endpoint Config Toggle */}
          <button
            onClick={() => setShowWifiConfig((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-2xl border text-xs font-semibold transition-colors ${
              showWifiConfig
                ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-transparent'
                : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200'
            }`}
            title="Konfigurasi Endpoint WiFi / WebSocket ESP32"
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Config WiFi</span>
          </button>

          {/* Mode 2: Web Serial API (Opsional) */}
          <div className="inline-flex items-center rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5">
            <select
              value={baudRate}
              onChange={(e) => setBaudRate(Number(e.target.value) as BaudRate)}
              disabled={connectionMode === 'serial'}
              className="bg-transparent pl-2.5 pr-1 py-1.5 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-200 focus:outline-none"
            >
              <option value={115200} className="bg-white dark:bg-zinc-900">115200</option>
              <option value={9600} className="bg-white dark:bg-zinc-900">9600</option>
            </select>
            <button
              onClick={() =>
                connectionMode === 'serial' ? void disconnectAll() : void connectSerial()
              }
              disabled={!isWebSerialSupported || isConnecting}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-40 ${
                connectionMode === 'serial'
                  ? 'bg-sky-600 text-white'
                  : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
              title="Koneksi USB Web Serial (Chrome/Edge)"
            >
              {connectionMode === 'serial' ? <Unplug className="h-3.5 w-3.5" /> : <Usb className="h-3.5 w-3.5" />}
              <span>{connectionMode === 'serial' ? 'USB ON' : 'USB Serial'}</span>
            </button>
          </div>

          {/* Mode 3: Built-in 2s Simulator */}
          <button
            onClick={() =>
              connectionMode === 'simulator' ? void disconnectAll() : void startSimulator()
            }
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl border text-xs font-bold transition-all ${
              connectionMode === 'simulator'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 hover:border-amber-500/40'
            }`}
          >
            <Radio className={`h-4 w-4 ${connectionMode === 'simulator' ? 'animate-pulse text-amber-500' : ''}`} />
            <span>{connectionMode === 'simulator' ? 'Simulator: ON' : 'Simulator Mode'}</span>
          </button>

          {connectionMode === 'simulator' && (
            <select
              value={simulatorIntervalMs}
              onChange={(e) => setSimulatorIntervalMs(Number(e.target.value))}
              className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs font-mono font-semibold text-zinc-700 dark:text-zinc-200"
              title="Kecepatan interval Simulator"
            >
              <option value={2000}>Real-time 2.0 dtk</option>
              <option value={500}>Demo Cepat 0.5 dtk (4x)</option>
            </select>
          )}

          {/* Pump / Relay Control Pill */}
          <div className="inline-flex items-center rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-0.5">
            <button
              onClick={togglePump}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all ${
                pumpOn
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
              }`}
              title="Nyalakan / matikan pompa Taffware via Relay ESP32"
            >
              <Fan className={`h-3.5 w-3.5 ${pumpOn ? 'animate-spin' : ''}`} />
              <span>Pompa: {pumpOn ? 'ON' : 'OFF'}</span>
            </button>
            <select
              value={pumpAutoMode}
              onChange={(e) =>
                setPumpAutoMode(e.target.value as 'manual' | 'sampling_purging' | 'purging_only')
              }
              className="bg-transparent px-2 py-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 focus:outline-none"
              title="Mode Otomatis Pompa berdasarkan fase akuisisi"
            >
              <option value="sampling_purging" className="bg-white dark:bg-zinc-900">
                Auto: Sampling+Purging
              </option>
              <option value="purging_only" className="bg-white dark:bg-zinc-900">
                Auto: Purging Saja
              </option>
              <option value="manual" className="bg-white dark:bg-zinc-900">
                Manual
              </option>
            </select>
          </div>
        </div>

        {/* Active Session Selector (G0_U1 .. G3_U3) */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="px-2.5 py-1 rounded-full text-[11px] font-bold text-white shrink-0"
            style={{ backgroundColor: activeGroup.color }}
          >
            {activeGroup.code}: {activeGroup.name}
          </span>
          <select
            value={activeSessionCode}
            onChange={(e) => setActiveSessionCode(e.target.value as SessionCode)}
            className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs font-mono font-bold text-zinc-900 dark:text-white focus:outline-none focus:border-brand-500"
            title="Pilih Sesi Akuisisi Aktif (20 Sesi: G0_U1 – G3_U5)"
          >
            {ALL_SESSION_CODES.map((code) => {
              const entry = logbook.find((e) => e.code === code);
              const gName = soilGroups[getGroupFromSession(code)].name;
              const mark = entry?.completed ? '✓ ' : '';
              return (
                <option key={code} value={code} className="bg-white dark:bg-zinc-900">
                  {mark}
                  {code} — {gName} ({entry?.sampleCount ?? 0}/90)
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Row 2: Location (Tempat) & Notes (Catatan / Anomali) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
        <div className="relative">
          <MapPin className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={activeLogEntry.location}
            onChange={(e) => updateSessionMeta(activeSessionCode, { location: e.target.value })}
            placeholder="Tempat / Lokasi pengujian (misal: Lab Tanah Chamber 1)"
            className="w-full pl-10 pr-3 py-2 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-brand-500"
          />
        </div>
        <div className="relative">
          <StickyNote className="h-4 w-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={activeLogEntry.notes}
            onChange={(e) => updateSessionMeta(activeSessionCode, { notes: e.target.value })}
            placeholder={`Catatan / Anomali sesi ${activeSessionCode} (misal: kelembapan tinggi, bau menyengat)`}
            className="w-full pl-10 pr-3 py-2 rounded-2xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-800 dark:text-zinc-100 focus:outline-none focus:border-brand-500"
          />
        </div>
      </div>

      {/* Expandable WiFi / Endpoint Configuration Panel */}
      {showWifiConfig && (
        <div className="pt-3 border-t border-zinc-200/80 dark:border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-zinc-700 dark:text-zinc-200">Protokol WiFi ESP32:</span>
            {(
              [
                { id: 'local_endpoint', label: 'HTTP POST Lokal (/api/sensor)' },
                { id: 'websocket', label: 'WebSocket (ws://)' },
                { id: 'http_poll', label: 'HTTP GET Polling (2 dtk)' },
              ] as { id: WifiTransport; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setWifiTransport(opt.id)}
                className={`px-3 py-1.5 rounded-xl border font-semibold transition-colors ${
                  wifiTransport === opt.id
                    ? 'bg-brand-600 text-white border-brand-600'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {wifiTransport === 'local_endpoint' && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-3.5 text-xs">
              <div className="space-y-1">
                <div className="font-semibold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span>Receiver HTTP POST Siap di:</span>
                  <code className="font-mono text-brand-500">
                    {typeof window !== 'undefined' ? `${window.location.origin}/api/sensor` : '/api/sensor'}
                  </code>
                </div>
                <p className="text-zinc-500 dark:text-zinc-400">
                  Arahkan ESP32 untuk mengirim HTTP POST JSON setiap 2 detik ke IP laptop kamu pada port 5173.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => void connectWifi('local_endpoint')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  <Plug className="h-3.5 w-3.5" />
                  <span>Listen Endpoint</span>
                </button>
                <button
                  onClick={() => void sendTestWifiPacket()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-100 font-semibold"
                  title="Kirim 1 paket JSON uji coba ke /api/sensor"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Test POST</span>
                </button>
              </div>
            </div>
          )}

          {wifiTransport === 'websocket' && (
            <div className="flex gap-2">
              <input
                type="text"
                value={wsUrl}
                onChange={(e) => setWsUrl(e.target.value)}
                placeholder="ws://192.168.1.50:81"
                className="flex-1 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs font-mono"
              />
              <button
                onClick={() => void connectWifi('websocket')}
                className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
              >
                Connect WS
              </button>
            </div>
          )}

          {wifiTransport === 'http_poll' && (
            <div className="flex gap-2">
              <input
                type="text"
                value={httpPollUrl}
                onChange={(e) => setHttpPollUrl(e.target.value)}
                placeholder="http://192.168.1.50/sensor"
                className="flex-1 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs font-mono"
              />
              <button
                onClick={() => void connectWifi('http_poll')}
                className="px-4 py-2 rounded-xl bg-brand-600 text-white text-xs font-bold"
              >
                Mulai Polling 2 dtk
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
