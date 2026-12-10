import React from 'react';
import { RotateCcw, Sliders, X } from 'lucide-react';
import { useSensorSession } from '../context/SensorSessionContext';
import { SOIL_GROUP_CODES } from '../types/sensor';

export const SoilGroupConfigModal: React.FC = () => {
  const {
    isGroupConfigOpen,
    setIsGroupConfigOpen,
    soilGroups,
    updateSoilGroupName,
    resetSoilGroups,
  } = useSensorSession();

  if (!isGroupConfigOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-[#17171b] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                Konfigurasi 4 Tempat / Lokasi Sampel (G0 – G3)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Ubah nama tempat pengambilan sampel tanah sesuai lokasi penelitian kamu
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsGroupConfigOpen(false)}
            className="p-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-3.5">
          {SOIL_GROUP_CODES.map((code) => {
            const grp = soilGroups[code];
            return (
              <div
                key={code}
                className="rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800 p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold text-white"
                    style={{ backgroundColor: grp.color }}
                  >
                    {code}
                  </span>
                  <input
                    type="text"
                    value={grp.name}
                    onChange={(e) => updateSoilGroupName(code, e.target.value)}
                    className="flex-1 rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:border-brand-500"
                  />
                </div>
                <input
                  type="text"
                  value={grp.description}
                  onChange={(e) => updateSoilGroupName(code, grp.name, e.target.value)}
                  className="w-full rounded-xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 focus:outline-none focus:border-brand-500"
                />
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <button
            onClick={resetSoilGroups}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>
          <button
            onClick={() => setIsGroupConfigOpen(false)}
            className="px-5 py-2 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold shadow-glow"
          >
            Simpan & Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
