// Vercel Serverless Function adapter for YaadSe's Express API.
// Bundled into api/_server.mjs during `npm run build` and invoked by api/index.mjs.
// Disables in-process node-cron/timers safely; external schedulers call POST /api/cron/tick with CRON_SECRET.

import type { Request, Response } from 'express';
import { createApiApp } from './app.ts';

if (!process.env.DISABLE_CRON) {
  process.env.DISABLE_CRON = 'true';
}

const app = createApiApp();

const SAFE_API_PATH_RE = /^\/api(?:\/[a-zA-Z0-9._\-\/]*)?$/;

function restoreRewrittenApiUrl(req: Request): void {
  const rawUrl = req.url || '/';
  let parsed: URL;
  try {
    parsed = new URL(rawUrl, 'http://localhost');
  } catch {
    return;
  }

  // Only rewrite when invoked via Vercel's api/index rewrite target so callers cannot spoof paths directly.
  const isVercelEntry =
    parsed.pathname === '/api/index' ||
    parsed.pathname === '/api/index.mjs' ||
    parsed.pathname === '/api/index.js';

  if (!isVercelEntry || !parsed.searchParams.has('__yaadse_api_path')) {
    return;
  }

  const candidate = (parsed.searchParams.get('__yaadse_api_path') || '').trim();
  parsed.searchParams.delete('__yaadse_api_path');

  if (
    !candidate ||
    !SAFE_API_PATH_RE.test(candidate) ||
    candidate.includes('..') ||
    candidate.startsWith('//')
  ) {
    return;
  }

  const normalizedPath = candidate.replace(/\/{2,}/g, '/');
  const query = parsed.searchParams.toString();
  req.url = query ? `${normalizedPath}?${query}` : normalizedPath;
}

export default function vercelHandler(req: Request, res: Response): void {
  restoreRewrittenApiUrl(req);
  app(req, res);
}
