import React, { useState } from 'react';
import { BatteryCharging, Check, Copy, Cpu, Plug, Terminal, Usb, X } from 'lucide-react';
import { useSensorSession } from '../context/SensorSessionContext';
import {
  getEsp32SerialSketch,
  getEsp32WifiChargerSketch,
  getEsp32WifiPowerbankSketch,
} from '../utils/arduinoSketches';

interface ArduinoGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ArduinoGuideModal: React.FC<ArduinoGuideModalProps> = ({ isOpen, onClose }) => {
  const { baudRate } = useSensorSession();
  const [tab, setTab] = useState<'wifi_charger' | 'wifi_pb' | 'serial'>('wifi_charger');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const defaultEndpoint =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/sensor`
      : 'http://10.10.0.182:5173/api/sensor';

  const sketchCode =
    tab === 'wifi_charger'
      ? getEsp32WifiChargerSketch(defaultEndpoint)
      : tab === 'wifi_pb'
      ? getEsp32WifiPowerbankSketch(defaultEndpoint)
      : getEsp32SerialSketch(baudRate);

  const fileLabel =
    tab === 'wifi_charger'
      ? 'esp32c3_wifi_charger_pompa.ino'
      : tab === 'wifi_pb'
      ? 'esp32c3_wifi_1powerbank.ino'
      : 'esp32c3_usb_serial.ino';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sketchCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-3xl bg-white dark:bg-[#17171b] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-brand-500/15 text-brand-500 flex items-center justify-center">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                Integrasi ESP32-C3 + 5 Sensor MQ (Arduino IDE)
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                PCB E-NOSE 6 MQ V1.0 · Payload JSON setiap 2 detik · MQ-2, MQ-3, MQ-4, MQ-8, MQ-135
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-2xl p-3.5 bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/70 dark:border-zinc-800">
              <div className="font-bold text-brand-500 mb-1">Mapping Verified PCB E-NOSE 6 MQ</div>
              <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed font-mono">
                S1(MQ-135)→ADS1115(0x48, SDA6/SCL7) · S2(MQ-3)→1 · S3(MQ-8)→0 · S5(MQ-4)→3 · S6(MQ-2)→4 · Relay→10
              </p>
            </div>
            <div className="rounded-2xl p-3.5 bg-sky-500/10 border border-sky-500/25">
              <div className="font-bold text-sky-600 dark:text-sky-300 mb-1">
                {tab === 'wifi_pb' ? 'Mode 1 Powerbank (Anti-Trip)' : 'Endpoint Wi-Fi Lokal Aktif'}
              </div>
              <p className="text-zinc-700 dark:text-zinc-200 leading-relaxed">
                {tab === 'wifi_pb' ? (
                  <>
                    Pompa dikunci <strong>OFF</strong> &amp; daya pancar WiFi diturunkan ke{' '}
                    <code className="font-mono">11 dBm</code> agar 1 Powerbank tetap stabil tanpa
                    mati mendadak saat ambil data di lapangan.
                  </>
                ) : (
                  <>
                    POST JSON ke <code className="font-mono">http://&lt;IP_PC&gt;:5173/api/sensor</code>{' '}
                    tiap 2 detik lalu klik <strong>Connect WiFi / Endpoint</strong> di dashboard.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap rounded-xl bg-zinc-100 dark:bg-zinc-900 p-1 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold">
              <button
                onClick={() => setTab('wifi_charger')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'wifi_charger'
                    ? 'bg-brand-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Plug className="h-3.5 w-3.5" />
                <span>WiFi Charger (Pompa ON)</span>
              </button>
              <button
                onClick={() => setTab('wifi_pb')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'wifi_pb'
                    ? 'bg-emerald-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <BatteryCharging className="h-3.5 w-3.5" />
                <span>WiFi 1 Powerbank</span>
              </button>
              <button
                onClick={() => setTab('serial')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'serial'
                    ? 'bg-brand-600 text-white'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <Usb className="h-3.5 w-3.5" />
                <span>USB Serial</span>
              </button>
            </div>

            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold hover:opacity-90"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Tersalin!' : 'Salin Sketch .ino'}</span>
            </button>
          </div>

          <div className="rounded-2xl bg-[#0c0c0f] border border-zinc-800 overflow-hidden">
            <div className="px-4 py-2 border-b border-zinc-800 flex items-center justify-between text-[11px] text-zinc-400 font-mono">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-brand-400" />
                {fileLabel} · Interval 2000ms
              </span>
              <span>JSON Local Timestamp</span>
            </div>
            <pre className="p-4 text-xs font-mono text-zinc-200 overflow-x-auto leading-relaxed">
              <code>{sketchCode}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
