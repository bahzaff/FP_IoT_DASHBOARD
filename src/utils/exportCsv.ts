import {
  ALL_SESSION_CODES,
  getGroupFromSession,
  getUlanganFromSession,
  SENSOR_KEYS,
  SENSOR_META,
  SensorReadingRow,
  SessionCode,
  SoilGroupCode,
} from '../types/sensor';
import { rowSource } from './dataSource';

/**
 * Semua unduhan CSV dan ZIP ada di sini, supaya format file selalu sama.
 *
 * Pilihan format (alasan: file ini dibuka dosen dengan Excel berbahasa Indonesia):
 *  - Pemisah kolom titik koma (;). Excel Indonesia memakai koma sebagai tanda desimal,
 *    jadi pemisah koma akan menumpuk semua kolom di kolom A.
 *  - Desimal memakai koma (123,5), supaya Excel membacanya sebagai angka, bukan teks.
 *  - BOM UTF-8 di awal file, supaya Excel tidak merusak huruf dan simbol.
 *  - Baris diakhiri CRLF, standar Windows.
 */
const SEP = ';';
const BOM = '﻿';
const EOL = '\r\n';

export type OpsiFase = 'semua' | 'sampling';

export const OPSI_FASE_LABEL: Record<OpsiFase, string> = {
  semua: 'Baseline dan sampling',
  sampling: 'Hanya sampling',
};

const FASE_LABEL: Record<string, string> = { baseline: 'Baseline', sampling: 'Sampling' };
const FASE_URUT: Record<string, number> = { baseline: 0, sampling: 1 };

/** Urutan kolom tetap untuk file data. */
export const KOLOM_DATA = [
  'Lokasi',
  'Ulangan',
  'Fase',
  'Detik ke-',
  'Waktu',
  ...SENSOR_KEYS.map((k) => `${SENSOR_META[k].label} (ADC 0-1023)`),
  'Sumber (source)',
];

export const KOLOM_REKAP = [
  'Lokasi',
  'Ulangan',
  'Fase',
  'Sensor',
  'Rata-rata (ADC)',
  'Minimum (ADC)',
  'Maksimum (ADC)',
  'Simpangan baku (ADC)',
  'Jumlah data',
];

// ---------- Pembantu format ----------

function angka(n: number, desimal: number): string {
  return n.toFixed(desimal).replace('.', ',');
}

function sel(v: string | number): string {
  const s = String(v);
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function jadikanCsv(header: string[], baris: (string | number)[][]): string {
  return BOM + [header, ...baris].map((b) => b.map(sel).join(SEP)).join(EOL) + EOL;
}

export function tanggalHariIni(date = new Date()): string {
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${mm}-${dd}`;
}

function ulanganDua(code: SessionCode): string {
  return String(getUlanganFromSession(code)).padStart(2, '0');
}

export function namaFileSesi(code: SessionCode, tgl = tanggalHariIni()): string {
  return `Lokasi-${getGroupFromSession(code)}_Ulangan-${ulanganDua(code)}_${tgl}.csv`;
}
export function namaFileLokasi(g: SoilGroupCode, tgl = tanggalHariIni()): string {
  return `Lokasi-${g}_Semua-Ulangan_${tgl}.csv`;
}
export function namaFileSemua(tgl = tanggalHariIni()): string {
  return `Semua-Lokasi_${tgl}.csv`;
}
export function namaFileRekap(tgl = tanggalHariIni()): string {
  return `Rekap-Statistik_${tgl}.csv`;
}
export function namaFileZip(tgl = tanggalHariIni()): string {
  return `Paket-Data_${tgl}.zip`;
}

// ---------- Memilah baris ----------

export function saringFase(rows: SensorReadingRow[], opsi: OpsiFase): SensorReadingRow[] {
  return rows.filter((r) => (opsi === 'sampling' ? r.phase === 'sampling' : r.phase === 'baseline' || r.phase === 'sampling'));
}

/** Jumlah baris per sesi sesuai pilihan fase. Sesi tanpa data tidak muncul. */
export function hitungPerSesi(rows: SensorReadingRow[], opsi: OpsiFase): Partial<Record<SessionCode, number>> {
  const out: Partial<Record<SessionCode, number>> = {};
  for (const r of saringFase(rows, opsi)) out[r.session_code] = (out[r.session_code] ?? 0) + 1;
  return out;
}

function urutkan(rows: SensorReadingRow[]): SensorReadingRow[] {
  const posisi = new Map(ALL_SESSION_CODES.map((c, i) => [c, i]));
  return [...rows].sort(
    (a, b) =>
      (posisi.get(a.session_code) ?? 0) - (posisi.get(b.session_code) ?? 0) ||
      (FASE_URUT[a.phase] ?? 9) - (FASE_URUT[b.phase] ?? 9) ||
      a.timestamp.localeCompare(b.timestamp)
  );
}

function waktuMs(ts: string): number {
  const t = new Date(ts).getTime();
  return Number.isFinite(t) ? t : 0;
}

// ---------- Isi file data ----------

export function buatCsvData(rows: SensorReadingRow[], opsi: OpsiFase): string {
  const baris: (string | number)[][] = [];
  const awal = new Map<string, number>(); // sesi+fase -> waktu data pertama
  for (const r of urutkan(saringFase(rows, opsi))) {
    const kunci = `${r.session_code}|${r.phase}`;
    const t = waktuMs(r.timestamp);
    if (!awal.has(kunci)) awal.set(kunci, t);
    baris.push([
      getGroupFromSession(r.session_code),
      getUlanganFromSession(r.session_code),
      FASE_LABEL[r.phase] ?? r.phase,
      Math.max(0, Math.round((t - awal.get(kunci)!) / 1000)),
      r.timestamp.replace('T', ' '),
      ...SENSOR_KEYS.map((k) => angka(r[k], 1)),
      rowSource(r.id),
    ]);
  }
  return jadikanCsv(KOLOM_DATA, baris);
}

// ---------- Isi file rekap ----------

function statistik(nilai: number[]) {
  const n = nilai.length;
  const rata = nilai.reduce((a, b) => a + b, 0) / n;
  // Simpangan baku sampel (dibagi n-1); kosong bila hanya 1 data
  const sd = n > 1 ? Math.sqrt(nilai.reduce((a, v) => a + (v - rata) ** 2, 0) / (n - 1)) : null;
  return { n, rata, min: Math.min(...nilai), maks: Math.max(...nilai), sd };
}

export function buatCsvRekap(rows: SensorReadingRow[], opsi: OpsiFase): string {
  const kelompok = new Map<string, SensorReadingRow[]>();
  for (const r of urutkan(saringFase(rows, opsi))) {
    const kunci = `${r.session_code}|${r.phase}`;
    kelompok.set(kunci, [...(kelompok.get(kunci) ?? []), r]);
  }
  const baris: (string | number)[][] = [];
  for (const [kunci, isi] of kelompok) {
    const [kode, fase] = kunci.split('|');
    for (const k of SENSOR_KEYS) {
      const s = statistik(isi.map((r) => r[k]));
      baris.push([
        getGroupFromSession(kode as SessionCode),
        getUlanganFromSession(kode as SessionCode),
        FASE_LABEL[fase] ?? fase,
        SENSOR_META[k].label,
        angka(s.rata, 2),
        angka(s.min, 1),
        angka(s.maks, 1),
        s.sd === null ? '' : angka(s.sd, 2),
        s.n,
      ]);
    }
  }
  return jadikanCsv(KOLOM_REKAP, baris);
}

// ---------- Mengunduh ----------

function unduhBerkas(nama: string, isi: BlobPart, tipe: string): void {
  const url = URL.createObjectURL(new Blob([isi], { type: tipe }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
const unduhCsv = (nama: string, isi: string) => unduhBerkas(nama, isi, 'text/csv;charset=utf-8');

export const unduhSesi = (rows: SensorReadingRow[], code: SessionCode, opsi: OpsiFase) =>
  unduhCsv(namaFileSesi(code), buatCsvData(rows.filter((r) => r.session_code === code), opsi));

export const unduhLokasi = (rows: SensorReadingRow[], g: SoilGroupCode, opsi: OpsiFase) =>
  unduhCsv(namaFileLokasi(g), buatCsvData(rows.filter((r) => getGroupFromSession(r.session_code) === g), opsi));

export const unduhSemua = (rows: SensorReadingRow[], opsi: OpsiFase) =>
  unduhCsv(namaFileSemua(), buatCsvData(rows, opsi));

export const unduhRekap = (rows: SensorReadingRow[], opsi: OpsiFase) =>
  unduhCsv(namaFileRekap(), buatCsvRekap(rows, opsi));

/**
 * ZIP: satu folder per lokasi (G0, G1, ...) berisi satu file per sesi dan satu rekap lokasi,
 * ditambah rekap seluruh data di luar folder. Lokasi tanpa data tidak dibuat.
 */
export async function buatZip(rows: SensorReadingRow[], opsi: OpsiFase, tgl = tanggalHariIni()): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const data = saringFase(rows, opsi);
  const perSesi = hitungPerSesi(rows, opsi);
  for (const g of new Set(ALL_SESSION_CODES.map(getGroupFromSession))) {
    const kodeLokasi = ALL_SESSION_CODES.filter((c) => getGroupFromSession(c) === g && perSesi[c]);
    if (!kodeLokasi.length) continue;
    const folder = zip.folder(g)!;
    for (const c of kodeLokasi) {
      folder.file(namaFileSesi(c, tgl), buatCsvData(data.filter((r) => r.session_code === c), opsi));
    }
    folder.file(`Rekap-${g}_${tgl}.csv`, buatCsvRekap(data.filter((r) => getGroupFromSession(r.session_code) === g), opsi));
  }
  zip.file(`Rekap-Semua-Lokasi_${tgl}.csv`, buatCsvRekap(data, opsi));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function unduhZip(rows: SensorReadingRow[], opsi: OpsiFase): Promise<void> {
  unduhBerkas(namaFileZip(), await buatZip(rows, opsi), 'application/zip');
}
