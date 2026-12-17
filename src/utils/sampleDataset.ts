import {
  ALL_SESSION_CODES,
  BASELINE_TARGET_ROWS,
  FiveSensorValues,
  getGroupFromSession,
  getUlanganFromSession,
  INTERVAL_KIRIM_MS,
  SAMPLING_TARGET_ROWS,
  TOTAL_SESI,
  SoilGroupCode,
} from '../types/sensor';
import { formatLocalIsoTimestamp } from './csvHelper';

/**
 * Calibrated realistic 5-sensor gas profiles for the 4 soil groups (G0–G3)
 */
export const SOIL_GROUP_PROFILES: Record<
  SoilGroupCode,
  { baseline: FiveSensorValues; target: FiveSensorValues; spread: FiveSensorValues }
> = {
  G0: {
    // Tanah Kering: Semua sensor rendah (baseline, tidak ada penguraian)
    baseline: { mq2: 118, mq3: 110, mq4: 105, mq8: 115, mq135: 225 },
    target: { mq2: 124, mq3: 116, mq4: 109, mq8: 119, mq135: 242 },
    spread: { mq2: 9, mq3: 8, mq4: 7, mq8: 8, mq135: 14 },
  },
  G1: {
    // Tanah Mengurai: MQ-3 tinggi & MQ-135 sedang-tinggi (penguraian organik/kompos)
    baseline: { mq2: 120, mq3: 112, mq4: 106, mq8: 116, mq135: 228 },
    target: { mq2: 175, mq3: 485, mq4: 152, mq8: 165, mq135: 445 },
    spread: { mq2: 16, mq3: 34, mq4: 14, mq8: 16, mq135: 28 },
  },
  G2: {
    // Tanah Subur: MQ-135 sedang-tinggi, MQ-2/3/4/8 rendah (matang & sehat)
    baseline: { mq2: 119, mq3: 111, mq4: 105, mq8: 114, mq135: 224 },
    target: { mq2: 134, mq3: 142, mq4: 118, mq8: 126, mq135: 465 },
    spread: { mq2: 11, mq3: 14, mq4: 10, mq8: 11, mq135: 30 },
  },
  G3: {
    // Tanah Rusak: MQ-4, MQ-8, & MQ-2 tinggi, MQ-135 ikut naik (anaerobik/membusuk)
    baseline: { mq2: 121, mq3: 113, mq4: 108, mq8: 117, mq135: 230 },
    target: { mq2: 505, mq3: 305, mq4: 565, mq8: 530, mq135: 575 },
    spread: { mq2: 35, mq3: 24, mq4: 38, mq8: 36, mq135: 34 },
  },
};

// Deterministic pseudo-random helper so the sample dataset is reproducible & clean
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = x - Math.floor(x);
  return (frac - 0.5) * 2; // [-1, 1]
}

/** Baris sampling data contoh: semua sesi × SAMPLING_TARGET_ROWS (80 × 60 = 4.800) */
export const JUMLAH_BARIS_SAMPLING_CONTOH = TOTAL_SESI * SAMPLING_TARGET_ROWS;

/** Semua baris data contoh: tiap sesi = baseline + sampling (80 × (30 + 60) = 7.200) */
export const JUMLAH_BARIS_CONTOH = TOTAL_SESI * (BASELINE_TARGET_ROWS + SAMPLING_TARGET_ROWS);

/**
 * Data contoh dengan struktur sama seperti rekaman nyata: tiap sesi (G0_U1..G3_U20) punya
 * BASELINE_TARGET_ROWS baris fase "baseline", lalu SAMPLING_TARGET_ROWS baris fase "sampling",
 * satu baris per INTERVAL_KIRIM_MS. Baris baseline belum punya kolom base_* (baseline belum
 * terkunci); baris sampling membawa base_* seperti data dari context.
 */
export function generateSampleDataset(): Record<string, string | number>[] {
  const rows: Record<string, string | number>[] = [];
  const startDay = new Date();
  startDay.setHours(8, 0, 0, 0);

  ALL_SESSION_CODES.forEach((sessionCode, sIdx) => {
    const groupCode = getGroupFromSession(sessionCode);
    const profile = SOIL_GROUP_PROFILES[groupCode];
    const repetitionOffset = (((getUlanganFromSession(sessionCode) - 1) % 5) - 2) * 6; // variasi alami antar ulangan

    // Tiap sesi dijadwalkan terpisah 10 menit
    const sessionStartMs = startDay.getTime() + sIdx * 10 * 60 * 1000;

    // Fase baseline: udara bersih, nilai stabil di sekitar baseline lokasi
    for (let i = 0; i < BASELINE_TARGET_ROWS; i++) {
      const seedBase = sIdx * 1000 + 500 + i * 7;
      const val = (base: number, spread: number, k: number) =>
        Math.max(40, Math.min(1023, Math.round(base + seededNoise(seedBase + k) * spread * 0.3)));
      rows.push({
        timestamp: formatLocalIsoTimestamp(new Date(sessionStartMs + i * INTERVAL_KIRIM_MS)),
        session_code: sessionCode,
        group_code: groupCode,
        phase: 'baseline',
        mq2: val(profile.baseline.mq2, profile.spread.mq2, 1),
        mq3: val(profile.baseline.mq3, profile.spread.mq3, 2),
        mq4: val(profile.baseline.mq4, profile.spread.mq4, 3),
        mq8: val(profile.baseline.mq8, profile.spread.mq8, 4),
        mq135: val(profile.baseline.mq135, profile.spread.mq135, 5),
      });
    }

    // Fase sampling dimulai tepat setelah baseline selesai
    const samplingStartMs = sessionStartMs + BASELINE_TARGET_ROWS * INTERVAL_KIRIM_MS;
    for (let i = 0; i < SAMPLING_TARGET_ROWS; i++) {
      const ts = formatLocalIsoTimestamp(new Date(samplingStartMs + i * INTERVAL_KIRIM_MS));
      // Respons chamber: naik cepat di ~10 baris pertama lalu stabil
      const ramp = 0.72 + 0.28 * (1 - Math.exp(-i / 10));
      const seedBase = sIdx * 1000 + i * 7;

      const calc = (base: number, target: number, spread: number, offsetIdx: number) => {
        const val =
          base +
          (target - base) * ramp +
          repetitionOffset +
          seededNoise(seedBase + offsetIdx) * spread;
        return Math.max(40, Math.min(1023, Math.round(val)));
      };

      rows.push({
        timestamp: ts,
        session_code: sessionCode,
        group_code: groupCode,
        phase: 'sampling',
        mq2: calc(profile.baseline.mq2, profile.target.mq2, profile.spread.mq2, 1),
        mq3: calc(profile.baseline.mq3, profile.target.mq3, profile.spread.mq3, 2),
        mq4: calc(profile.baseline.mq4, profile.target.mq4, profile.spread.mq4, 3),
        mq8: calc(profile.baseline.mq8, profile.target.mq8, profile.spread.mq8, 4),
        mq135: calc(profile.baseline.mq135, profile.target.mq135, profile.spread.mq135, 5),
        base_mq2: profile.baseline.mq2,
        base_mq3: profile.baseline.mq3,
        base_mq4: profile.baseline.mq4,
        base_mq8: profile.baseline.mq8,
        base_mq135: profile.baseline.mq135,
      });
    }
  });

  return rows;
}

/** Nama lama, dipertahankan agar pemanggil lama (CsvUploaderCard) tetap jalan. */
export const generateSample1080Dataset = generateSampleDataset;

/**
 * Generates a balanced 150-row labeled training dataset (50 per class: KERING, SUBUR, TERCEMAR)
 * where TERCEMAR combines both high-alcohol (G1) and high-methane (G3) profiles.
 */
export function generateTrainingDataset(): Record<string, string | number>[] {
  const rows: Record<string, string | number>[] = [];
  const specs: { code: SoilGroupCode; label: 'KERING' | 'SUBUR' | 'TERCEMAR'; count: number }[] = [
    { code: 'G0', label: 'KERING', count: 50 },
    { code: 'G2', label: 'SUBUR', count: 50 },
    { code: 'G1', label: 'TERCEMAR', count: 25 },
    { code: 'G3', label: 'TERCEMAR', count: 25 },
  ];

  specs.forEach((spec, sIdx) => {
    const p = SOIL_GROUP_PROFILES[spec.code];
    for (let i = 0; i < spec.count; i++) {
      const seed = sIdx * 500 + i * 13 + 99;
      const sampleVal = (target: number, spread: number, k: number) =>
        Math.max(40, Math.min(1023, Math.round(target + seededNoise(seed + k) * spread * 1.1)));

      rows.push({
        mq2: sampleVal(p.target.mq2, p.spread.mq2, 1),
        mq3: sampleVal(p.target.mq3, p.spread.mq3, 2),
        mq4: sampleVal(p.target.mq4, p.spread.mq4, 3),
        mq8: sampleVal(p.target.mq8, p.spread.mq8, 4),
        mq135: sampleVal(p.target.mq135, p.spread.mq135, 5),
        base_mq2: p.baseline.mq2,
        base_mq3: p.baseline.mq3,
        base_mq4: p.baseline.mq4,
        base_mq8: p.baseline.mq8,
        base_mq135: p.baseline.mq135,
        label: spec.label,
      });
    }
  });

  return rows;
}
