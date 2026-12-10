import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'http';

/**
 * Lightweight built-in HTTP/SSE receiver so ESP32 on Wi-Fi can HTTP POST JSON
 * directly to http://<PC_LAN_IP>:5173/api/sensor every 2 seconds and receive
 * pump/relay control state in the JSON response without a separate backend.
 */
function esp32WifiReceiverPlugin(): Plugin {
  let latestPayload: string | null = null;
  let seq = 0;
  let pumpOn = false;
  const sseClients = new Set<ServerResponse>();

  const readBody = (req: IncomingMessage): Promise<string> =>
    new Promise((resolve) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 65536) req.destroy();
      });
      req.on('end', () => resolve(body.trim()));
    });

  const handleMiddleware = async (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => void
  ) => {
    const url = req.url?.split('?')[0] || '';

    if (
      url === '/api/sensor' ||
      url === '/api/sensor/latest' ||
      url === '/api/sensor/stream' ||
      url === '/api/pump'
    ) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

      if (req.method === 'OPTIONS') {
        res.statusCode = 204;
        res.end();
        return;
      }

      if (url === '/api/pump' && req.method === 'GET') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, pump: pumpOn }));
        return;
      }

      if (url === '/api/pump' && req.method === 'POST') {
        const body = await readBody(req);
        try {
          const parsed = JSON.parse(body || '{}') as { pump?: boolean };
          if (typeof parsed.pump === 'boolean') {
            pumpOn = parsed.pump;
          }
        } catch {
          // ignore malformed body
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, pump: pumpOn }));
        return;
      }

      if (url === '/api/sensor' && req.method === 'POST') {
        const trimmed = await readBody(req);
        if (!trimmed) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Empty JSON body' }));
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
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, seq, pump: pumpOn }));
        return;
      }

      if (url === '/api/sensor/latest' && req.method === 'GET') {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: true, seq, pump: pumpOn, payload: latestPayload }));
        return;
      }

      if (url === '/api/sensor/stream' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
          'Access-Control-Allow-Origin': '*',
        });
        res.write(': connected\n\n');
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }
    }

    next();
  };

  return {
    name: 'esp32-wifi-receiver',
    configureServer(server) {
      server.middlewares.use((req, res, next) => void handleMiddleware(req, res, next));
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => void handleMiddleware(req, res, next));
    },
  };
}

export default defineConfig({
  plugins: [react(), esp32WifiReceiverPlugin()],
  server: {
    port: 5173,
    host: true,
    open: false,
  },
});
