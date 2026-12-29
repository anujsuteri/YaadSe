// Express server for YaadSe (serves both /api/* and the Vite React app on port 3000).
// - All Sarvam & Samvaad API calls run here using secrets from environment Secrets / server/.env (never VITE_*).
// - All records are stored online in PostgreSQL (Supabase). Zero local data files.
// - Samvaad webhook verifies WEBHOOK_SECRET_TOKEN and/or SARVAM_WEBHOOK_SECRET on raw body bytes.

import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';

// Load server/.env first, then root .env if present (process.env from Secrets takes precedence).
dotenv.config({ path: path.resolve(process.cwd(), 'server', '.env') });
dotenv.config();

import express, { type NextFunction, type Request, type Response } from 'express';
import { isDatabaseConfigured } from './supabase.ts';
import { startDueCallsCron, stopDueCallsCron } from './cron.ts';
import { createRateLimiter } from './security.ts';
import { createWebhookRouter } from './routes/webhooks.ts';
import { createSystemRouter } from './routes/system.ts';
import { createWorkspaceRouter } from './routes/workspace.ts';
import { createCallsRouter } from './routes/calls.ts';
import { createSarvamRouter } from './routes/sarvam.ts';
import { createAuthRouter } from './routes/auth.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security & crawler headers across API & app responses
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  if (
    req.path === '/dashboard' ||
    req.path.startsWith('/dashboard/') ||
    req.path === '/login' ||
    req.path === '/signup' ||
    req.path === '/forgot-password' ||
    req.path === '/reset-password' ||
    req.path.startsWith('/api/')
  ) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  if (IS_PROD) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// 1. Samvaad webhook MUST be mounted before express.json() so HMAC verification uses exact raw bytes.
app.use('/api/webhooks', createWebhookRouter());

// 2. Standard JSON parser for all remaining API routes.
app.use(express.json({ limit: '1mb' }));

// Lightweight per-IP rate limits on outbound/AI/push endpoints (safe under shared NAT at 1,000+ users)
const outboundCallLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 15,
  message: 'Too many call requests from this network. Please wait a minute.',
});
const aiEndpointLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  message: 'Too many AI requests right now. Please wait a moment.',
});
const pushTestLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  message: 'Too many test notifications sent. Please wait a minute.',
});
const authLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 25,
  message: 'Too many account requests from this network. Please wait a minute.',
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/signup', authLimiter);
app.use('/api/auth/magic-link', authLimiter);
app.use('/api/auth/resend-verification', authLimiter);
app.use('/api/auth/exchange-session', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/calls/start', outboundCallLimiter);
app.use('/api/calls/summarize', aiEndpointLimiter);
app.use('/api/calls/search', aiEndpointLimiter);
app.use('/api/sarvam', aiEndpointLimiter);
app.use('/api/push/test', pushTestLimiter);

// 3. Modular API routers (public/per-route-auth routers mounted before catch-all auth routers).
app.use('/api/auth', createAuthRouter());
app.use('/api', createSystemRouter());
app.use('/api/sarvam', createSarvamRouter());
app.use('/api', createWorkspaceRouter());
app.use('/api', createCallsRouter());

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
    // Express middlewareMode has no WebSocket proxy in this environment; disable HMR WS cleanly.
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = 'true';
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    if (process.env.DISABLE_HMR === 'true') {
      // Vite 8's default /@vite/client still opens an HMR WebSocket even with hmr: false, ws: false.
      // Serve a minimal no-WS shim implementing its exact 5 exports so dev preview logs zero WS errors.
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(`
const sheetsMap = new Map();
export class ErrorOverlay extends HTMLElement {}
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return \`\${pathname}?\${queryToInject}\${search ? '&' + search.slice(1) : ''}\${hash || ''}\`;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
`);
      });
    }
    app.get(/^\/google[a-z0-9]+\.html$/, (req, res, next) => {
      const candidate = path.join(process.cwd(), 'public', path.basename(req.path));
      if (fs.existsSync(candidate)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.sendFile(candidate);
      }
      return next();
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
          } else if (filePath.endsWith('sitemap.xml')) {
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          } else if (filePath.endsWith('browserconfig.xml')) {
            res.setHeader('Content-Type', 'application/xml; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (filePath.endsWith('site-index.json')) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          } else if (filePath.endsWith('robots.txt')) {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          } else if (
            filePath.endsWith('llms.txt') ||
            filePath.endsWith('llms-full.txt') ||
            filePath.endsWith('humans.txt') ||
            filePath.endsWith('security.txt')
          ) {
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );
    app.get('/tos', (_req, res) => {
      res.redirect(301, '/terms');
    });
    const KNOWN_PRERENDERED_ROUTES = new Set([
      '/features',
      '/how-it-works',
      '/languages',
      '/demo',
      '/privacy',
      '/terms',
      '/login',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/dashboard',
      '/dashboard/schedule',
      '/dashboard/history',
      '/dashboard/notifications',
      '/dashboard/family',
      '/dashboard/profile',
    ]);
    app.get('*', (req, res) => {
      const normalized = req.path.length > 1 ? req.path.replace(/\/+$/, '') : '/';
      if (normalized === '/') {
        if (fs.existsSync(indexHtml)) return res.sendFile(indexHtml);
        return res.status(503).send('Build not found. Run npm run build first.');
      }
      if (KNOWN_PRERENDERED_ROUTES.has(normalized)) {
        const routeHtml = path.join(distDir, normalized.replace(/^\/+/, ''), 'index.html');
        if (fs.existsSync(routeHtml)) return res.sendFile(routeHtml);
        if (fs.existsSync(indexHtml)) return res.sendFile(indexHtml);
      }
      if (fs.existsSync(indexHtml)) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        return res.status(404).sendFile(indexHtml);
      }
      return res.status(503).send('Build not found. Run npm run build first.');
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[yaadse] Server listening on http://localhost:${PORT}`);
    console.log(
      `[yaadse] Online database configured: ${isDatabaseConfigured() ? 'yes' : 'no (set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)'}`
    );
    startDueCallsCron();
  });

  const shutdown = (signal: string) => {
    console.log(`[yaadse] Received ${signal}, shutting down cleanly...`);
    stopDueCallsCron();
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (reason) => {
    console.error('[yaadse] Unhandled promise rejection:', reason);
  });
}

startServer().catch((err) => {
  console.error('[yaadse] Failed to start server:', err);
  process.exit(1);
});
