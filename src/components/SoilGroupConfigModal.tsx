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
      <div className="w-full max-w-xl rounded-2xl bg-panel border border-line overflow-hidden">
        <div className="px-6 py-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-leaf/15 text-leaf flex items-center justify-center">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">
                Konfigurasi 4 Tempat / Lokasi Sampel (G0 – G3)
              </h2>
              <p className="text-xs text-muted">
                Ubah nama tempat pengambilan sampel tanah sesuai lokasi penelitian kamu
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsGroupConfigOpen(false)}
            className="p-2 rounded-xl text-muted hover:bg-inset"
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
                className="rounded-2xl bg-inset border border-line p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold text-panel"
                    style={{ backgroundColor: grp.color }}
                  >
                    {code}
                  </span>
                  <input
                    type="text"
                    value={grp.name}
                    onChange={(e) => updateSoilGroupName(code, e.target.value)}
                    className="flex-1 rounded-xl bg-panel border border-line px-3 py-1.5 text-sm font-semibold text-ink focus:outline-none focus:border-leaf"
                  />
                </div>
                <input
                  type="text"
                  value={grp.description}
                  onChange={(e) => updateSoilGroupName(code, grp.name, e.target.value)}
                  className="w-full rounded-xl bg-panel border border-line px-3 py-1.5 text-xs text-ink focus:outline-none focus:border-leaf"
                />
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-line flex items-center justify-between">
          <button
            onClick={resetSoilGroups}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-muted hover:text-ink"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>
          <button
            onClick={() => setIsGroupConfigOpen(false)}
            className="px-5 py-2 rounded-2xl bg-leaf hover:bg-leaf/90 text-onleaf text-xs font-bold"
          >
            Simpan & Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
