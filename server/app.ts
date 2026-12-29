// Shared Express API application factory for YaadSe.
// Used by both standalone Node/Vite server (server/index.ts) and Vercel Serverless Function (server/vercel.ts).
// - All secrets stay strictly server-side (never VITE_*).
// - Samvaad webhook MUST stay mounted before express.json() so HMAC verification uses exact raw bytes.

import dotenv from 'dotenv';
import path from 'node:path';

// Load server/.env first, then root .env if present (environment Secrets / Vercel env vars take precedence).
dotenv.config({ path: path.resolve(process.cwd(), 'server', '.env') });
dotenv.config();

import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { createRateLimiter } from './security.ts';
import { createWebhookRouter } from './routes/webhooks.ts';
import { createSystemRouter } from './routes/system.ts';
import { createWorkspaceRouter } from './routes/workspace.ts';
import { createCallsRouter } from './routes/calls.ts';
import { createSarvamRouter } from './routes/sarvam.ts';
import { createAuthRouter } from './routes/auth.ts';

export function createApiApp(): Express {
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';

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
      req.path === '/api' ||
      req.path.startsWith('/api/')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    }
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // 1. Samvaad webhook MUST be mounted before express.json() so HMAC verification uses exact raw bytes.
  app.use('/api/webhooks', createWebhookRouter());

  // 2. Standard JSON parser for all remaining API routes.
  app.use(express.json({ limit: '1mb' }));

  // Lightweight per-IP rate limits on outbound/AI/push/auth endpoints.
  // Note: In serverless environments these limits are best-effort per warm instance.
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
  app.use('/api/auth/demo', authLimiter);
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

  return app;
}
