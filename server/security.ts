// Server-side validation, rate limiting, and secret-hygiene helpers for YaadSe.
// Zero external dependencies; designed for safe, bounded memory usage at 1,000+ users.

import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

// 65-byte uncompressed P-256 public key in unpadded base64url starts with 0x04 -> 'B'
const VAPID_PUBLIC_KEY_PATTERN = /^B[A-Za-z0-9_-]{85,87}$/;
// 32-byte P-256 private scalar in unpadded base64url is 43 chars (42-44 tolerance)
const VAPID_PRIVATE_KEY_PATTERN = /^[A-Za-z0-9_-]{42,44}$/;

// Strict 24-hour clock format (00:00 through 23:59)
const TIME_HHMM_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function cleanRawEnv(name: string): string {
  const raw = process.env[name]?.trim() || '';
  return raw.replace(/^['"]|['"]$/g, '').trim();
}

export interface ValidatedVapidKeys {
  publicKey: string | null;
  privateKey: string | null;
  configured: boolean;
  publicKeyMalformed: boolean;
  privateKeyMalformed: boolean;
}

let cachedAutoVapid: { publicKey: string; privateKey: string } | null = null;

function getAutoVapidFilePath(): string {
  const configuredDb = process.env.DATA_FILE?.trim();
  const dataDir = configuredDb
    ? path.dirname(path.resolve(configuredDb))
    : path.resolve(process.cwd(), 'server', 'data');
  return path.join(dataDir, 'vapid-keys.json');
}

function getOrCreateAutoVapidKeys(): { publicKey: string; privateKey: string } | null {
  if (cachedAutoVapid) return cachedAutoVapid;
  const filePath = getAutoVapidFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
        publicKey?: unknown;
        privateKey?: unknown;
      };
      const pub = typeof parsed.publicKey === 'string' ? parsed.publicKey.trim() : '';
      const priv = typeof parsed.privateKey === 'string' ? parsed.privateKey.trim() : '';
      if (VAPID_PUBLIC_KEY_PATTERN.test(pub) && VAPID_PRIVATE_KEY_PATTERN.test(priv)) {
        cachedAutoVapid = { publicKey: pub, privateKey: priv };
        return cachedAutoVapid;
      }
    }
  } catch {
    // Regenerate below if corrupted/unreadable
  }

  try {
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    const publicKey = ecdh
      .getPublicKey(undefined, 'uncompressed')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');
    const privateKey = ecdh
      .getPrivateKey()
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

    if (!VAPID_PUBLIC_KEY_PATTERN.test(publicKey) || !VAPID_PRIVATE_KEY_PATTERN.test(privateKey)) {
      return null;
    }

    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify({ publicKey, privateKey }, null, 2), {
      encoding: 'utf8',
      mode: 0o600,
    });
    fs.renameSync(tmpPath, filePath);
    cachedAutoVapid = { publicKey, privateKey };
    return cachedAutoVapid;
  } catch {
    return null;
  }
}

let loggedVapidFallbackWarning = false;

/**
 * Strictly validates VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY before exposing the
 * public key via /api/status or signing Web Push JWTs. When env vars are absent,
 * partial, or contain invalid placeholder values, falls back cleanly to an
 * auto-generated P-256 keypair stored in gitignored server/data/vapid-keys.json
 * so browser push alerts work out of the box.
 */
export function getValidatedVapidKeys(): ValidatedVapidKeys {
  const rawPub = cleanRawEnv('VAPID_PUBLIC_KEY');
  const rawPriv = cleanRawEnv('VAPID_PRIVATE_KEY');

  const publicValid = rawPub.length > 0 && VAPID_PUBLIC_KEY_PATTERN.test(rawPub);
  const privateValid = rawPriv.length > 0 && VAPID_PRIVATE_KEY_PATTERN.test(rawPriv);

  if (publicValid && privateValid) {
    return {
      publicKey: rawPub,
      privateKey: rawPriv,
      configured: true,
      publicKeyMalformed: false,
      privateKeyMalformed: false,
    };
  }

  const envHadInvalidValue = rawPub.length > 0 || rawPriv.length > 0;
  const autoKeys = getOrCreateAutoVapidKeys();
  if (autoKeys) {
    if (envHadInvalidValue && !loggedVapidFallbackWarning) {
      loggedVapidFallbackWarning = true;
      console.warn(
        '[YaadSe] Configured push alert keys were incomplete or invalid; using auto-generated local P-256 keys from server/data/vapid-keys.json.'
      );
    }
    return {
      publicKey: autoKeys.publicKey,
      privateKey: autoKeys.privateKey,
      configured: true,
      publicKeyMalformed: false,
      privateKeyMalformed: false,
    };
  }

  return {
    publicKey: null,
    privateKey: null,
    configured: false,
    publicKeyMalformed: rawPub.length > 0 && !publicValid,
    privateKeyMalformed: rawPriv.length > 0 && !privateValid,
  };
}

export function isValidTimeHHMM(value: string): boolean {
  return TIME_HHMM_PATTERN.test(value.trim());
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // ULA
  if (lower.startsWith('fe80:')) return true; // link-local
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateOrReservedIpv4(mapped);
  }
  return false;
}

/**
 * Validates that a Web Push subscription endpoint uses HTTPS and does not
 * point to loopback, private, link-local, or cloud-metadata hosts.
 */
export function validatePushEndpointUrl(endpoint: string): { ok: true; url: URL } | { ok: false; reason: string } {
  const trimmed = endpoint.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, reason: 'Push endpoint URL is missing or too long.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Push endpoint must be a valid URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: 'Push endpoint must use HTTPS.' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Push endpoint must not include embedded credentials.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) {
    return { ok: false, reason: 'Push endpoint hostname is missing.' };
  }
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { ok: false, reason: 'Push endpoint host is not allowed.' };
  }

  const ipType = net.isIP(host);
  if (ipType === 4 && isPrivateOrReservedIpv4(host)) {
    return { ok: false, reason: 'Push endpoint cannot target private or loopback IP addresses.' };
  }
  if (ipType === 6 && isPrivateOrReservedIpv6(host)) {
    return { ok: false, reason: 'Push endpoint cannot target private or loopback IPv6 addresses.' };
  }

  return { ok: true, url: parsed };
}

/**
 * Caps stored webhook payloads so repeated large payloads cannot bloat the JSON database.
 */
export function trimWebhookPayload(
  payload: Record<string, unknown>,
  maxSerializedBytes = 8192
): Record<string, unknown> {
  try {
    const serialized = JSON.stringify(payload);
    if (serialized.length <= maxSerializedBytes) {
      return payload;
    }
    const summary: Record<string, unknown> = {
      _truncated: true,
      _original_bytes: serialized.length,
    };
    const keepKeys = [
      'event',
      'event_type',
      'attempt_id',
      'interaction_id',
      'connectivity_status',
      'completion_status',
      'call_status',
      'status',
      'duration_seconds',
      'duration',
      'app_id',
      'metadata',
    ];
    for (const key of keepKeys) {
      if (key in payload) summary[key] = payload[key];
    }
    return summary;
  } catch {
    return { _truncated: true };
  }
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  maxEntries?: number;
  message?: string;
}

/**
 * Lightweight fixed-window per-IP rate limiter with bounded memory cleanup.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const {
    windowMs,
    max,
    maxEntries = 10_000,
    message = 'Too many requests. Please wait a moment and try again.',
  } = options;
  const buckets = new Map<string, RateBucket>();
  let lastSweepAt = Date.now();

  function sweep(now: number): void {
    if (buckets.size < maxEntries && now - lastSweepAt < windowMs) return;
    lastSweepAt = now;
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
    // If still above cap under distributed spike, evict oldest inserted keys
    if (buckets.size > maxEntries) {
      const dropCount = buckets.size - maxEntries;
      let dropped = 0;
      for (const key of buckets.keys()) {
        buckets.delete(key);
        dropped++;
        if (dropped >= dropCount) break;
      }
    }
  }

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    sweep(now);

    const ip = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 100);
    const existing = buckets.get(ip);

    if (!existing || existing.resetAt <= now) {
      buckets.set(ip, { count: 1, resetAt: now + windowMs });
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - 1)));
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, max - existing.count);
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (existing.count > max) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        ok: false,
        error: 'rate_limited',
        message,
        retry_after_seconds: retryAfterSec,
      });
      return;
    }

    next();
  };
}
