import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'http';
import {
  createNeonClient,
  DbSensorReading,
  DbSessionLogEntry,
  DbSoilGroup,
} from './server/neonDb';

/**
 * Built-in HTTP/SSE receiver for ESP32 Wi-Fi + Neon PostgreSQL API middleware.
 * - ESP32 POSTs JSON to /api/sensor every 2s and receives {"pump": true/false}
 * - React frontend syncs sensor_readings, session_logbook, and soil_groups with Neon DB
 */
function esp32AndNeonPlugin(databaseUrl: string): Plugin {
  let latestPayload: string | null = null;
  let seq = 0;
  let pumpOn = false;
  const sseClients = new Set<ServerResponse>();
  const db = databaseUrl ? createNeonClient(databaseUrl) : null;

  const readBody = (req: IncomingMessage): Promise<string> =>
    new Promise((resolve) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 2 * 1024 * 1024) req.destroy();
      });
      req.on('end', () => resolve(body.trim()));
    });

  const sendJson = (res: ServerResponse, status: number, data: unknown) => {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(data));
  };

  const handleMiddleware = async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ) => {
    const rawUrl = req.url || '';
    const [pathname, queryStr] = rawUrl.split('?');

    if (pathname.startsWith('/api/')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      // ---- Pump / Relay Endpoints ----
      if (pathname === '/api/pump' && req.method === 'GET') {
        sendJson(res, 200, { ok: true, pump: pumpOn });
        return;
      }

      if (pathname === '/api/pump' && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const parsed = JSON.parse(body || '{}') as { pump?: boolean };
          if (typeof parsed.pump === 'boolean') pumpOn = parsed.pump;
        } catch {
          // ignore
        }
        sendJson(res, 200, { ok: true, pump: pumpOn });
        return;
      }

      // ---- ESP32 Sensor Stream Endpoints ----
      if (pathname === '/api/sensor' && req.method === 'POST') {
        const trimmed = await readBody(req);
        if (!trimmed) {
          sendJson(res, 400, { ok: false, error: 'Empty JSON body' });
          return;
        }
        latestPayload = trimmed;
        seq += 1;
        const eventData = `id: ${seq}\ndata: ${trimmed.replace(/\r?\n/g, ' ')}\n\n`;
        for (const client of sseClients) {
          try {
            client.write(eventData);
          } catch {
            sseClients.delete(client);
          }
        }
        sendJson(res, 200, { ok: true, seq, pump: pumpOn });
        return;
      }

      if (pathname === '/api/sensor/latest' && req.method === 'GET') {
        sendJson(res, 200, { ok: true, seq, pump: pumpOn, payload: latestPayload });
        return;
      }

      if (pathname === '/api/sensor/stream' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'Access-Control-Allow-Origin': '*',
        });
        res.write(': connected\n\n');
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      // ---- Neon PostgreSQL Persistence Endpoints ----
      if (pathname.startsWith('/api/db/')) {
        if (!db) {
          sendJson(res, 200, { ok: false, connected: false, reason: 'DATABASE_URL belum diatur di .env' });
          return;
        }

        try {
          if (pathname === '/api/db/state' && req.method === 'GET') {
            const state = await db.fetchFullState();
            sendJson(res, 200, { ok: true, connected: true, ...state });
            return;
          }

          if (pathname === '/api/db/reading' && req.method === 'POST') {
            const body = await readBody(req);
            const row = JSON.parse(body) as DbSensorReading;
            await db.insertReading(row);
            sendJson(res, 200, { ok: true });
            return;
          }

          if (pathname === '/api/db/logbook' && req.method === 'POST') {
            const body = await readBody(req);
            const payload = JSON.parse(body) as { entries?: DbSessionLogEntry[] };
            if (Array.isArray(payload.entries) && payload.entries.length > 0) {
              await db.upsertLogbookEntries(payload.entries);
            }
            sendJson(res, 200, { ok: true });
            return;
          }

          if (pathname === '/api/db/groups' && req.method === 'POST') {
            const body = await readBody(req);
            const payload = JSON.parse(body) as { groups?: DbSoilGroup[] };
            if (Array.isArray(payload.groups) && payload.groups.length > 0) {
              await db.upsertSoilGroups(payload.groups);
            }
            sendJson(res, 200, { ok: true });
            return;
          }

          if (pathname === '/api/db/session' && req.method === 'DELETE') {
            const params = new URLSearchParams(queryStr || '');
            const code = params.get('code') || undefined;
            const phase = params.get('phase') || undefined;
            const all = params.get('all') === 'true';
            await db.deleteSessionData(code, phase, all);
            sendJson(res, 200, { ok: true });
            return;
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Neon DB error';
          console.error('[Neon DB Error]', message);
          sendJson(res, 500, { ok: false, connected: false, error: message });
          return;
        }
      }
    }

    next();
  };

  return {
    name: 'esp32-and-neon-middleware',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handleMiddleware(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handleMiddleware(req, res, next));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const databaseUrl = env.DATABASE_URL_POOLED || env.DATABASE_URL || '';

  return {
    plugins: [react(), esp32AndNeonPlugin(databaseUrl)],
    server: {
      port: 5173,
      host: true,
      open: false,
    },
  };
});
