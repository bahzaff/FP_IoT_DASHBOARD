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
  BaudRate,
  ConnectionMode,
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
import { SensorStabilityItem, useExperimentTimer } from '../hooks/useExperimentTimer';
import { useSensorStream } from '../hooks/useSensorStream';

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
  purgingElapsedSec: number;
  preheatDurationSec: number;
  setPreheatDurationSec: (s: number) => void;
  purgingTargetSec: number;
  setPurgingTargetSec: (s: number) => void;
  startPreheating: (s?: number) => void;
  skipPreheating: () => void;
  startBaselinePhase: () => void;
  startSamplingPhase: () => void;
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

const WINDOW_LIMIT = 90; // 90 points @ 2s = 3 minutes
const BASELINE_TARGET_ROWS = 15; // 30 seconds @ 2s
const SAMPLING_TARGET_ROWS = 90; // 180 seconds @ 2s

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
  // Theme (Dark Mode default)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = window.localStorage.getItem('aero-mq-theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('aero-mq-theme', theme);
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
  const [soilGroups, setSoilGroups] = useState<Record<SoilGroupCode, SoilGroupConfig>>(() =>
    acquisitionStorage.loadSoilGroups()
  );
  const [logbook, setLogbook] = useState<SessionLogEntry[]>(() => acquisitionStorage.loadLogbook());
  const [activeSessionCode, setActiveSessionCodeState] = useState<SessionCode>(() =>
    acquisitionStorage.loadActiveSession()
  );
  const [allRecordedRows, setAllRecordedRows] = useState<SensorReadingRow[]>([]);
  const [remoteConfig, setRemoteConfigState] = useState<RemoteBackendConfig>(() =>
    acquisitionStorage.loadRemoteConfig()
  );
  const [dbConnected, setDbConnected] = useState<boolean>(false);
  const [isSyncingDb, setIsSyncingDb] = useState<boolean>(false);
  const hasHydratedNeonRef = useRef<boolean>(false);

  const refreshFromNeon = useCallback(async () => {
    setIsSyncingDb(true);
    try {
      const state = await acquisitionStorage.fetchNeonState();
      setDbConnected(state.connected);
      if (state.connected) {
        if (state.readings.length > 0) {
          setAllRecordedRows(state.readings);
          void acquisitionStorage.replaceAllReadings(state.readings);
        }
        if (state.logbook.length > 0) {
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
  }, []);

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
    const t = window.setTimeout(() => {
      void acquisitionStorage.pushLogbookToNeon(logbook);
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
        `Baseline Awal sesi ${code} terkunci (${buf.length} baris): MQ2=${locked.mq2}, MQ3=${locked.mq3}, MQ4=${locked.mq4}, MQ8=${locked.mq8}, MQ135=${locked.mq135}. Masukkan sampel tanah lalu mulai Fase 3 (Sampling).`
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
      `Fase Sampling sesi ${code} selesai (${count} baris terekam, Selesai ${endTime}). Keluarkan sampel tanah lalu jalankan Fase 4 (Purging).`
    );
  }, []);

  // 4-Phase Experiment Timer
  const timer = useExperimentTimer({
    currentValues,
    lockedBaseline: activeLogEntry.baseline,
    onPhaseTimerComplete: (finishedPhase) => {
      if (finishedPhase === 'preheating') {
        setAlertMessage('Pre-heating selesai! Heater sensor MQ siap untuk Fase 2 (Baseline 30 detik).');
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

  const phaseRef = useRef<ExperimentPhase>(timer.phase);
  const timerRunningRef = useRef<boolean>(timer.isRunning);
  useEffect(() => {
    phaseRef.current = timer.phase;
    timerRunningRef.current = timer.isRunning;
  }, [timer.phase, timer.isRunning]);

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

      const vals = parsed.values;
      const sessionCode = activeSessionRef.current;
      const groupCode = getGroupFromSession(sessionCode);
      const currentPhase = phaseRef.current;
      const lockedBase = activeLogEntryRef.current.baseline;

      setCurrentValues(vals);

      const row: SensorReadingRow = {
        id: `rd-${sessionCode}-${Date.now()}-${seqRef.current}`,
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

      // Guided Experiment Auto-Recording for Baseline (target 15) & Sampling (target 90)
      if (timerRunningRef.current && currentPhase === 'baseline') {
        if (baselineBufferRef.current.length < BASELINE_TARGET_ROWS) {
          baselineBufferRef.current.push(vals);
          const bCount = baselineBufferRef.current.length;

          setAllRecordedRows((prev) => [...prev, row]);
          void acquisitionStorage.saveReading(row);
          void acquisitionStorage.pushReadingToNeon(row);

          setLogbook((prev) =>
            prev.map((e) => (e.code === sessionCode ? { ...e, baselineCount: bCount } : e))
          );

          if (bCount >= BASELINE_TARGET_ROWS) {
            timer.stopPhase();
            lockBaselineFromBuffer(sessionCode);
          }
        }
      } else if (timerRunningRef.current && currentPhase === 'sampling') {
        if (samplingCountRef.current < SAMPLING_TARGET_ROWS) {
          samplingCountRef.current += 1;
          const sCount = samplingCountRef.current;

          setAllRecordedRows((prev) => [...prev, row]);
          void acquisitionStorage.saveReading(row);
          void acquisitionStorage.pushReadingToNeon(row);

          setLogbook((prev) =>
            prev.map((e) => (e.code === sessionCode ? { ...e, sampleCount: sCount } : e))
          );

          if (sCount >= SAMPLING_TARGET_ROWS) {
            timer.stopPhase();
            finalizeSamplingPhase(sessionCode, sCount);
          }
        }
      }
    },
    [timer, lockBaselineFromBuffer, finalizeSamplingPhase]
  );

  // Unified Sensor Stream Hook (WiFi / Serial / 2s Simulator)
  const stream = useSensorStream({
    activeGroup: activeGroupCode,
    activePhase: timer.phase,
    lockedBaseline: activeLogEntry.baseline,
    onPayload: handleIncomingPayload,
    onError: (msg) => setAlertMessage(msg),
  });

  // Guided Phase Starters
  const startBaselinePhase = useCallback(() => {
    baselineBufferRef.current = [];
    setLogbook((prev) =>
      prev.map((e) =>
        e.code === activeSessionCode
          ? { ...e, date: e.date || formatLocalDate(new Date()), baselineCount: 0 }
          : e
      )
    );
    timer.startBaseline();
  }, [activeSessionCode, timer]);

  const startSamplingPhase = useCallback(() => {
    const startNow = formatClockTime(new Date());
    const today = formatLocalDate(new Date());
    // Clear previous sampling rows of this session if user is re-running it
    setAllRecordedRows((prev) => {
      const kept = prev.filter(
        (r) => !(r.session_code === activeSessionCode && r.phase === 'sampling')
      );
      void acquisitionStorage.replaceAllReadings(kept);
      return kept;
    });
    void acquisitionStorage.deleteNeonSession(activeSessionCode, 'sampling');
    samplingCountRef.current = 0;
    setSensorStats(buildEmptyStats());
    setLogbook((prev) =>
      prev.map((e) =>
        e.code === activeSessionCode
          ? {
              ...e,
              date: today,
              startTime: startNow,
              endTime: '',
              sampleCount: 0,
              completed: false,
            }
          : e
      )
    );
    timer.startSampling();
  }, [activeSessionCode, timer]);

  const startPurgingPhase = useCallback(
    (customSec?: number) => {
      timer.startPurging(customSec);
    },
    [timer]
  );

  const goToNextSession = useCallback(() => {
    const idx = ALL_SESSION_CODES.indexOf(activeSessionCode);
    const nextCode = ALL_SESSION_CODES[(idx + 1) % ALL_SESSION_CODES.length];
    timer.stopPhase();
    setActiveSessionCode(nextCode);
    setSensorStats(buildEmptyStats());
    setAlertMessage(`Beralih ke sesi berikutnya: ${nextCode} (${soilGroups[getGroupFromSession(nextCode)].name}).`);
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
    setAlertMessage('Seluruh data akuisisi 20 sesi telah direset.');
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
      setAlertMessage('Belum ada data akuisisi untuk dikirim ke halaman Data Classification.');
      return false;
    }
    const rows = source.map((r) => ({
      timestamp: r.timestamp,
      session_code: r.session_code,
      group_code: r.group_code,
      phase: r.phase,
      mq2: r.mq2,
      mq3: r.mq3,
      mq4: r.mq4,
      mq8: r.mq8,
      mq135: r.mq135,
      ...(r.base_mq2 !== undefined
        ? {
            base_mq2: r.base_mq2,
            base_mq3: r.base_mq3 ?? 0,
            base_mq4: r.base_mq4 ?? 0,
            base_mq8: r.base_mq8 ?? 0,
            base_mq135: r.base_mq135 ?? 0,
          }
        : {}),
    }));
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
    purgingElapsedSec: timer.purgingElapsedSec,
    preheatDurationSec: timer.preheatDurationSec,
    setPreheatDurationSec: timer.setPreheatDurationSec,
    purgingTargetSec: timer.purgingTargetSec,
    setPurgingTargetSec: timer.setPurgingTargetSec,
    startPreheating: timer.startPreheating,
    skipPreheating: timer.skipPreheating,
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
