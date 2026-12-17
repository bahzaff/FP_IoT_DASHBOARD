import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ALL_SESSION_CODES,
  BASELINE_TARGET_ROWS,
  SAMPLING_TARGET_ROWS,
  SAMPLING_MIN_SECONDS,
  INTERVAL_KIRIM_MS,
  TOTAL_SESI,
  BaudRate,
  ConnectionMode,
  DEFAULT_SOIL_GROUPS,
  ExperimentPhase,
  FiveSensorValues,
  getGroupFromSession,
  RawPayloadLog,
  SENSOR_KEYS,
  SensorKey,
  SensorReadingRow,
  SensorStatsItem,
  SessionCode,
  SessionLogEntry,
  SoilGroupCode,
  SoilGroupConfig,
  WifiTransport,
} from '../types/sensor';
import {
  acquisitionStorage,
  createInitialLogbook,
  RemoteBackendConfig,
} from '../services/acquisitionStorage';
import {
  exportDatasetCsv,
  exportLogbookCsv,
  formatClockTime,
  formatLocalDate,
  parseIncomingJsonPayload,
} from '../utils/csvHelper';
import { rowIdFor, toDatasetRow } from '../utils/dataSource';
import { SensorStabilityItem, useExperimentTimer } from '../hooks/useExperimentTimer';
import { useSensorStream } from '../hooks/useSensorStream';

/** 'resume' melanjutkan dari baris yang sudah terekam, 'restart' menghapusnya dan mulai dari 0 */
export type RecordMode = 'resume' | 'restart';

interface SensorSessionContextValue {
  // Theme & Clock
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  localClock: string;
  localDate: string;

  // Soil Group Config (editable names G0-G3)
  soilGroups: Record<SoilGroupCode, SoilGroupConfig>;
  updateSoilGroupName: (code: SoilGroupCode, name: string, description?: string) => void;
  resetSoilGroups: () => void;

  // Active Session & Logbook (12 sessions G0_U1..G3_U3)
  activeSessionCode: SessionCode;
  setActiveSessionCode: (code: SessionCode) => void;
  goToNextSession: () => void;
  logbook: SessionLogEntry[];
  activeLogEntry: SessionLogEntry;
  updateSessionMeta: (code: SessionCode, patch: Partial<Pick<SessionLogEntry, 'location' | 'notes'>>) => void;
  resetSessionData: (code: SessionCode) => Promise<void>;
  resetAllAcquisition: () => Promise<void>;

  // Connection Stream
  connectionMode: ConnectionMode;
  isConnecting: boolean;
  wifiTransport: WifiTransport;
  setWifiTransport: (t: WifiTransport) => void;
  wifiEndpointUrl: string;
  setWifiEndpointUrl: (u: string) => void;
  wsUrl: string;
  setWsUrl: (u: string) => void;
  httpPollUrl: string;
  setHttpPollUrl: (u: string) => void;
  baudRate: BaudRate;
  setBaudRate: (b: BaudRate) => void;
  isWebSerialSupported: boolean;
  simulatorIntervalMs: number;
  setSimulatorIntervalMs: (ms: number) => void;
  connectWifi: (t?: WifiTransport) => Promise<void>;
  connectSerial: () => Promise<void>;
  startSimulator: () => Promise<void>;
  disconnectAll: () => Promise<void>;
  sendTestWifiPacket: () => Promise<void>;

  // 4-Phase Guided Experiment Controller
  phase: ExperimentPhase;
  isTimerRunning: boolean;
  remainingSec: number;
  formattedRemaining: string;
  /** Stopwatch Baseline / Sampling yang sedang berjalan */
  formattedRecordElapsed: string;
  recordElapsedSec: number; // detik berjalan fase baseline/sampling (untuk progres x/60 detik)
  samplingElapsedSec: number; // total detik Sampling sesi aktif (termasuk bagian sebelum resume); dipakai syarat selesai 60 detik
  /** Waktu (ms) paket valid terakhir masuk; null bila belum ada */
  lastDataAt: number | null;
  /** Baris yang belum terkonfirmasi tersimpan di database (0 = semua aman) */
  unsyncedCount: number;
  purgingElapsedSec: number;
  preheatDurationSec: number;
  setPreheatDurationSec: (s: number) => void;
  purgingTargetSec: number;
  setPurgingTargetSec: (s: number) => void;
  warmedUp: boolean;
  startPreheating: (s?: number) => void;
  skipPreheating: () => void;
  startBaselinePhase: (mode?: RecordMode) => void;
  startSamplingPhase: (mode?: RecordMode) => void;
  startPurgingPhase: (s?: number) => void;
  extendPurging: (extra?: number) => void;
  pauseOrResumePhase: () => void;
  stopPhase: () => void;
  baselineStability: {
    ready: boolean;
    items: SensorStabilityItem[];
    stableCount: number;
  };

  // Live Data & Buffers
  liveWindow: SensorReadingRow[]; // sliding window 90 points
  currentValues: FiveSensorValues | null;
  sensorStats: Record<SensorKey, SensorStatsItem>;
  allRecordedRows: SensorReadingRow[];
  totalSamplingRows: number;
  completedSessionsCount: number;
  rawLogs: RawPayloadLog[];
  clearRawLogs: () => void;

  // Export, Transfer & Backend Sync
  handleExportDatasetCsv: () => void;
  handleExportLogbookCsv: () => void;
  transferredDataset: {
    fileName: string;
    rows: Record<string, string | number>[];
    transferredAt: number;
  } | null;
  sendToClassification: () => boolean;
  clearTransferredDataset: () => void;
  remoteConfig: RemoteBackendConfig;
  setRemoteConfig: (cfg: RemoteBackendConfig) => void;
  syncActiveSessionRemote: () => Promise<void>;

  // Pump / Relay Control
  pumpOn: boolean;
  pumpAutoMode: 'manual' | 'sampling_purging' | 'purging_only';
  togglePump: () => void;
  setPumpAutoMode: (mode: 'manual' | 'sampling_purging' | 'purging_only') => void;

  // Neon PostgreSQL Cloud Sync
  dbConnected: boolean;
  isSyncingDb: boolean;
  refreshFromNeon: () => Promise<void>;

  // Modals & Alerts
  alertMessage: string | null;
  clearAlert: () => void;
  isGuideOpen: boolean;
  setIsGuideOpen: (open: boolean) => void;
  isGroupConfigOpen: boolean;
  setIsGroupConfigOpen: (open: boolean) => void;
}

const SensorSessionContext = createContext<SensorSessionContextValue | null>(null);

const WINDOW_LIMIT = 90; // 90 points @ 1s = 1,5 menit grafik live

// Target perekaman (didefinisikan di types/sensor.ts, diekspor ulang supaya UI membaca dari sini):
// Baseline = 30 baris (30 detik @ 1 detik). Sampling = minimal 60 baris DAN minimal 60 detik.
export { BASELINE_TARGET_ROWS, SAMPLING_TARGET_ROWS, SAMPLING_MIN_SECONDS };

const WARM_KEY = 'soil-mq5-warm';
const WARM_GRACE_MS = 5 * 60 * 1000; // sensor dianggap masih panas bila data terakhir < 5 menit lalu

function writeWarmMark(source: 'device' | 'simulator') {
  try {
    window.localStorage.setItem(WARM_KEY, JSON.stringify({ source, at: Date.now() }));
  } catch {
    // abaikan
  }
}

function readWarmMark(source: 'device' | 'simulator'): boolean {
  try {
    const raw = window.localStorage.getItem(WARM_KEY);
    if (!raw) return false;
    const mark = JSON.parse(raw) as { source?: string; at?: number };
    return mark.source === source && typeof mark.at === 'number' && Date.now() - mark.at < WARM_GRACE_MS;
  } catch {
    return false;
  }
}

function buildEmptyStats(): Record<SensorKey, SensorStatsItem> {
  const obj = {} as Record<SensorKey, SensorStatsItem>;
  for (const key of SENSOR_KEYS) {
    obj[key] = {
      key,
      current: 0,
      deltaFromBaseline: null,
      pctFromBaseline: null,
      min: 0,
      max: 0,
      avg: 0,
      sum: 0,
      count: 0,
    };
  }
  return obj;
}

export const SensorSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Tema terang sebagai default (kunci baru, supaya default lama "dark" tidak terbawa)
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    window.localStorage.getItem('tanah-daun-theme') === 'dark' ? 'dark' : 'light'
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('tanah-daun-theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), []);

  // Real-Time Local Clock
  const [localClock, setLocalClock] = useState<string>(() => formatClockTime(new Date()));
  const [localDate, setLocalDate] = useState<string>(() => formatLocalDate(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      setLocalClock(formatClockTime(now));
      setLocalDate(formatLocalDate(now));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Soil Groups & 12-Session Logbook
  const [storedGroups, setSoilGroups] = useState<Record<SoilGroupCode, SoilGroupConfig>>(() =>
    acquisitionStorage.loadSoilGroups()
  );
  // Warna lokasi selalu ikut tema, bukan warna lama yang tersimpan di browser / Neon
  const soilGroups = useMemo(() => {
    const next = { ...storedGroups };
    for (const code of Object.keys(next) as SoilGroupCode[]) {
      next[code] = { ...next[code], color: DEFAULT_SOIL_GROUPS[code].color };
    }
    return next;
  }, [storedGroups]);
  const [logbook, setLogbook] = useState<SessionLogEntry[]>(() => acquisitionStorage.loadLogbook());
  const [activeSessionCode, setActiveSessionCodeState] = useState<SessionCode>(() =>
    acquisitionStorage.loadActiveSession()
  );
  const [allRecordedRows, setAllRecordedRows] = useState<SensorReadingRow[]>([]);
  const logbookRef = useRef(logbook);
  logbookRef.current = logbook;
  const allRowsRef = useRef(allRecordedRows);
  allRowsRef.current = allRecordedRows;
  const [remoteConfig, setRemoteConfigState] = useState<RemoteBackendConfig>(() =>
    acquisitionStorage.loadRemoteConfig()
  );
  const [dbConnected, setDbConnected] = useState<boolean>(false);
  const [isSyncingDb, setIsSyncingDb] = useState<boolean>(false);
  const hasHydratedNeonRef = useRef<boolean>(false);
  // Penjaga sinkronisasi: data lokal yang belum pasti tersimpan di Neon tidak boleh ditimpa data lama
  const pendingRowIdsRef = useRef<Set<string>>(new Set());
  const deletedRowIdsRef = useRef<Set<string>>(new Set());
  const logbookDirtyRef = useRef<boolean>(false);
  const logbookVersionRef = useRef<number>(0);
  // Jumlah baris yang belum terkonfirmasi tersimpan di Neon (untuk status di layar)
  const [unsyncedCount, setUnsyncedCount] = useState<number>(0);
  const syncPendingCount = useCallback(() => setUnsyncedCount(pendingRowIdsRef.current.size), []);

  const pushRow = useCallback((row: SensorReadingRow) => {
    pendingRowIdsRef.current.add(row.id);
    syncPendingCount();
    void acquisitionStorage.pushReadingToNeon(row).then((ok) => {
      if (ok) pendingRowIdsRef.current.delete(row.id);
      syncPendingCount();
    });
  }, [syncPendingCount]);

  const forgetRows = useCallback((ids: string[]) => {
    for (const id of ids) {
      deletedRowIdsRef.current.add(id);
      pendingRowIdsRef.current.delete(id);
    }
    syncPendingCount();
  }, [syncPendingCount]);

  const refreshFromNeon = useCallback(async () => {
    setIsSyncingDb(true);
    try {
      const state = await acquisitionStorage.fetchNeonState();
      setDbConnected(state.connected);
      if (state.connected) {
        const remoteRows = state.readings.filter((r) => !deletedRowIdsRef.current.has(r.id));
        const remoteIds = new Set(remoteRows.map((r) => r.id));
        setAllRecordedRows((prev) => {
          // Baris lokal yang belum terkonfirmasi di Neon tetap dipakai dan dikirim ulang
          const unsynced = prev.filter((r) => pendingRowIdsRef.current.has(r.id) && !remoteIds.has(r.id));
          for (const row of unsynced) pushRow(row);
          for (const id of remoteIds) pendingRowIdsRef.current.delete(id);
          if (remoteRows.length === 0 && unsynced.length === 0) return prev;
          const merged = [...remoteRows, ...unsynced];
          void acquisitionStorage.replaceAllReadings(merged);
          return merged;
        });
        // Updater di atas jalan saat render berikutnya; hitung ulang setelahnya
        window.setTimeout(syncPendingCount, 0);
        if (logbookDirtyRef.current) {
          // Push sebelumnya gagal atau belum selesai: kirim ulang versi lokal, jangan ambil versi Neon
          const version = logbookVersionRef.current;
          void acquisitionStorage.pushLogbookToNeon(logbookRef.current).then((ok) => {
            if (ok && version === logbookVersionRef.current) logbookDirtyRef.current = false;
          });
        } else if (state.logbook.length > 0) {
          setLogbook((prev) => {
            const map = new Map(state.logbook.map((item) => [item.code, item]));
            return prev.map((tpl) => {
              const remote = map.get(tpl.code);
              return remote ? { ...tpl, ...remote, sessionNumber: tpl.sessionNumber } : tpl;
            });
          });
        }
        if (state.soilGroups.length > 0) {
          setSoilGroups((prev) => {
            const next = { ...prev };
            for (const g of state.soilGroups) {
              const code = g.code as SoilGroupCode;
              if (next[code]) next[code] = { ...next[code], ...g };
            }
            acquisitionStorage.saveSoilGroups(next);
            return next;
          });
        }
      }
    } finally {
      hasHydratedNeonRef.current = true;
      setIsSyncingDb(false);
    }
  }, [pushRow, syncPendingCount]);

  // Hydrate from IndexedDB first (instant), then sync latest from Neon PostgreSQL
  useEffect(() => {
    void acquisitionStorage.loadAllReadings().then((rows) => {
      if (rows.length > 0) {
        setAllRecordedRows(rows);
      }
    });
    void refreshFromNeon();
  }, [refreshFromNeon]);

  // Save logbook locally and debounced-upsert to Neon DB
  useEffect(() => {
    acquisitionStorage.saveLogbook(logbook);
    if (!dbConnected || !hasHydratedNeonRef.current) return;
    logbookDirtyRef.current = true;
    const version = ++logbookVersionRef.current;
    const t = window.setTimeout(() => {
      void acquisitionStorage.pushLogbookToNeon(logbook).then((ok) => {
        // Baru boleh ditimpa data Neon setelah versi terakhir benar-benar tersimpan
        if (ok && version === logbookVersionRef.current) logbookDirtyRef.current = false;
      });
    }, 900);
    return () => window.clearTimeout(t);
  }, [logbook, dbConnected]);

  const updateSoilGroupName = useCallback(
    (code: SoilGroupCode, name: string, description?: string) => {
      setSoilGroups((prev) => {
        const next = {
          ...prev,
          [code]: {
            ...prev[code],
            name,
            description: description !== undefined ? description : prev[code].description,
          },
        };
        acquisitionStorage.saveSoilGroups(next);
        return next;
      });
    },
    []
  );

  // Debounced sync of soilGroups to Neon DB when edited
  useEffect(() => {
    if (!dbConnected || !hasHydratedNeonRef.current) return;
    const t = window.setTimeout(() => {
      void acquisitionStorage.pushGroupsToNeon(soilGroups);
    }, 800);
    return () => window.clearTimeout(t);
  }, [soilGroups, dbConnected]);

  const resetSoilGroups = useCallback(() => {
    window.localStorage.removeItem('soil_locations_v2');
    setSoilGroups(acquisitionStorage.loadSoilGroups());
  }, []);

  const setActiveSessionCode = useCallback((code: SessionCode) => {
    setActiveSessionCodeState(code);
    acquisitionStorage.saveActiveSession(code);
  }, []);

  const setRemoteConfig = useCallback((cfg: RemoteBackendConfig) => {
    setRemoteConfigState(cfg);
    acquisitionStorage.saveRemoteConfig(cfg);
  }, []);

  const activeLogEntry = useMemo(
    () => logbook.find((e) => e.code === activeSessionCode) || logbook[0],
    [logbook, activeSessionCode]
  );

  const activeGroupCode = getGroupFromSession(activeSessionCode);

  // Live stream state
  const [liveWindow, setLiveWindow] = useState<SensorReadingRow[]>([]);
  const [currentValues, setCurrentValues] = useState<FiveSensorValues | null>(null);
  // Kapan paket valid terakhir masuk, untuk peringatan "data macet"
  const [lastDataAt, setLastDataAt] = useState<number | null>(null);
  const [sensorStats, setSensorStats] = useState<Record<SensorKey, SensorStatsItem>>(buildEmptyStats);
  const [rawLogs, setRawLogs] = useState<RawPayloadLog[]>([]);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isGroupConfigOpen, setIsGroupConfigOpen] = useState<boolean>(false);

  // Pump / Relay State synced to /api/pump
  const [pumpOn, setPumpOnState] = useState<boolean>(false);
  const [pumpAutoMode, setPumpAutoMode] = useState<'manual' | 'sampling_purging' | 'purging_only'>(
    'sampling_purging'
  );

  const syncPumpToServer = useCallback((nextState: boolean) => {
    setPumpOnState(nextState);
    void fetch('/api/pump', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pump: nextState }),
    }).catch(() => {
      // ignore if offline
    });
  }, []);

  const togglePump = useCallback(() => {
    setPumpAutoMode('manual');
    syncPumpToServer(!pumpOn);
  }, [pumpOn, syncPumpToServer]);

  const [transferredDataset, setTransferredDataset] = useState<{
    fileName: string;
    rows: Record<string, string | number>[];
    transferredAt: number;
  } | null>(null);

  // Refs for atomic callbacks inside 2s packet handler
  const activeSessionRef = useRef(activeSessionCode);
  const activeLogEntryRef = useRef(activeLogEntry);
  const baselineBufferRef = useRef<FiveSensorValues[]>([]);
  const samplingCountRef = useRef<number>(activeLogEntry.sampleCount);
  const seqRef = useRef<number>(0);

  useEffect(() => {
    activeSessionRef.current = activeSessionCode;
    activeLogEntryRef.current = activeLogEntry;
    samplingCountRef.current = activeLogEntry.sampleCount;
  }, [activeSessionCode, activeLogEntry]);

  // Finalize & Lock Baseline Awal from collected baseline readings
  const lockBaselineFromBuffer = useCallback(
    (code: SessionCode) => {
      const buf = baselineBufferRef.current;
      if (!buf.length) return;
      const avg = (k: SensorKey) =>
        Math.round((buf.reduce((acc, item) => acc + item[k], 0) / buf.length) * 10) / 10;

      const locked: FiveSensorValues = {
        mq2: avg('mq2'),
        mq3: avg('mq3'),
        mq4: avg('mq4'),
        mq8: avg('mq8'),
        mq135: avg('mq135'),
      };

      setLogbook((prev) =>
        prev.map((e) =>
          e.code === code
            ? {
                ...e,
                date: e.date || formatLocalDate(new Date()),
                baseline: locked,
                baselineCount: buf.length,
              }
            : e
        )
      );

      setAlertMessage(
        `Baseline sesi ${code} terkunci (${buf.length} baris). Masukkan sampel tanah lalu mulai Sampling.`
      );
    },
    []
  );

  // Finalize Sampling phase (records Jam Selesai & marks session completed)
  const finalizeSamplingPhase = useCallback((code: SessionCode, count: number) => {
    const endTime = formatClockTime(new Date());
    setLogbook((prev) =>
      prev.map((e) =>
        e.code === code
          ? {
              ...e,
              endTime,
              sampleCount: count,
              completed: count >= SAMPLING_TARGET_ROWS,
            }
          : e
      )
    );
    setAlertMessage(
      `Sampling sesi ${code} selesai: ${count} baris, pukul ${endTime}. Keluarkan sampel tanah, lalu bersihkan chamber.`
    );
  }, []);

  // Heater sensor tetap hangat antar sesi. Status hangat disimpan di browser supaya
  // refresh halaman atau putus sebentar (< 5 menit) tidak memaksa pemanasan ulang.
  const [warmedUp, setWarmedUp] = useState<boolean>(false);
  const warmedUpRef = useRef(false);
  warmedUpRef.current = warmedUp;
  const connectionModeRef = useRef<ConnectionMode>('disconnected');
  const markWarm = useCallback((mode: ConnectionMode) => {
    if (mode === 'disconnected') return;
    writeWarmMark(mode === 'simulator' ? 'simulator' : 'device');
  }, []);

  // 4-Phase Experiment Timer
  const timer = useExperimentTimer({
    currentValues,
    lockedBaseline: activeLogEntry.baseline,
    onPhaseTimerComplete: (finishedPhase) => {
      if (finishedPhase === 'preheating') {
        setWarmedUp(true);
        markWarm(connectionModeRef.current);
        setAlertMessage('Pemanasan selesai. Lanjut ke langkah 3: Baseline.');
      } else if (finishedPhase === 'baseline') {
        lockBaselineFromBuffer(activeSessionRef.current);
      } else if (finishedPhase === 'sampling') {
        finalizeSamplingPhase(activeSessionRef.current, samplingCountRef.current);
      }
    },
    onPurgingTick: (elapsedSec) => {
      const code = activeSessionRef.current;
      setLogbook((prev) =>
        prev.map((e) =>
          e.code === code ? { ...e, purgingDurationSec: elapsedSec } : e
        )
      );
    },
  });

  // Lama Sampling (detik) untuk syarat "minimal 60 detik": stopwatch timer + data lama saat melanjutkan setelah refresh
  const samplingBaseSecRef = useRef<number>(0);
  const samplingElapsedRef = useRef<number>(0);
  samplingElapsedRef.current = samplingBaseSecRef.current + timer.recordElapsedSec;

  const phaseRef = useRef<ExperimentPhase>(timer.phase);
  const timerRunningRef = useRef<boolean>(timer.isRunning);
  useEffect(() => {
    phaseRef.current = timer.phase;
    timerRunningRef.current = timer.isRunning;
  }, [timer.phase, timer.isRunning]);

  // Selesaikan Sampling bila KEDUA syarat terpenuhi (>= 60 baris DAN >= 60 detik).
  // Dipanggil dari dua tempat: tiap paket data masuk, dan tiap detik dari stopwatch (effect di bawah),
  // sehingga sesi tetap selesai walau tidak ada paket baru setelah detik ke-60.
  // samplingFinalizedRef menjaga agar stopPhase + finalize hanya jalan satu kali per Sampling.
  const samplingFinalizedRef = useRef<boolean>(false);
  const finishSamplingIfReady = useCallback(() => {
    if (samplingFinalizedRef.current) return;
    if (phaseRef.current !== 'sampling' || !timerRunningRef.current) return;
    const count = samplingCountRef.current;
    if (count < SAMPLING_TARGET_ROWS || samplingElapsedRef.current < SAMPLING_MIN_SECONDS) return;
    samplingFinalizedRef.current = true;
    timer.stopPhase();
    finalizeSamplingPhase(activeSessionRef.current, count);
  }, [timer, finalizeSamplingPhase]);

  useEffect(() => {
    finishSamplingIfReady();
  }, [timer.recordElapsedSec, timer.phase, timer.isRunning, finishSamplingIfReady]);

  // Status sesi mengikuti data yang benar-benar ada: 60 baris Sampling tersimpan = sesi selesai.
  // Angka hanya boleh naik di sini, supaya data yang belum termuat tidak membuat sesi mundur.
  useEffect(() => {
    if (!allRecordedRows.length) return;
    const counts = new Map<string, { n: number; last: SensorReadingRow }>();
    for (const r of allRecordedRows) {
      if (r.phase !== 'sampling') continue;
      counts.set(r.session_code, { n: (counts.get(r.session_code)?.n ?? 0) + 1, last: r });
    }
    setLogbook((prev) => {
      let changed = false;
      const next = prev.map((e) => {
        if (phaseRef.current === 'sampling' && e.code === activeSessionRef.current) return e;
        const c = counts.get(e.code);
        if (!c) return e;
        const n = Math.max(c.n, e.sampleCount);
        const done = e.completed || n >= SAMPLING_TARGET_ROWS;
        if (n === e.sampleCount && done === e.completed) return e;
        changed = true;
        return {
          ...e,
          sampleCount: n,
          completed: done,
          endTime: e.endTime || (done ? c.last.timeLabel : ''),
        };
      });
      return changed ? next : prev;
    });
  }, [allRecordedRows]);

  // Auto-refresh from Neon every 15s when idle so teammates on localhost stay synced
  useEffect(() => {
    if (!dbConnected) return;
    const id = window.setInterval(() => {
      if (phaseRef.current === 'idle' && !timerRunningRef.current) {
        void refreshFromNeon();
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [dbConnected, refreshFromNeon]);

  // Auto-control Pump / Relay based on active Experiment Phase
  useEffect(() => {
    if (pumpAutoMode === 'manual') return;
    if (pumpAutoMode === 'sampling_purging') {
      const shouldRun =
        timer.isRunning && (timer.phase === 'sampling' || timer.phase === 'purging');
      syncPumpToServer(shouldRun);
    } else if (pumpAutoMode === 'purging_only') {
      const shouldRun = timer.isRunning && timer.phase === 'purging';
      syncPumpToServer(shouldRun);
    }
  }, [pumpAutoMode, timer.phase, timer.isRunning, syncPumpToServer]);

  // Incoming 2-second sensor payload handler
  const handleIncomingPayload = useCallback(
    (rawJson: string, source: ConnectionMode) => {
      const parsed = parseIncomingJsonPayload(rawJson);
      seqRef.current += 1;
      const nowTime = formatClockTime(new Date());

      setRawLogs((prev) => {
        const next: RawPayloadLog = {
          id: `raw-${Date.now()}-${seqRef.current}`,
          time: nowTime,
          source,
          raw: rawJson,
          valid: parsed.valid,
          error: parsed.error,
        };
        const arr = [...prev, next];
        return arr.length > 100 ? arr.slice(arr.length - 100) : arr;
      });

      if (!parsed.valid || !parsed.values) return;

      setLastDataAt(Date.now());
      if (warmedUpRef.current) markWarm(source);

      const vals = parsed.values;
      const sessionCode = activeSessionRef.current;
      const groupCode = getGroupFromSession(sessionCode);
      const currentPhase = phaseRef.current;
      const lockedBase = activeLogEntryRef.current.baseline;

      setCurrentValues(vals);

      const row: SensorReadingRow = {
        id: rowIdFor(source, sessionCode, seqRef.current),
        timestamp: parsed.timestamp,
        timeLabel: parsed.timeLabel,
        session_code: sessionCode,
        group_code: groupCode,
        phase: currentPhase,
        ...vals,
        ...(lockedBase
          ? {
              base_mq2: lockedBase.mq2,
              base_mq3: lockedBase.mq3,
              base_mq4: lockedBase.mq4,
              base_mq8: lockedBase.mq8,
              base_mq135: lockedBase.mq135,
            }
          : {}),
      };

      // Update 90-point sliding window chart
      setLiveWindow((prev) => {
        const next = [...prev, row];
        return next.length > WINDOW_LIMIT ? next.slice(next.length - WINDOW_LIMIT) : next;
      });

      // Update per-sensor stats + delta against locked Baseline Awal
      setSensorStats((prev) => {
        const next = { ...prev };
        for (const key of SENSOR_KEYS) {
          const curStat = prev[key];
          const v = vals[key];
          const count = curStat.count + 1;
          const sum = curStat.sum + v;
          const base = lockedBase ? lockedBase[key] : null;
          const delta = base !== null ? Math.round((v - base) * 10) / 10 : null;
          const pct =
            base !== null && base > 0 ? Math.round(((v - base) / base) * 1000) / 10 : null;

          next[key] = {
            key,
            current: v,
            deltaFromBaseline: delta,
            pctFromBaseline: pct,
            min: curStat.count === 0 ? v : Math.min(curStat.min, v),
            max: curStat.count === 0 ? v : Math.max(curStat.max, v),
            sum,
            count,
            avg: Math.round((sum / count) * 10) / 10,
          };
        }
        return next;
      });

      // Guided Experiment Auto-Recording for Baseline (30 baris) & Sampling (60 baris dan 60 detik)
      if (timerRunningRef.current && currentPhase === 'baseline') {
        if (baselineBufferRef.current.length < BASELINE_TARGET_ROWS) {
          baselineBufferRef.current.push(vals);
          const bCount = baselineBufferRef.current.length;

          setAllRecordedRows((prev) => [...prev, row]);
          void acquisitionStorage.saveReading(row);
          pushRow(row);

          setLogbook((prev) =>
            prev.map((e) => (e.code === sessionCode ? { ...e, baselineCount: bCount } : e))
          );

          if (bCount >= BASELINE_TARGET_ROWS) {
            timer.stopPhase();
            lockBaselineFromBuffer(sessionCode);
          }
        }
      } else if (timerRunningRef.current && currentPhase === 'sampling') {
        // Sampling selesai bila KEDUANYA terpenuhi: >= 60 baris DAN >= 60 detik.
        // Selama salah satu belum, baris baru tetap direkam.
        const samplingDone =
          samplingCountRef.current >= SAMPLING_TARGET_ROWS &&
          samplingElapsedRef.current >= SAMPLING_MIN_SECONDS;
        if (!samplingDone) {
          samplingCountRef.current += 1;
          const sCount = samplingCountRef.current;

          setAllRecordedRows((prev) => [...prev, row]);
          void acquisitionStorage.saveReading(row);
          pushRow(row);

          setLogbook((prev) =>
            prev.map((e) => (e.code === sessionCode ? { ...e, sampleCount: sCount } : e))
          );

        }
        // Cek selesai di setiap paket, juga bila baris ke-60 masuk saat detik masih 59:
        // paket berikutnya (atau tick stopwatch) tetap menutup fase.
        finishSamplingIfReady();
      }
    },
    [timer, lockBaselineFromBuffer, finishSamplingIfReady, pushRow, markWarm]
  );

  // Unified Sensor Stream Hook (WiFi / Serial / Simulator 1 detik)
  const stream = useSensorStream({
    activeGroup: activeGroupCode,
    activePhase: timer.phase,
    lockedBaseline: activeLogEntry.baseline,
    onPayload: handleIncomingPayload,
    onError: (msg) => setAlertMessage(msg),
  });

  // Ganti/putus koneksi: hentikan fase dan buang data live lama (jangan campur sumber).
  // Data yang sudah terekam tetap aman dan bisa dilanjutkan. Status hangat dipertahankan
  // bila sumbernya sama dan data terakhir masuk kurang dari 5 menit lalu.
  useEffect(() => {
    const mode = stream.connectionMode;
    connectionModeRef.current = mode;
    timer.stopPhase();
    setCurrentValues(null);
    setLastDataAt(null);
    setLiveWindow([]);
    setSensorStats(buildEmptyStats());
    setWarmedUp(mode === 'disconnected' ? false : readWarmMark(mode === 'simulator' ? 'simulator' : 'device'));
  }, [stream.connectionMode]);

  // Fase tidak boleh jalan tanpa sumber data yang dipilih sadar oleh pengguna
  const requireConnection = useCallback(() => {
    if (stream.connectionMode !== 'disconnected') return true;
    setAlertMessage('Alat belum terhubung. Hubungkan alat, atau pilih Simulator di langkah 1.');
    return false;
  }, [stream.connectionMode]);

  const startPreheating = useCallback(
    (customSec?: number) => {
      if (requireConnection()) timer.startPreheating(customSec);
    },
    [requireConnection, timer]
  );

  const skipPreheating = useCallback(() => {
    if (!requireConnection()) return;
    timer.skipPreheating();
    setWarmedUp(true);
    markWarm(stream.connectionMode);
  }, [requireConnection, timer, markWarm, stream.connectionMode]);

  // Hapus baris satu fase dari sesi aktif (lokal + Neon), dipakai saat "Ulangi dari 0"
  const dropPhaseRows = useCallback(
    (code: SessionCode, phaseName: 'baseline' | 'sampling') => {
      const doomed = allRowsRef.current.filter((r) => r.session_code === code && r.phase === phaseName);
      forgetRows(doomed.map((r) => r.id));
      setAllRecordedRows((prev) => {
        const kept = prev.filter((r) => !(r.session_code === code && r.phase === phaseName));
        void acquisitionStorage.replaceAllReadings(kept);
        return kept;
      });
      void acquisitionStorage.deleteNeonSession(code, phaseName);
    },
    [forgetRows]
  );

  const phaseRowsOf = useCallback(
    (code: SessionCode, phaseName: 'baseline' | 'sampling') =>
      allRowsRef.current.filter((r) => r.session_code === code && r.phase === phaseName),
    []
  );

  // Guided Phase Starters. mode 'resume' melanjutkan dari baris yang sudah ada.
  const startBaselinePhase = useCallback(
    (mode: RecordMode = 'restart') => {
      if (!requireConnection()) return;
      const code = activeSessionCode;
      if (mode === 'resume') {
        const existing = phaseRowsOf(code, 'baseline').slice(-BASELINE_TARGET_ROWS);
        baselineBufferRef.current = existing.map((r) => ({
          mq2: r.mq2,
          mq3: r.mq3,
          mq4: r.mq4,
          mq8: r.mq8,
          mq135: r.mq135,
        }));
        if (baselineBufferRef.current.length >= BASELINE_TARGET_ROWS) {
          lockBaselineFromBuffer(code);
          return;
        }
        setLogbook((prev) =>
          prev.map((e) =>
            e.code === code
              ? { ...e, date: e.date || formatLocalDate(new Date()), baselineCount: baselineBufferRef.current.length }
              : e
          )
        );
        timer.startBaseline(true);
        return;
      }
      dropPhaseRows(code, 'baseline');
      baselineBufferRef.current = [];
      setLogbook((prev) =>
        prev.map((e) =>
          e.code === code
            ? { ...e, date: e.date || formatLocalDate(new Date()), baselineCount: 0, baseline: null }
            : e
        )
      );
      timer.startBaseline(false);
    },
    [activeSessionCode, timer, requireConnection, dropPhaseRows, lockBaselineFromBuffer]
  );

  const startSamplingPhase = useCallback(
    (mode: RecordMode = 'restart') => {
      if (!requireConnection()) return;
      const code = activeSessionCode;
      const today = formatLocalDate(new Date());
      if (mode === 'resume') {
        const have = Math.max(phaseRowsOf(code, 'sampling').length, activeLogEntryRef.current.sampleCount);
        if (have >= SAMPLING_TARGET_ROWS) {
          finalizeSamplingPhase(code, have);
          return;
        }
        samplingCountRef.current = have;
        samplingFinalizedRef.current = false;
        // Stopwatch mulai dari 0 setelah refresh: hitung data lama (1 baris = INTERVAL_KIRIM_MS) sebagai waktu yang sudah lewat
        samplingBaseSecRef.current =
          timer.recordElapsedSec === 0 ? Math.floor((have * INTERVAL_KIRIM_MS) / 1000) : 0;
        setLogbook((prev) =>
          prev.map((e) =>
            e.code === code
              ? {
                  ...e,
                  date: e.date || today,
                  startTime: e.startTime || formatClockTime(new Date()),
                  endTime: '',
                  sampleCount: have,
                  completed: false,
                }
              : e
          )
        );
        timer.startSampling(true);
        return;
      }
      dropPhaseRows(code, 'sampling');
      samplingCountRef.current = 0;
      samplingBaseSecRef.current = 0;
      samplingFinalizedRef.current = false;
      setSensorStats(buildEmptyStats());
      setLogbook((prev) =>
        prev.map((e) =>
          e.code === code
            ? {
                ...e,
                date: today,
                startTime: formatClockTime(new Date()),
                endTime: '',
                sampleCount: 0,
                completed: false,
              }
            : e
        )
      );
      timer.startSampling(false);
    },
    [activeSessionCode, timer, requireConnection, dropPhaseRows, finalizeSamplingPhase]
  );

  const startPurgingPhase = useCallback(
    (customSec?: number) => {
      if (requireConnection()) timer.startPurging(customSec);
    },
    [timer, requireConnection]
  );

  const goToNextSession = useCallback(() => {
    const idx = ALL_SESSION_CODES.indexOf(activeSessionCode);
    const nextCode = ALL_SESSION_CODES[(idx + 1) % ALL_SESSION_CODES.length];
    timer.stopPhase();
    setActiveSessionCode(nextCode);
    setSensorStats(buildEmptyStats());
    setAlertMessage(`Sekarang sesi ${nextCode} (${soilGroups[getGroupFromSession(nextCode)].name}).`);
  }, [activeSessionCode, timer, setActiveSessionCode, soilGroups]);

  const updateSessionMeta = useCallback(
    (code: SessionCode, patch: Partial<Pick<SessionLogEntry, 'location' | 'notes'>>) => {
      if (patch.location !== undefined) {
        acquisitionStorage.saveDefaultLocation(patch.location);
      }
      setLogbook((prev) => prev.map((e) => (e.code === code ? { ...e, ...patch } : e)));
    },
    []
  );

  const resetSessionData = useCallback(
    async (code: SessionCode) => {
      await acquisitionStorage.clearReadingsBySession(code);
      await acquisitionStorage.deleteNeonSession(code);
      setAllRecordedRows((prev) => prev.filter((r) => r.session_code !== code));
      setLogbook((prev) =>
        prev.map((e) =>
          e.code === code
            ? {
                ...e,
                date: '',
                startTime: '',
                endTime: '',
                baseline: null,
                purgingDurationSec: 0,
                sampleCount: 0,
                baselineCount: 0,
                notes: '',
                completed: false,
              }
            : e
        )
      );
      if (code === activeSessionCode) {
        timer.stopPhase();
        samplingCountRef.current = 0;
        baselineBufferRef.current = [];
        setSensorStats(buildEmptyStats());
      }
    },
    [activeSessionCode, timer]
  );

  const resetAllAcquisition = useCallback(async () => {
    timer.stopPhase();
    await acquisitionStorage.replaceAllReadings([]);
    await acquisitionStorage.deleteNeonSession(undefined, undefined, true);
    setAllRecordedRows([]);
    setLiveWindow([]);
    setSensorStats(buildEmptyStats());
    samplingCountRef.current = 0;
    baselineBufferRef.current = [];
    setLogbook(createInitialLogbook(acquisitionStorage.loadDefaultLocation()));
    setAlertMessage(`Data ${TOTAL_SESI} sesi sudah dihapus.`);
  }, [timer]);

  // Exports & Page 2 Transfer
  const handleExportDatasetCsv = useCallback(() => {
    const source = allRecordedRows.length > 0 ? allRecordedRows : liveWindow;
    if (!source.length) {
      setAlertMessage('Belum ada data sensor untuk diekspor.');
      return;
    }
    exportDatasetCsv(source, soilGroups);
  }, [allRecordedRows, liveWindow, soilGroups]);

  const handleExportLogbookCsv = useCallback(() => {
    exportLogbookCsv(logbook, soilGroups);
  }, [logbook, soilGroups]);

  const sendToClassification = useCallback(() => {
    const source = allRecordedRows.length > 0 ? allRecordedRows : liveWindow;
    if (!source.length) {
      setAlertMessage('Belum ada data akuisisi untuk dikirim ke halaman Klasifikasi.');
      return false;
    }
    const rows = source.map(toDatasetRow);

    setTransferredDataset({
      fileName: `akuisisi_tanah_${rows.length}baris.csv`,
      rows,
      transferredAt: Date.now(),
    });
    return true;
  }, [allRecordedRows, liveWindow]);

  const syncActiveSessionRemote = useCallback(async () => {
    try {
      const sessionRows = allRecordedRows.filter((r) => r.session_code === activeSessionCode);
      const res = await acquisitionStorage.syncSessionToBackend(
        remoteConfig,
        activeLogEntry,
        sessionRows
      );
      setAlertMessage(res.message);
    } catch (err) {
      setAlertMessage(err instanceof Error ? err.message : 'Gagal sinkronisasi ke backend.');
    }
  }, [allRecordedRows, activeSessionCode, remoteConfig, activeLogEntry]);

  const totalSamplingRows = useMemo(
    () => logbook.reduce((acc, e) => acc + e.sampleCount, 0),
    [logbook]
  );

  const completedSessionsCount = useMemo(
    () => logbook.filter((e) => e.completed).length,
    [logbook]
  );

  const value: SensorSessionContextValue = {
    theme,
    toggleTheme,
    localClock,
    localDate,
    soilGroups,
    updateSoilGroupName,
    resetSoilGroups,
    activeSessionCode,
    setActiveSessionCode,
    goToNextSession,
    logbook,
    activeLogEntry,
    updateSessionMeta,
    resetSessionData,
    resetAllAcquisition,
    connectionMode: stream.connectionMode,
    isConnecting: stream.isConnecting,
    wifiTransport: stream.wifiTransport,
    setWifiTransport: stream.setWifiTransport,
    wifiEndpointUrl: stream.wifiEndpointUrl,
    setWifiEndpointUrl: stream.setWifiEndpointUrl,
    wsUrl: stream.wsUrl,
    setWsUrl: stream.setWsUrl,
    httpPollUrl: stream.httpPollUrl,
    setHttpPollUrl: stream.setHttpPollUrl,
    baudRate: stream.baudRate,
    setBaudRate: stream.setBaudRate,
    isWebSerialSupported: stream.isWebSerialSupported,
    simulatorIntervalMs: stream.simulatorIntervalMs,
    setSimulatorIntervalMs: stream.setSimulatorIntervalMs,
    connectWifi: stream.connectWifi,
    connectSerial: stream.connectSerial,
    startSimulator: stream.startSimulator,
    disconnectAll: stream.disconnectAll,
    sendTestWifiPacket: stream.sendTestWifiPacket,
    phase: timer.phase,
    isTimerRunning: timer.isRunning,
    remainingSec: timer.remainingSec,
    formattedRemaining: timer.formattedRemaining,
    formattedRecordElapsed: timer.formattedRecordElapsed,
    recordElapsedSec: timer.recordElapsedSec,
    samplingElapsedSec: samplingBaseSecRef.current + timer.recordElapsedSec,
    lastDataAt,
    unsyncedCount,
    purgingElapsedSec: timer.purgingElapsedSec,
    preheatDurationSec: timer.preheatDurationSec,
    setPreheatDurationSec: timer.setPreheatDurationSec,
    purgingTargetSec: timer.purgingTargetSec,
    setPurgingTargetSec: timer.setPurgingTargetSec,
    warmedUp,
    startPreheating,
    skipPreheating,
    startBaselinePhase,
    startSamplingPhase,
    startPurgingPhase,
    extendPurging: timer.extendPurging,
    pauseOrResumePhase: timer.pauseOrResume,
    stopPhase: timer.stopPhase,
    baselineStability: timer.baselineStability,
    liveWindow,
    currentValues,
    sensorStats,
    allRecordedRows,
    totalSamplingRows,
    completedSessionsCount,
    rawLogs,
    clearRawLogs: () => setRawLogs([]),
    handleExportDatasetCsv,
    handleExportLogbookCsv,
    transferredDataset,
    sendToClassification,
    clearTransferredDataset: () => setTransferredDataset(null),
    remoteConfig,
    setRemoteConfig,
    syncActiveSessionRemote,
    pumpOn,
    pumpAutoMode,
    togglePump,
    setPumpAutoMode,
    dbConnected,
    isSyncingDb,
    refreshFromNeon,
    alertMessage,
    clearAlert: () => setAlertMessage(null),
    isGuideOpen,
    setIsGuideOpen,
    isGroupConfigOpen,
    setIsGroupConfigOpen,
  };

  return <SensorSessionContext.Provider value={value}>{children}</SensorSessionContext.Provider>;
};

export function useSensorSession() {
  const ctx = useContext(SensorSessionContext);
  if (!ctx) {
    throw new Error('useSensorSession must be used inside SensorSessionProvider');
  }
  return ctx;
}
