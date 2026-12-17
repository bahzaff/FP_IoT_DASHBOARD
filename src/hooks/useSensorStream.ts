import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BaudRate,
  ConnectionMode,
  ExperimentPhase,
  FiveSensorValues,
  SENSOR_KEYS,
  SoilGroupCode,
  WifiTransport,
} from '../types/sensor';
import { formatLocalIsoTimestamp } from '../utils/csvHelper';
import { SOIL_GROUP_PROFILES } from '../utils/sampleDataset';

interface UseSensorStreamOptions {
  activeGroup: SoilGroupCode;
  activePhase: ExperimentPhase;
  lockedBaseline: FiveSensorValues | null;
  onPayload: (rawJson: string, source: ConnectionMode) => void;
  onError: (msg: string) => void;
}

export function useSensorStream({
  activeGroup,
  activePhase,
  lockedBaseline,
  onPayload,
  onError,
}: UseSensorStreamOptions) {
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('disconnected');
  const [wifiTransport, setWifiTransport] = useState<WifiTransport>('local_endpoint');
  const [wifiEndpointUrl, setWifiEndpointUrl] = useState<string>('/api/sensor/stream');
  const [wsUrl, setWsUrl] = useState<string>('ws://192.168.1.50:81');
  const [httpPollUrl, setHttpPollUrl] = useState<string>('http://192.168.1.50/sensor');
  const [baudRate, setBaudRate] = useState<BaudRate>(115200);
  const [simulatorIntervalMs, setSimulatorIntervalMs] = useState<number>(1000); // Default 1 detik, sama dengan interval kirim alat
  const [isConnecting, setIsConnecting] = useState<boolean>(false);

  const isWebSerialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

  // Live refs for callbacks & simulator physics
  const onPayloadRef = useRef(onPayload);
  const onErrorRef = useRef(onError);
  const activeGroupRef = useRef(activeGroup);
  const activePhaseRef = useRef(activePhase);
  const lockedBaselineRef = useRef(lockedBaseline);

  useEffect(() => {
    onPayloadRef.current = onPayload;
    onErrorRef.current = onError;
    activeGroupRef.current = activeGroup;
    activePhaseRef.current = activePhase;
    lockedBaselineRef.current = lockedBaseline;
  }, [onPayload, onError, activeGroup, activePhase, lockedBaseline]);

  // Transport handles
  const sseRef = useRef<EventSource | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const serialPortRef = useRef<SerialPort | null>(null);
  const serialReaderRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);
  const serialKeepReadingRef = useRef<boolean>(false);

  // Simulator internal continuous state so Purging decays smoothly from last Sampling peak!
  const simStateRef = useRef<FiveSensorValues>({
    mq2: 120,
    mq3: 112,
    mq4: 106,
    mq8: 116,
    mq135: 228,
  });
  const simPhaseTickRef = useRef<number>(0);
  const prevSimPhaseRef = useRef<ExperimentPhase>('idle');

  const disconnectAll = useCallback(async () => {
    // 1. Close SSE
    if (sseRef.current) {
      sseRef.current.close();
      sseRef.current = null;
    }
    // 2. Close WebSocket
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.onmessage = null;
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    // 3. Stop HTTP poll
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    // 4. Close Web Serial
    serialKeepReadingRef.current = false;
    if (serialReaderRef.current) {
      try {
        await serialReaderRef.current.cancel();
      } catch {
        // ignore
      }
      try {
        serialReaderRef.current.releaseLock();
      } catch {
        // ignore
      }
      serialReaderRef.current = null;
    }
    if (serialPortRef.current) {
      try {
        await serialPortRef.current.close();
      } catch {
        // ignore
      }
      serialPortRef.current = null;
    }

    setIsConnecting(false);
    setConnectionMode('disconnected');
  }, []);

  // ---- Mode 1: WiFi / Endpoint Mode (Utama) ----
  const connectWifi = useCallback(
    async (transportOverride?: WifiTransport) => {
      await disconnectAll();
      const transport = transportOverride ?? wifiTransport;
      setWifiTransport(transport);
      setIsConnecting(true);

      if (transport === 'local_endpoint') {
        try {
          const es = new EventSource(wifiEndpointUrl || '/api/sensor/stream');
          sseRef.current = es;
          es.onopen = () => {
            setIsConnecting(false);
            setConnectionMode('wifi');
          };
          es.onmessage = (ev) => {
            if (typeof ev.data === 'string' && ev.data.trim()) {
              onPayloadRef.current(ev.data, 'wifi');
            }
          };
          es.onerror = () => {
            // EventSource auto-reconnects; keep status visible
            setIsConnecting(false);
            setConnectionMode('wifi');
          };
        } catch (err) {
          setIsConnecting(false);
          onErrorRef.current(
            err instanceof Error ? err.message : 'Gagal membuka stream endpoint lokal.'
          );
        }
        return;
      }

      if (transport === 'websocket') {
        const trimmed = wsUrl.trim();
        if (!trimmed.startsWith('ws://') && !trimmed.startsWith('wss://')) {
          setIsConnecting(false);
          onErrorRef.current('URL WebSocket harus diawali ws:// atau wss:// (contoh: ws://192.168.1.50:81)');
          return;
        }
        try {
          const ws = new WebSocket(trimmed);
          wsRef.current = ws;
          ws.onopen = () => {
            setIsConnecting(false);
            setConnectionMode('wifi');
          };
          ws.onmessage = (ev) => {
            if (typeof ev.data === 'string' && ev.data.trim()) {
              onPayloadRef.current(ev.data, 'wifi');
            }
          };
          ws.onerror = () => {
            setIsConnecting(false);
            onErrorRef.current(`Gagal terhubung ke WebSocket ESP32 (${trimmed}). Cek IP & Wi-Fi.`);
          };
          ws.onclose = () => {
            setIsConnecting(false);
            setConnectionMode('disconnected');
          };
        } catch (err) {
          setIsConnecting(false);
          onErrorRef.current(err instanceof Error ? err.message : 'Gagal membuat WebSocket.');
        }
        return;
      }

      // transport === 'http_poll' (GET tiap 1 detik)
      const pollTarget = httpPollUrl.trim();
      if (!pollTarget.startsWith('http://') && !pollTarget.startsWith('https://')) {
        setIsConnecting(false);
        onErrorRef.current('URL HTTP Polling harus diawali http:// atau https://');
        return;
      }
      setIsConnecting(false);
      setConnectionMode('wifi');

      const fetchOnce = async () => {
        try {
          const res = await fetch(pollTarget);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const text = await res.text();
          if (text.trim()) {
            onPayloadRef.current(text.trim(), 'wifi');
          }
        } catch (err) {
          onErrorRef.current(
            `Gagal polling endpoint ESP32 (${pollTarget}): ${err instanceof Error ? err.message : 'Network error'}`
          );
        }
      };

      void fetchOnce();
      pollTimerRef.current = window.setInterval(() => void fetchOnce(), 1000);
    },
    [disconnectAll, wifiTransport, wifiEndpointUrl, wsUrl, httpPollUrl]
  );

  // Send a test HTTP POST to the built-in local endpoint so user can verify Wi-Fi endpoint works
  const sendTestWifiPacket = useCallback(async () => {
    const profile = SOIL_GROUP_PROFILES[activeGroupRef.current];
    const source =
      activePhaseRef.current === 'sampling' ? profile.target : profile.baseline;
    const payload = {
      timestamp: formatLocalIsoTimestamp(new Date()),
      mq2: Math.round(source.mq2 + (Math.random() - 0.5) * 10),
      mq3: Math.round(source.mq3 + (Math.random() - 0.5) * 10),
      mq4: Math.round(source.mq4 + (Math.random() - 0.5) * 10),
      mq8: Math.round(source.mq8 + (Math.random() - 0.5) * 10),
      mq135: Math.round(source.mq135 + (Math.random() - 0.5) * 12),
    };
    try {
      const res = await fetch('/api/sensor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch {
      onErrorRef.current('Endpoint /api/sensor hanya aktif saat berjalan via Vite dev/preview server.');
    }
  }, []);

  // ---- Mode 2: Web Serial API (Opsional via USB) ----
  const connectSerial = useCallback(async () => {
    if (!isWebSerialSupported || !navigator.serial) {
      onErrorRef.current(
        'Browser ini tidak mendukung Web Serial API. Gunakan Chrome/Edge, WiFi Mode, atau Simulator Mode.'
      );
      return;
    }
    await disconnectAll();
    setIsConnecting(true);

    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate });
      serialPortRef.current = port;
      serialKeepReadingRef.current = true;
      setIsConnecting(false);
      setConnectionMode('serial');

      void (async () => {
        const decoder = new TextDecoder('utf-8');
        let buffer = '';
        try {
          while (serialKeepReadingRef.current && port.readable) {
            const reader = port.readable.getReader();
            serialReaderRef.current = reader;
            try {
              while (serialKeepReadingRef.current) {
                const { value, done } = await reader.read();
                if (done) break;
                if (value) {
                  buffer += decoder.decode(value, { stream: true });
                  const lines = buffer.split('\n');
                  buffer = lines.pop() ?? '';
                  for (const line of lines) {
                    const clean = line.replace(/\r$/, '').trim();
                    if (clean) onPayloadRef.current(clean, 'serial');
                  }
                }
              }
            } finally {
              try {
                reader.releaseLock();
              } catch {
                // ignore
              }
              if (serialReaderRef.current === reader) serialReaderRef.current = null;
            }
          }
        } catch (err) {
          if (serialKeepReadingRef.current) {
            onErrorRef.current(
              err instanceof Error ? `Serial terputus: ${err.message}` : 'Kabel USB terputus.'
            );
            await disconnectAll();
          }
        }
      })();
    } catch (err) {
      setIsConnecting(false);
      if (err instanceof DOMException && err.name === 'NotFoundError') return;
      onErrorRef.current(
        'Gagal membuka port COM. Pastikan Serial Monitor Arduino IDE sudah ditutup terlebih dahulu.'
      );
    }
  }, [isWebSerialSupported, baudRate, disconnectAll]);

  // ---- Mode 3: Built-in Phase-Aware 2-Second Simulator ----
  const startSimulator = useCallback(async () => {
    await disconnectAll();
    setConnectionMode('simulator');
  }, [disconnectAll]);

  useEffect(() => {
    if (connectionMode !== 'simulator') return;

    const emitSimulated = () => {
      const phase = activePhaseRef.current;
      const group = activeGroupRef.current;
      const profile = SOIL_GROUP_PROFILES[group];
      const baseRef = lockedBaselineRef.current ?? profile.baseline;

      if (phase !== prevSimPhaseRef.current) {
        prevSimPhaseRef.current = phase;
        simPhaseTickRef.current = 0;
        if (phase === 'preheating') {
          // Start elevated warm heater then settle down
          simStateRef.current = { mq2: 260, mq3: 245, mq4: 225, mq8: 240, mq135: 360 };
        }
      }
      simPhaseTickRef.current += 1;

      const cur = { ...simStateRef.current };
      const next: FiveSensorValues = { ...cur };

      for (const key of SENSOR_KEYS) {
        const noise = (Math.random() - 0.5) * 6;
        if (phase === 'preheating') {
          // Settle gently toward clean baseline
          next[key] = cur[key] + (profile.baseline[key] - cur[key]) * 0.14 + noise;
        } else if (phase === 'baseline' || phase === 'idle') {
          // Clean air baseline steady state
          next[key] = cur[key] + (profile.baseline[key] - cur[key]) * 0.35 + noise * 0.7;
        } else if (phase === 'sampling') {
          // Rise smoothly to active soil group's target gas signature
          const targetVal = profile.target[key];
          next[key] = cur[key] + (targetVal - cur[key]) * 0.22 + noise * 1.4;
        } else if (phase === 'purging') {
          // Gradual exponential decay back toward locked Baseline Awal (±10% reached in ~15-22 ticks)
          next[key] = cur[key] + (baseRef[key] - cur[key]) * 0.14 + noise * 0.65;
        }
        next[key] = Math.max(40, Math.min(1023, Math.round(next[key])));
      }

      simStateRef.current = next;

      const json = JSON.stringify({
        timestamp: formatLocalIsoTimestamp(new Date()),
        ...next,
      });
      onPayloadRef.current(json, 'simulator');
    };

    emitSimulated();
    const timer = window.setInterval(emitSimulated, simulatorIntervalMs);
    return () => window.clearInterval(timer);
  }, [connectionMode, simulatorIntervalMs]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      void disconnectAll();
    };
  }, [disconnectAll]);

  return {
    connectionMode,
    isConnecting,
    wifiTransport,
    setWifiTransport,
    wifiEndpointUrl,
    setWifiEndpointUrl,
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
  };
}
