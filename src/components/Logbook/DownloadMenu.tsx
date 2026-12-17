import React, { useMemo, useState } from 'react';
import { FileArchive, FileSpreadsheet } from 'lucide-react';
import {
  getGroupFromSession,
  SensorReadingRow,
  SessionCode,
  SOIL_GROUP_CODES,
  SoilGroupCode,
  SoilGroupConfig,
  TOTAL_SESI,
  ULANGAN_PER_LOKASI,
} from '../../types/sensor';
import {
  hitungPerSesi,
  OPSI_FASE_LABEL,
  OpsiFase,
  unduhLokasi,
  unduhRekap,
  unduhSemua,
  unduhSesi,
  unduhZip,
} from '../../utils/exportCsv';

interface DownloadMenuProps {
  rows: SensorReadingRow[];
  openCode: SessionCode;
  soilGroups: Record<SoilGroupCode, SoilGroupConfig>;
  onExportLogbook: () => void;
}

const rb = (n: number) => n.toLocaleString('id-ID');

interface Item {
  key: string;
  title: string;
  /** Penjelasan saat tombol aktif */
  note: string;
  /** Alasan tombol nonaktif; kosong bila boleh diunduh */
  reason?: string;
  label: string;
  icon: 'csv' | 'zip';
  onClick: () => void;
}

export const DownloadMenu: React.FC<DownloadMenuProps> = ({ rows, openCode, soilGroups, onExportLogbook }) => {
  const [opsi, setOpsi] = useState<OpsiFase>('semua');
  const [zipping, setZipping] = useState(false);

  const perSesi = useMemo(() => hitungPerSesi(rows, opsi), [rows, opsi]);
  const lokasiOf = (g: SoilGroupCode) => {
    const kode = Object.keys(perSesi).filter((c) => getGroupFromSession(c as SessionCode) === g) as SessionCode[];
    return { sesi: kode.length, baris: kode.reduce((a: number, c) => a + (perSesi[c] ?? 0), 0) };
  };
  const semuaSesi = Object.keys(perSesi).length;
  const semuaBaris = (Object.values(perSesi) as number[]).reduce((a, b) => a + b, 0);
  const kosongKata = opsi === 'sampling' ? 'data sampling' : 'data';

  const sesiBaris = perSesi[openCode] ?? 0;

  const single: Item = {
    key: 'sesi',
    title: `Sesi ${openCode}`,
    note: `${rb(sesiBaris)} baris, satu file`,
    reason: sesiBaris === 0 ? `Sesi ini belum punya ${kosongKata}. Ukur dulu di halaman Ukur.` : undefined,
    label: 'Unduh CSV',
    icon: 'csv',
    onClick: () => unduhSesi(rows, openCode, opsi),
  };

  const perLokasi: Item[] = SOIL_GROUP_CODES.map((g) => {
    const { sesi, baris } = lokasiOf(g);
    return {
      key: g,
      title: `${g} ${soilGroups[g].name}`,
      note: `${sesi} sesi, ${rb(baris)} baris, satu file`,
      reason: baris === 0 ? `Belum ada ${kosongKata} di lokasi ini.` : undefined,
      label: 'Unduh CSV',
      icon: 'csv',
      onClick: () => unduhLokasi(rows, g, opsi),
    };
  });

  const gabungan: Item[] = [
    {
      key: 'semua',
      title: 'Semua data',
      note: `${semuaSesi} dari ${TOTAL_SESI} sesi, ${rb(semuaBaris)} baris, satu file`,
      reason: semuaBaris === 0 ? `Belum ada ${kosongKata} sama sekali.` : undefined,
      label: 'Unduh CSV',
      icon: 'csv',
      onClick: () => unduhSemua(rows, opsi),
    },
    {
      key: 'zip',
      title: 'Paket ZIP',
      note: 'Satu folder per lokasi berisi file tiap sesi dan rekap statistik',
      reason: semuaBaris === 0 ? `Belum ada ${kosongKata} sama sekali.` : zipping ? 'Sedang menyusun ZIP.' : undefined,
      label: zipping ? 'Menyusun…' : 'Unduh ZIP',
      icon: 'zip',
      onClick: () => {
        setZipping(true);
        void unduhZip(rows, opsi).finally(() => setZipping(false));
      },
    },
    {
      key: 'rekap',
      title: 'Rekap statistik',
      note: 'Rata-rata, minimum, maksimum, simpangan baku, dan jumlah data tiap sesi tiap sensor',
      reason: semuaBaris === 0 ? `Belum ada ${kosongKata} sama sekali.` : undefined,
      label: 'Unduh CSV',
      icon: 'csv',
      onClick: () => unduhRekap(rows, opsi),
    },
    {
      key: 'catatan',
      title: 'Lembar catatan',
      note: 'Tanggal, tempat, baseline, dan catatan anomali semua sesi',
      label: 'Unduh CSV',
      icon: 'csv',
      onClick: onExportLogbook,
    },
  ];

  const renderItem = (it: Item) => {
    const Icon = it.icon === 'zip' ? FileArchive : FileSpreadsheet;
    const disabled = !!it.reason;
    return (
      <li key={it.key} className="flex items-center justify-between gap-3 border-b border-line py-2.5">
        <div className="min-w-0">
          <div className="text-sm font-bold">{it.title}</div>
          <div id={`unduh-${it.key}`} className={`text-xs ${disabled ? 'text-warn' : 'text-muted'}`}>
            {it.reason ?? it.note}
          </div>
        </div>
        <button
          onClick={it.onClick}
          disabled={disabled}
          aria-describedby={`unduh-${it.key}`}
          className="btn-secondary h-11 shrink-0 !px-3"
        >
          <Icon className="h-4 w-4" />
          {it.label}
        </button>
      </li>
    );
  };

  const group = (judul: string, items: Item[]) => (
    <div>
      <h3 className="pt-3 text-sm font-extrabold text-soil">{judul}</h3>
      <ul>{items.map(renderItem)}</ul>
    </div>
  );

  return (
    <section aria-labelledby="judul-unduh" className="space-y-1">
      <h2 id="judul-unduh" className="text-lg font-extrabold">
        Unduh data
      </h2>
      <p className="text-xs text-muted">
        File memakai titik koma dan desimal koma, jadi langsung rapi di Excel Indonesia. Kolom: lokasi, ulangan,
        fase, detik ke-, waktu, lima sensor, sumber.
      </p>

      <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-2">
        <legend className="sr-only">Fase yang disertakan</legend>
        <span className="text-sm font-bold">Isi file</span>
        {(Object.keys(OPSI_FASE_LABEL) as OpsiFase[]).map((o) => (
          <label key={o} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input
              type="radio"
              name="opsi-fase"
              checked={opsi === o}
              onChange={() => setOpsi(o)}
              className="h-4 w-4 accent-leaf"
            />
            {OPSI_FASE_LABEL[o]}
          </label>
        ))}
      </fieldset>

      <div className="lg:grid lg:grid-cols-2 lg:gap-x-10">
        <div>
          {group('Satu sesi', [single])}
          {group(`Satu lokasi (${ULANGAN_PER_LOKASI} ulangan)`, perLokasi)}
        </div>
        {group('Semua lokasi', gabungan)}
      </div>
    </section>
  );
};
