import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ExperimentPhase,
  FiveSensorValues,
  SENSOR_KEYS,
  SensorKey,
} from '../types/sensor';

export interface SensorStabilityItem {
  key: SensorKey;
  current: number;
  baseline: number;
  deviationPct: number;
  withinTolerance: boolean; // ±10%
}

export interface UseExperimentTimerOptions {
  currentValues: FiveSensorValues | null;
  lockedBaseline: FiveSensorValues | null;
  onPhaseTimerComplete?: (phase: ExperimentPhase) => void;
  onPurgingTick?: (elapsedSec: number) => void;
}

export function useExperimentTimer({
  currentValues,
  lockedBaseline,
  onPhaseTimerComplete,
  onPurgingTick,
}: UseExperimentTimerOptions) {
  const [phase, setPhase] = useState<ExperimentPhase>('idle');
  const [isRunning, setIsRunning] = useState<boolean>(false);

  // Configurable durations
  const [preheatDurationSec, setPreheatDurationSec] = useState<number>(300); // 5 min default (300..600s)
  const [purgingTargetSec, setPurgingTargetSec] = useState<number>(120); // 120 or 180s

  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [purgingElapsedSec, setPurgingElapsedSec] = useState<number>(0);
  // Baseline dan Sampling tidak punya batas waktu: berhenti di target baris, layar menampilkan stopwatch
  const [recordElapsedSec, setRecordElapsedSec] = useState<number>(0);

  const phaseRef = useRef(phase);
  const onCompleteRef = useRef(onPhaseTimerComplete);
  const onPurgingTickRef = useRef(onPurgingTick);

  useEffect(() => {
    phaseRef.current = phase;
    onCompleteRef.current = onPhaseTimerComplete;
    onPurgingTickRef.current = onPurgingTick;
  }, [phase, onPhaseTimerComplete, onPurgingTick]);

  // 1-second timer engine
  useEffect(() => {
    if (!isRunning || phase === 'idle') return;

    const id = window.setInterval(() => {
      if (phaseRef.current === 'sampling' || phaseRef.current === 'baseline') {
        // Stopwatch naik; fase diakhiri oleh hitungan baris, bukan waktu
        setRecordElapsedSec((prev) => prev + 1);
        return;
      }

      if (phaseRef.current === 'purging') {
        setPurgingElapsedSec((prev) => {
          const next = prev + 1;
          onPurgingTickRef.current?.(next);
          return next;
        });
      }

      setRemainingSec((prev) => {
        if (prev <= 1) {
          // For purging, timer reaching 0 keeps purging monitoring active so user can check ±10% stability
          if (phaseRef.current === 'purging') {
            return 0;
          }
          setIsRunning(false);
          onCompleteRef.current?.(phaseRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [isRunning, phase]);

  const startPreheating = useCallback(
    (customSec?: number) => {
      const dur = customSec ?? preheatDurationSec;
      setPhase('preheating');
      setRemainingSec(dur);
      setIsRunning(true);
    },
    [preheatDurationSec]
  );

  const skipPreheating = useCallback(() => {
    setPhase('idle');
    setRemainingSec(0);
    setIsRunning(false);
  }, []);

  // keepElapsed = true saat melanjutkan, supaya stopwatch tidak kembali ke 0
  const startBaseline = useCallback((keepElapsed = false) => {
    setPhase('baseline');
    setRemainingSec(0); // Tanpa batas waktu: berhenti saat 15 baris terkumpul
    if (!keepElapsed) setRecordElapsedSec(0);
    setIsRunning(true);
  }, []);

  const startSampling = useCallback((keepElapsed = false) => {
    setPhase('sampling');
    setRemainingSec(0); // Tanpa batas waktu: berhenti saat 45 baris terkumpul
    if (!keepElapsed) setRecordElapsedSec(0);
    setIsRunning(true);
  }, []);

  const startPurging = useCallback(
    (customSec?: number) => {
      const dur = customSec ?? purgingTargetSec;
      setPhase('purging');
      setRemainingSec(dur);
      setPurgingElapsedSec(0);
      setIsRunning(true);
    },
    [purgingTargetSec]
  );

  const extendPurging = useCallback((extraSec = 30) => {
    setPhase('purging');
    setRemainingSec((prev) => prev + extraSec);
    setIsRunning(true);
  }, []);

  const pauseOrResume = useCallback(() => {
    if (phase === 'idle') return;
    setIsRunning((r) => !r);
  }, [phase]);

  const stopPhase = useCallback(() => {
    setIsRunning(false);
    setPhase('idle');
    setRemainingSec(0);
  }, []);

  // Live ±10% Baseline Stability comparison for all 5 MQ sensors
  const baselineStability = useMemo(() => {
    if (!currentValues || !lockedBaseline) {
      return {
        ready: false,
        items: [] as SensorStabilityItem[],
        stableCount: 0,
      };
    }

    const items: SensorStabilityItem[] = SENSOR_KEYS.map((key) => {
      const cur = currentValues[key];
      const base = Math.max(1, lockedBaseline[key]);
      const deviationPct = Math.round((Math.abs(cur - base) / base) * 1000) / 10;
      return {
        key,
        current: cur,
        baseline: lockedBaseline[key],
        deviationPct,
        withinTolerance: deviationPct <= 10,
      };
    });

    const stableCount = items.filter((i) => i.withinTolerance).length;
    return {
      ready: stableCount === SENSOR_KEYS.length,
      items,
      stableCount,
    };
  }, [currentValues, lockedBaseline]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return {
    phase,
    isRunning,
    remainingSec,
    formattedRemaining: formatCountdown(remainingSec),
    recordElapsedSec,
    formattedRecordElapsed: formatCountdown(recordElapsedSec),
    purgingElapsedSec,
    preheatDurationSec,
    setPreheatDurationSec,
    purgingTargetSec,
    setPurgingTargetSec,
    startPreheating,
    skipPreheating,
    startBaseline,
    startSampling,
    startPurging,
    extendPurging,
    pauseOrResume,
    stopPhase,
    baselineStability,
  };
}
