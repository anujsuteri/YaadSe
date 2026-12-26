// Local Express server for YaadSe (serves both /api/* and the Vite React app on port 3000).
// - All Sarvam & Samvaad API calls run here using secrets from Secrets / server/.env (never VITE_*).
// - All records live in gitignored server/data/yaadse-db.json.
// - Samvaad webhook verifies WEBHOOK_SECRET_TOKEN and/or SARVAM_WEBHOOK_SECRET on raw body bytes.

import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';

// Load server/.env first, then root .env if present (process.env from Secrets takes precedence).
dotenv.config({ path: path.resolve(process.cwd(), 'server', '.env') });
dotenv.config();

import express, { type NextFunction, type Request, type Response } from 'express';
import { getDbFilePath } from './store.ts';
import { startDueCallsCron } from './cron.ts';
import { createWebhookRouter } from './routes/webhooks.ts';
import { createSystemRouter } from './routes/system.ts';
import { createWorkspaceRouter } from './routes/workspace.ts';
import { createCallsRouter } from './routes/calls.ts';
import { createSarvamRouter } from './routes/sarvam.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// 1. Samvaad webhook MUST be mounted before express.json() so HMAC verification uses exact raw bytes.
app.use('/api/webhooks', createWebhookRouter());

// 2. Standard JSON parser for all remaining API routes.
app.use(express.json({ limit: '1mb' }));

// 3. Modular API routers.
app.use('/api', createSystemRouter());
app.use('/api', createWorkspaceRouter());
app.use('/api', createCallsRouter());
app.use('/api/sarvam', createSarvamRouter());

// Unknown /api routes return clean JSON 404.
app.use('/api', (_req, res) => {
  res.status(404).json({ ok: false, error: 'API endpoint not found.' });
});

// Clean JSON error handler for malformed JSON bodies or unexpected route errors.
app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status =
    err && typeof err === 'object' && 'status' in err && typeof err.status === 'number'
      ? err.status
      : 500;
  const message =
    status === 400
      ? 'Invalid JSON request body.'
      : 'Unexpected server error handling API request.';
  res.status(status).json({ ok: false, error: message });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Service-Worker-Allowed', '/');
          } else if (filePath.endsWith('.webmanifest')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(503).send('Build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[yaadse] Local server listening on http://localhost:${PORT}`);
    console.log(`[yaadse] Data file: ${getDbFilePath()}`);
    startDueCallsCron();
  });
}

startServer().catch((err) => {
  console.error('[yaadse] Failed to start server:', err);
  process.exit(1);
});
