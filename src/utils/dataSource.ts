import { ConnectionMode, SensorReadingRow, SessionCode } from '../types/sensor';

/**
 * Asal data disimpan di awalan id baris, jadi ikut tersimpan di IndexedDB dan Neon
 * tanpa mengubah skema database. Baris lama (tanpa awalan) = asal tidak diketahui.
 */
export function rowIdFor(mode: ConnectionMode, session: SessionCode, seq: number): string {
  const prefix = mode === 'simulator' ? 'rd-sim' : 'rd-dev';
  return `${prefix}-${session}-${Date.now()}-${seq}`;
}

export function rowSource(id: string): 'simulator' | 'device' | '' {
  if (id.startsWith('rd-sim-')) return 'simulator';
  if (id.startsWith('rd-dev-')) return 'device';
  return '';
}

/** Bentuk baris yang dikirim ke halaman Klasifikasi (`source` selalu di akhir). */
export function toDatasetRow(r: SensorReadingRow): Record<string, string | number> {
  return {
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
    source: rowSource(r.id),
  };
}
