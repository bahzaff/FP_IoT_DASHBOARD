import {
  ALL_SESSION_CODES,
  DEFAULT_SOIL_GROUPS,
  getGroupFromSession,
  SensorReadingRow,
  SessionCode,
  SessionLogEntry,
  SoilGroupCode,
  SoilGroupConfig,
} from '../types/sensor';

const DB_NAME = 'aero_mq_soil_db';
const DB_VERSION = 1;
const STORE_READINGS = 'readings';

const LS_LOGBOOK = 'soil_dashboard_logbook_v1';
const LS_GROUPS = 'soil_locations_v2';
const LS_ACTIVE_SESSION = 'soil_dashboard_active_session_v1';
const LS_LOCATION = 'soil_dashboard_location_v1';
const LS_REMOTE_API = 'soil_dashboard_remote_api_v1';

export interface RemoteBackendConfig {
  provider: 'none' | 'supabase' | 'firebase' | 'express';
  endpointUrl: string;
  apiKey: string;
}

export function createInitialLogbook(defaultLocation = 'Lab Tanah / Chamber 1'): SessionLogEntry[] {
  return ALL_SESSION_CODES.map((code, idx) => ({
    sessionNumber: idx + 1,
    code,
    groupCode: getGroupFromSession(code),
    date: '',
    location: defaultLocation,
    startTime: '',
    endTime: '',
    baseline: null,
    purgingDurationSec: 0,
    sampleCount: 0,
    baselineCount: 0,
    notes: '',
    completed: false,
  }));
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_READINGS)) {
        db.createObjectStore(STORE_READINGS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const acquisitionStorage = {
  // ---- IndexedDB: Large Sensor Readings Dataset ----
  async loadAllReadings(): Promise<SensorReadingRow[]> {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_READINGS, 'readonly');
        const store = tx.objectStore(STORE_READINGS);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as SensorReadingRow[]) || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  },

  async saveReading(row: SensorReadingRow): Promise<void> {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_READINGS, 'readwrite');
        tx.objectStore(STORE_READINGS).put(row);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore IDB write error in restricted environments
    }
  },

  async replaceAllReadings(rows: SensorReadingRow[]): Promise<void> {
    try {
      const db = await openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_READINGS, 'readwrite');
        const store = tx.objectStore(STORE_READINGS);
        store.clear();
        for (const r of rows) {
          store.put(r);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore IDB error
    }
  },

  async clearReadingsBySession(sessionCode: SessionCode): Promise<void> {
    try {
      const all = await this.loadAllReadings();
      const filtered = all.filter((r) => r.session_code !== sessionCode);
      await this.replaceAllReadings(filtered);
    } catch {
      // Ignore
    }
  },

  // ---- localStorage: Logbook, Groups & Preferences ----
  loadLogbook(): SessionLogEntry[] {
    const baseTemplate = createInitialLogbook(this.loadDefaultLocation());
    try {
      const raw = window.localStorage.getItem(LS_LOGBOOK);
      if (!raw) return baseTemplate;
      const parsed = JSON.parse(raw) as SessionLogEntry[];
      if (!Array.isArray(parsed)) return baseTemplate;
      // Merge existing saved entries by code so upgrading 12 -> 20 sessions preserves previous recordings
      const savedMap = new Map(parsed.map((item) => [item.code, item]));
      return baseTemplate.map((tpl) => {
        const existing = savedMap.get(tpl.code);
        return existing ? { ...tpl, ...existing, sessionNumber: tpl.sessionNumber } : tpl;
      });
    } catch {
      return baseTemplate;
    }
  },

  saveLogbook(entries: SessionLogEntry[]): void {
    try {
      window.localStorage.setItem(LS_LOGBOOK, JSON.stringify(entries));
    } catch {
      // Ignore quota errors
    }
  },

  loadSoilGroups(): Record<SoilGroupCode, SoilGroupConfig> {
    try {
      const raw = window.localStorage.getItem(LS_GROUPS);
      if (!raw) return DEFAULT_SOIL_GROUPS;
      const parsed = JSON.parse(raw) as Record<SoilGroupCode, SoilGroupConfig>;
      return {
        G0: { ...DEFAULT_SOIL_GROUPS.G0, ...(parsed.G0 || {}) },
        G1: { ...DEFAULT_SOIL_GROUPS.G1, ...(parsed.G1 || {}) },
        G2: { ...DEFAULT_SOIL_GROUPS.G2, ...(parsed.G2 || {}) },
        G3: { ...DEFAULT_SOIL_GROUPS.G3, ...(parsed.G3 || {}) },
      };
    } catch {
      return DEFAULT_SOIL_GROUPS;
    }
  },

  saveSoilGroups(groups: Record<SoilGroupCode, SoilGroupConfig>): void {
    try {
      window.localStorage.setItem(LS_GROUPS, JSON.stringify(groups));
    } catch {
      // Ignore
    }
  },

  loadActiveSession(): SessionCode {
    const saved = window.localStorage.getItem(LS_ACTIVE_SESSION) as SessionCode | null;
    return saved && ALL_SESSION_CODES.includes(saved) ? saved : 'G0_U1';
  },

  saveActiveSession(code: SessionCode): void {
    window.localStorage.setItem(LS_ACTIVE_SESSION, code);
  },

  loadDefaultLocation(): string {
    return window.localStorage.getItem(LS_LOCATION) || 'Lab Tanah / Chamber 1';
  },

  saveDefaultLocation(loc: string): void {
    window.localStorage.setItem(LS_LOCATION, loc);
  },

  loadRemoteConfig(): RemoteBackendConfig {
    try {
      const raw = window.localStorage.getItem(LS_REMOTE_API);
      if (!raw) return { provider: 'none', endpointUrl: '', apiKey: '' };
      return JSON.parse(raw) as RemoteBackendConfig;
    } catch {
      return { provider: 'none', endpointUrl: '', apiKey: '' };
    }
  },

  saveRemoteConfig(cfg: RemoteBackendConfig): void {
    try {
      window.localStorage.setItem(LS_REMOTE_API, JSON.stringify(cfg));
    } catch {
      // Ignore
    }
  },

  // ---- Built-in Neon PostgreSQL Cloud Sync (via /api/db/* middleware) ----
  async fetchNeonState(): Promise<{
    connected: boolean;
    readings: SensorReadingRow[];
    logbook: SessionLogEntry[];
    soilGroups: SoilGroupConfig[];
  }> {
    try {
      const res = await fetch('/api/db/state');
      if (!res.ok) return { connected: false, readings: [], logbook: [], soilGroups: [] };
      const data = (await res.json()) as {
        connected?: boolean;
        readings?: SensorReadingRow[];
        logbook?: SessionLogEntry[];
        soilGroups?: SoilGroupConfig[];
      };
      return {
        connected: Boolean(data.connected),
        readings: Array.isArray(data.readings) ? data.readings : [],
        logbook: Array.isArray(data.logbook) ? data.logbook : [],
        soilGroups: Array.isArray(data.soilGroups) ? data.soilGroups : [],
      };
    } catch {
      return { connected: false, readings: [], logbook: [], soilGroups: [] };
    }
  },

  /** true bila Neon benar-benar menyimpan baris ini. */
  async pushReadingToNeon(row: SensorReadingRow): Promise<boolean> {
    try {
      const res = await fetch('/api/db/reading', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(row),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { ok?: boolean };
      return data.ok === true;
    } catch {
      return false; // Offline: baris tetap di IndexedDB dan dikirim ulang saat sinkron berikutnya
    }
  },

  /** true bila Neon benar-benar menyimpan logbook ini. */
  async pushLogbookToNeon(entries: SessionLogEntry[]): Promise<boolean> {
    try {
      const res = await fetch('/api/db/logbook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entries }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { ok?: boolean };
      return data.ok === true;
    } catch {
      return false;
    }
  },

  async pushGroupsToNeon(groups: Record<SoilGroupCode, SoilGroupConfig>): Promise<void> {
    try {
      await fetch('/api/db/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groups: Object.values(groups) }),
      });
    } catch {
      // Offline fallback remains in localStorage
    }
  },

  async deleteNeonSession(code?: SessionCode, phase?: string, clearAll?: boolean): Promise<void> {
    try {
      const params = new URLSearchParams();
      if (code) params.set('code', code);
      if (phase) params.set('phase', phase);
      if (clearAll) params.set('all', 'true');
      await fetch(`/api/db/session?${params.toString()}`, { method: 'DELETE' });
    } catch {
      // Ignore network errors
    }
  },

  // ---- Backend-Ready API Service (Supabase / Firebase / Express) ----
  async syncSessionToBackend(
    config: RemoteBackendConfig,
    logEntry: SessionLogEntry,
    readings: SensorReadingRow[]
  ): Promise<{ ok: boolean; message: string }> {
    if (config.provider === 'none' || !config.endpointUrl.trim()) {
      return { ok: false, message: 'Backend eksternal belum dikonfigurasi.' };
    }
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (config.apiKey.trim()) {
      if (config.provider === 'supabase') {
        headers['apikey'] = config.apiKey.trim();
        headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
      } else {
        headers['Authorization'] = `Bearer ${config.apiKey.trim()}`;
      }
    }
    const res = await fetch(config.endpointUrl.trim(), {
      method: 'POST',
      headers,
      body: JSON.stringify({ session: logEntry, readings }),
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: gagal sinkronisasi ke ${config.provider}`);
    }
    return { ok: true, message: `Sinkronisasi ${readings.length} baris ke ${config.provider} berhasil.` };
  },
};
