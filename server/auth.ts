// Server-side Supabase Auth helpers, session verification, and cookie/CSRF utilities.
// Keeps all database & auth credentials strictly on the server (zero VITE_* exposure).

import type { NextFunction, Request, Response } from 'express';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  DatabaseNotConfiguredError,
  getDatabaseConfigErrorMessage,
  getSupabaseClient,
  getSupabaseConfig,
} from './supabase.ts';
import { isDemoEmail, isDemoUser } from './demoAccount.ts';

export interface AuthUserProfile {
  id: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  phone: string;
  preferredLanguage: string;
  timezone: string;
  isAdmin: boolean;
  isDemo: boolean;
  createdAt: string;
  lastSignInAt: string | null;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthUserProfile;
  authToken?: string;
}

export const REFRESH_COOKIE_NAME = 'yaadse_rt';
const REFRESH_COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 30; // 30 days

function cleanEnv(name: string): string {
  const raw = process.env[name]?.trim() || '';
  return raw.replace(/^['"]|['"]$/g, '').trim();
}

export function getAuthAnonKey(): string {
  // Prefer explicit SUPABASE_ANON_KEY when set; otherwise fall back to SUPABASE_SERVICE_ROLE_KEY
  // ONLY for server-side auth calls inside this Express backend (never exposed to clients).
  return cleanEnv('SUPABASE_ANON_KEY') || cleanEnv('SUPABASE_SERVICE_ROLE_KEY');
}

/**
 * Ephemeral per-request Supabase auth client (no shared mutable session state across concurrent users).
 */
export function createEphemeralAuthClient(): SupabaseClient {
  const cfg = getSupabaseConfig();
  if (!cfg.configured) {
    throw new DatabaseNotConfiguredError(getDatabaseConfigErrorMessage(cfg));
  }
  const key = getAuthAnonKey();
  return createClient(cfg.url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });
}

export function isAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  // Demo/hackathon test account must never gain admin privileges even if misconfigured.
  if (isDemoEmail(normalized)) return false;
  const adminList = cleanEnv('ADMIN_EMAIL')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (adminList.length === 0) return false;
  return adminList.includes(normalized);
}

export function toAuthUserProfile(user: User): AuthUserProfile {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    typeof meta.full_name === 'string' && meta.full_name.trim()
      ? meta.full_name.trim().slice(0, 100)
      : (user.email ?? '').split('@')[0] || 'Family member';
  const phone = typeof meta.phone_e164 === 'string' ? meta.phone_e164.trim() : '';
  const preferredLanguage =
    typeof meta.preferred_language === 'string' && meta.preferred_language.trim()
      ? meta.preferred_language.trim().slice(0, 40)
      : 'Hindi';
  const timezone =
    typeof meta.timezone === 'string' && meta.timezone.trim()
      ? meta.timezone.trim().slice(0, 64)
      : 'Asia/Kolkata';
  const email = (user.email ?? '').trim().toLowerCase();
  const demo = isDemoUser(user);

  return {
    id: user.id,
    email,
    emailVerified: Boolean(user.email_confirmed_at),
    fullName,
    phone,
    preferredLanguage,
    timezone,
    isAdmin: !demo && email ? isAdminEmail(email) : false,
    isDemo: demo,
    createdAt: user.created_at,
    lastSignInAt: user.last_sign_in_at ?? null,
  };
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function getRefreshTokenFromCookie(req: Request): string | null {
  const cookies = parseCookieHeader(req.headers.cookie);
  const token = cookies[REFRESH_COOKIE_NAME];
  return token && token.length >= 10 ? token : null;
}

export function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = typeof req.headers['x-forwarded-proto'] === 'string'
    ? req.headers['x-forwarded-proto'].split(',')[0].trim().toLowerCase()
    : '';
  return proto === 'https';
}

export function setRefreshCookie(
  req: Request,
  res: Response,
  refreshToken: string,
  options?: { remember?: boolean }
): void {
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
    'Path=/api/auth',
    'HttpOnly',
  ];
  if (options?.remember !== false) {
    parts.push(`Max-Age=${REFRESH_COOKIE_MAX_AGE_SEC}`);
  }
  if (isSecureRequest(req)) {
    // Required for cross-site iframe preview environments as well as HTTPS production.
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearRefreshCookie(req: Request, res: Response): void {
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'Path=/api/auth',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

/**
 * Verifies Origin matches Host/X-Forwarded-Host on cookie-authenticated mutations
 * to block cross-site request forgery.
 */
export function verifySameOriginForCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      const forwardedHost =
        typeof req.headers['x-forwarded-host'] === 'string'
          ? req.headers['x-forwarded-host'].split(',')[0].trim().toLowerCase()
          : '';
      const hostHeader = typeof req.headers.host === 'string' ? req.headers.host.trim().toLowerCase() : '';
      const expectedHost = forwardedHost || hostHeader;
      if (!expectedHost) return false;
      return parsedOrigin.host.toLowerCase() === expectedHost;
    } catch {
      return false;
    }
  }

  return typeof req.headers['x-requested-with'] === 'string' && Boolean(req.headers['x-requested-with'].trim());
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 10 ? token : null;
}

const VALID_HOST_PATTERN = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

export function getPublicAppOrigin(req: Request): string {
  const envOrigin = cleanEnv('APP_URL') || cleanEnv('PUBLIC_APP_URL');
  if (envOrigin) {
    try {
      return new URL(envOrigin).origin;
    } catch {
      // fall through to validated request headers
    }
  }
  const forwardedHost =
    typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host'].split(',')[0].trim()
      : '';
  const rawHost = forwardedHost || (typeof req.headers.host === 'string' ? req.headers.host.trim() : '');
  const safeHost = VALID_HOST_PATTERN.test(rawHost) ? rawHost : 'localhost:3000';
  const proto = isSecureRequest(req) ? 'https' : 'http';
  return `${proto}://${safeHost}`;
}

export async function verifyAccessToken(token: string): Promise<AuthUserProfile | null> {
  try {
    const admin = getSupabaseClient();
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data?.user) return null;
    return toAuthUserProfile(data.user);
  } catch {
    return null;
  }
}

/**
 * Middleware: requires a valid server-verified Bearer access token.
 */
export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);

  const cfg = getSupabaseConfig();
  if (!cfg.configured) {
    res.status(503).json({
      ok: false,
      code: 'database_not_configured',
      error: getDatabaseConfigErrorMessage(cfg),
    });
    return;
  }

  if (!token) {
    res.status(401).json({
      ok: false,
      code: 'unauthorized',
      error: 'Please sign in to continue.',
    });
    return;
  }

  const user = await verifyAccessToken(token);
  if (!user) {
    res.status(401).json({
      ok: false,
      code: 'session_expired',
      error: 'Your session has expired. Please sign in again.',
    });
    return;
  }

  req.authUser = user;
  req.authToken = token;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser) {
    res.status(401).json({
      ok: false,
      code: 'unauthorized',
      error: 'Please sign in to continue.',
    });
    return;
  }
  if (!req.authUser.isAdmin) {
    res.status(403).json({
      ok: false,
      code: 'forbidden',
      error: 'Administrator access is required for this setting.',
    });
    return;
  }
  next();
}
