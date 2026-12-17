import Papa from 'papaparse';
import {
  CsvImportSummary,
  FiveSensorValues,
  SENSOR_KEYS,
  SensorReadingRow,
  SessionLogEntry,
  SoilGroupCode,
  SoilGroupConfig,
} from '../types/sensor';
import { unduhSemua } from './exportCsv';

/**
 * Formats local timestamp as "YYYY-MM-DDTHH:mm:ss" (jam lokal, bukan UTC)
 */
export function formatLocalIsoTimestamp(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}`;
}

export function formatLocalDate(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatClockTime(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mi}:${ss}`;
}

export interface ParsedPayloadResult {
  valid: boolean;
  timestamp: string;
  timeLabel: string;
  values?: FiveSensorValues;
  error?: string;
}

/**
 * Parses incoming JSON payload from ESP32 Wi-Fi / Serial / Simulator:
 * {"timestamp": "2026-12-08T16:50:00", "mq2": 120, "mq3": 110, "mq4": 105, "mq8": 115, "mq135": 240}
 * Also tolerates CSV "120,110,105,115,240" as Serial fallback.
 */
export function parseIncomingJsonPayload(rawLine: string): ParsedPayloadResult {
  const now = new Date();
  const fallbackIso = formatLocalIsoTimestamp(now);
  const fallbackTime = formatClockTime(now);
  const trimmed = rawLine.trim();

  if (!trimmed) {
    return { valid: false, timestamp: fallbackIso, timeLabel: fallbackTime, error: 'Payload kosong' };
  }

  // 1. JSON payload (Priority)
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const rawSensors = [
        obj.mq2 ?? obj.MQ2,
        obj.mq3 ?? obj.MQ3,
        obj.mq4 ?? obj.MQ4,
        obj.mq8 ?? obj.MQ8,
        obj.mq135 ?? obj.MQ135,
      ];

      const hasAtLeastOne = rawSensors.some((v) => v !== undefined && Number.isFinite(Number(v)));
      if (!hasAtLeastOne) {
        return {
          valid: false,
          timestamp: fallbackIso,
          timeLabel: fallbackTime,
          error: 'JSON harus memuat minimal 1 field sensor MQ (mq2, mq3, mq4, mq8, mq135)',
        };
      }

      const toVal = (v: unknown) => {
        const n = Number(v);
        return v !== undefined && Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
      };

      const mq2 = toVal(rawSensors[0]);
      const mq3 = toVal(rawSensors[1]);
      const mq4 = toVal(rawSensors[2]);
      const mq8 = toVal(rawSensors[3]);
      const mq135 = toVal(rawSensors[4]);

      let tsIso = fallbackIso;
      let timeLabel = fallbackTime;
      if (typeof obj.timestamp === 'string' && obj.timestamp.includes('T')) {
        tsIso = obj.timestamp.slice(0, 19);
        const parts = tsIso.split('T');
        if (parts[1]) timeLabel = parts[1].slice(0, 8);
      }

      return {
        valid: true,
        timestamp: tsIso,
        timeLabel,
        values: {
          mq2,
          mq3,
          mq4,
          mq8,
          mq135,
        },
      };
    } catch {
      return { valid: false, timestamp: fallbackIso, timeLabel: fallbackTime, error: 'Format JSON tidak valid' };
    }
  }

  // 2. Fallback CSV 5-value line "120,110,105,115,240"
  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((p) => Number(p.trim()));
    if (parts.length >= 5 && parts.slice(0, 5).every((v) => Number.isFinite(v))) {
      return {
        valid: true,
        timestamp: fallbackIso,
        timeLabel: fallbackTime,
        values: {
          mq2: Math.round(parts[0] * 10) / 10,
          mq3: Math.round(parts[1] * 10) / 10,
          mq4: Math.round(parts[2] * 10) / 10,
          mq8: Math.round(parts[3] * 10) / 10,
          mq135: Math.round(parts[4] * 10) / 10,
        },
      };
    }
  }

  return {
    valid: false,
    timestamp: fallbackIso,
    timeLabel: fallbackTime,
    error: 'Format tidak dikenali (gunakan JSON 5 sensor MQ)',
  };
}

export function downloadGenericCsv(filename: string, rows: Record<string, unknown>[]): void {
  if (!rows.length) return;
  const csv = Papa.unparse(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Unduh semua data sensor. Format file ada di exportCsv.ts (satu tempat untuk semua unduhan). */
export function exportDatasetCsv(
  rows: SensorReadingRow[],
  _groups: Record<SoilGroupCode, SoilGroupConfig>
): void {
  unduhSemua(rows, 'semua');
}

export function exportLogbookCsv(
  entries: SessionLogEntry[],
  groups: Record<SoilGroupCode, SoilGroupConfig>
): void {
  const formatted = entries.map((e) => ({
    Sesi: e.sessionNumber,
    Kode: e.code,
    Kelompok_Tanah: `${e.groupCode} - ${groups[e.groupCode]?.name ?? e.groupCode}`,
    Tanggal: e.date || '-',
    Tempat: e.location || '-',
    Mulai: e.startTime || '-',
    Selesai: e.endTime || '-',
    Baseline_MQ2: e.baseline ? e.baseline.mq2 : '-',
    Baseline_MQ3: e.baseline ? e.baseline.mq3 : '-',
    Baseline_MQ4: e.baseline ? e.baseline.mq4 : '-',
    Baseline_MQ8: e.baseline ? e.baseline.mq8 : '-',
    Baseline_MQ135: e.baseline ? e.baseline.mq135 : '-',
    Waktu_Pembersihan_Dtk: e.purgingDurationSec,
    Jumlah_Data: e.sampleCount,
    Catatan_Anomali: e.notes || '-',
  }));
  const stamp = formatLocalDate();
  // Pemisah titik koma + BOM supaya rapi di Excel Indonesia (sama dengan file data)
  const csv = '\uFEFF' + Papa.unparse(formatted, { delimiter: ';', newline: '\r\n' });
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `Lembar-Catatan_${stamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const HEADER_ID: Record<string, string> = {
  lokasi: 'group_code',
  ulangan: 'ulangan',
  fase: 'phase',
  'detik ke-': 'detik',
  waktu: 'timestamp',
  'sumber (source)': 'source',
};

function kanonikHeader(h: string): string {
  const k = h.trim().toLowerCase();
  const sensor = /^mq-?(\d+)\b.*adc/.exec(k);
  return sensor ? `mq${sensor[1]}` : HEADER_ID[k] ?? h;
}

/** Fase 'Baseline' jadi 'baseline'; kode sesi dibentuk dari kolom Lokasi + Ulangan. */
function gabungLokasiUlangan(parsed: Papa.ParseResult<Record<string, unknown>>): void {
  const fields = parsed.meta.fields ?? [];
  if (!fields.includes('ulangan') || !fields.includes('group_code') || fields.includes('session_code')) return;
  for (const r of parsed.data) {
    r.session_code = `${r.group_code}_U${r.ulangan}`;
    if (typeof r.phase === 'string') r.phase = r.phase.toLowerCase();
  }
  parsed.meta.fields = [...fields, 'session_code'];
}

export function parseAcquisitionCsvText(csvText: string, fileName: string): CsvImportSummary {
  // File unduhan dari menu Catatan memakai header Indonesia, titik koma, dan desimal koma.
  // Header diubah ke nama kolom standar, angka desimal koma dibaca sebagai angka.
  const parsed = Papa.parse<Record<string, unknown>>(csvText.replace(/^﻿/, '').trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: kanonikHeader,
    transform: (v) => (/^-?\d+,\d+$/.test(v) ? v.replace(',', '.') : v),
    dynamicTyping: true,
  });
  gabungLokasiUlangan(parsed);

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error(`Gagal parsing CSV: ${parsed.errors[0].message}`);
  }

  const rawRows = parsed.data;
  if (!rawRows.length) {
    throw new Error('File CSV kosong atau tidak memiliki data.');
  }

  const allColumns = (parsed.meta.fields || Object.keys(rawRows[0] || {})).filter(Boolean);
  const lowerMap = new Map(allColumns.map((c) => [c.toLowerCase().trim(), c]));

  // Validate required 5 MQ columns
  const missingSensors = SENSOR_KEYS.filter((k) => !lowerMap.has(k));
  if (missingSensors.length > 0) {
    throw new Error(
      `Kolom sensor wajib tidak lengkap di CSV. Tidak ditemukan: ${missingSensors.join(', ')}`
    );
  }

  const hasPhaseColumn = lowerMap.has('phase');
  const hasSessionColumn = lowerMap.has('session_code');
  const hasBaselineColumns = SENSOR_KEYS.every((k) => lowerMap.has(`base_${k}`));

  // Compute column means for numeric imputation
  const means: Record<string, number> = {};
  for (const key of SENSOR_KEYS) {
    const col = lowerMap.get(key)!;
    let sum = 0;
    let count = 0;
    for (const r of rawRows) {
      const n = Number(r[col]);
      if (r[col] !== '' && r[col] !== null && r[col] !== undefined && Number.isFinite(n)) {
        sum += n;
        count++;
      }
    }
    means[key] = count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
  }

  let missingCellsHandled = 0;
  let samplingRowsCount = 0;

  const cleanedRows: Record<string, string | number>[] = rawRows.map((r, idx) => {
    const out: Record<string, string | number> = {};
    for (const col of allColumns) {
      const lower = col.toLowerCase().trim();
      const rawVal = r[col];
      if ((SENSOR_KEYS as string[]).includes(lower)) {
        const n = Number(rawVal);
        if (rawVal === '' || rawVal === null || rawVal === undefined || !Number.isFinite(n)) {
          out[lower] = means[lower];
          missingCellsHandled++;
        } else {
          out[lower] = Math.round(n * 10) / 10;
        }
      } else {
        out[lower] = rawVal === null || rawVal === undefined ? '' : (typeof rawVal === 'number' ? rawVal : String(rawVal));
      }
    }

    if (!out.timestamp) out.timestamp = `Row_${idx + 1}`;
    if (!out.session_code) out.session_code = 'UNLABELED';
    if (!out.phase) out.phase = 'sampling';

    if (String(out.phase).toLowerCase().trim() === 'sampling') {
      samplingRowsCount++;
    }
    return out;
  });

  return {
    fileName,
    totalRows: cleanedRows.length,
    samplingRowsCount,
    hasPhaseColumn,
    hasSessionColumn,
    hasBaselineColumns,
    missingCellsHandled,
    allColumns: allColumns.map((c) => c.toLowerCase().trim()),
    rows: cleanedRows,
  };
}

export async function parseAcquisitionCsvFile(file: File): Promise<CsvImportSummary> {
  if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
    throw new Error('Format file harus .csv');
  }
  const text = await file.text();
  return parseAcquisitionCsvText(text, file.name);
}
