import React, { useState } from 'react';
import { BatteryCharging, Check, Copy, Plug, Usb, X } from 'lucide-react';
import { useSensorSession } from '../context/SensorSessionContext';
import {
  getEsp32SerialSketch,
  getEsp32WifiChargerSketch,
  getEsp32WifiPowerbankSketch,
} from '../utils/arduinoSketches';
import { INTERVAL_KIRIM_MS } from '../types/sensor';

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
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl bg-panel border border-line overflow-hidden">
        <div className="px-6 py-4 border-b border-line flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-ink">
                Integrasi ESP32-C3 + 5 Sensor MQ (Arduino IDE)
              </h2>
              <p className="text-xs text-muted">
                PCB E-NOSE 6 MQ V1.0, kirim JSON tiap {INTERVAL_KIRIM_MS / 1000} detik dari MQ-2, MQ-3, MQ-4, MQ-8, MQ-135
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-muted hover:bg-inset"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div>
              <div className="font-bold text-ink mb-1">Pemetaan pin PCB E-NOSE 6 MQ</div>
              <p className="text-ink leading-relaxed font-mono">
                S1 MQ-135 ke ADS1115 (0x48, SDA 6, SCL 7)<br />S2 MQ-3 ke GPIO 1, S3 MQ-8 ke GPIO 0<br />S5 MQ-4 ke GPIO 3, S6 MQ-2 ke GPIO 4<br />Relay pompa ke GPIO 10
              </p>
            </div>
            <div className="sm:border-l sm:border-line sm:pl-6">
              <div className="font-bold text-soil mb-1">
                {tab === 'wifi_pb' ? 'Mode 1 Powerbank (Anti-Trip)' : 'Endpoint Wi-Fi Lokal Aktif'}
              </div>
              <p className="text-ink leading-relaxed">
                {tab === 'wifi_pb' ? (
                  <>
                    Pompa dikunci <strong>OFF</strong> &amp; daya pancar WiFi diturunkan ke{' '}
                    <code className="font-mono">11 dBm</code> agar 1 Powerbank tetap stabil tanpa
                    mati mendadak saat ambil data di lapangan.
                  </>
                ) : (
                  <>
                    POST JSON ke <code className="font-mono">http://&lt;IP_PC&gt;:5173/api/sensor</code>{' '}
                    tiap {INTERVAL_KIRIM_MS / 1000} detik lalu klik <strong>Connect WiFi / Endpoint</strong> di dashboard.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap rounded-xl bg-inset p-1 border border-line text-xs font-semibold">
              <button
                onClick={() => setTab('wifi_charger')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'wifi_charger'
                    ? 'bg-leaf text-onleaf'
                    : 'text-ink'
                }`}
              >
                <Plug className="h-3.5 w-3.5" />
                <span>WiFi Charger (Pompa ON)</span>
              </button>
              <button
                onClick={() => setTab('wifi_pb')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'wifi_pb'
                    ? 'bg-leaf text-onleaf'
                    : 'text-ink'
                }`}
              >
                <BatteryCharging className="h-3.5 w-3.5" />
                <span>WiFi 1 Powerbank</span>
              </button>
              <button
                onClick={() => setTab('serial')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors ${
                  tab === 'serial'
                    ? 'bg-leaf text-onleaf'
                    : 'text-ink'
                }`}
              >
                <Usb className="h-3.5 w-3.5" />
                <span>USB Serial</span>
              </button>
            </div>

            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-ink text-panel text-xs font-bold hover:opacity-90"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-leaf" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Tersalin!' : 'Salin sketch .ino'}</span>
            </button>
          </div>

          <div className="rounded-xl bg-inset border border-line overflow-hidden">
            <div className="px-4 py-2 border-b border-line flex items-center justify-between text-[11px] text-muted font-mono">
              <span>{fileLabel}, interval {INTERVAL_KIRIM_MS} ms</span>
              <span>JSON dengan waktu lokal</span>
            </div>
            <pre className="p-4 text-xs font-mono text-ink overflow-x-auto leading-relaxed">
              <code>{sketchCode}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
