// Webhook verification for Samvaad callbacks:
// 1. Secret token check (query ?token=, X-Webhook-Token header, or Authorization: Bearer)
// 2. Optional Sarvam HMAC-SHA256 verification on raw body bytes (Sarvam-Signature + Sarvam-Timestamp)

import crypto from 'node:crypto';
import { cleanEnv } from './sarvam/config.ts';

const MAX_TIMESTAMP_DRIFT_SECONDS = 300;

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyWebhookToken(params: {
  expectedToken: string;
  queryToken: string | null;
  headerToken: string | null;
  authHeader: string | null;
}): { ok: true } | { ok: false; reason: string } {
  const expected = params.expectedToken.trim();
  if (!expected) {
    return { ok: false, reason: 'Expected webhook token is empty.' };
  }

  let bearerToken: string | null = null;
  if (params.authHeader && /^bearer\s+/i.test(params.authHeader.trim())) {
    bearerToken = params.authHeader.trim().replace(/^bearer\s+/i, '').trim();
  }

  const candidates = [params.queryToken, params.headerToken, bearerToken]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim());

  for (const candidate of candidates) {
    if (timingSafeStringEqual(candidate, expected)) {
      return { ok: true };
    }
  }

  return { ok: false, reason: 'Missing or invalid webhook secret token.' };
}

export function verifySarvamWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  signingSecret: string;
  nowSeconds?: number;
}): { ok: true } | { ok: false; reason: string } {
  const secret = params.signingSecret.trim();
  if (!secret) return { ok: false, reason: 'Signing secret is not configured.' };

  const sigRaw = params.signatureHeader?.trim() || '';
  const tsRaw = params.timestampHeader?.trim() || '';
  if (!sigRaw || !tsRaw) {
    return { ok: false, reason: 'Missing Sarvam-Signature or Sarvam-Timestamp headers.' };
  }

  const tsNum = Number(tsRaw);
  const tsSeconds = tsNum > 1e12 ? Math.floor(tsNum / 1000) : tsNum;
  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(tsSeconds) || Math.abs(nowSec - tsSeconds) > MAX_TIMESTAMP_DRIFT_SECONDS) {
    return { ok: false, reason: 'Webhook timestamp expired or invalid.' };
  }

  const providedHex = sigRaw.replace(/^(?:sha256|v1)=/i, '').trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) {
    return { ok: false, reason: 'Invalid Sarvam-Signature format.' };
  }

  const expectedHex = crypto
    .createHmac('sha256', secret)
    .update(`${tsRaw}.${params.rawBody}`)
    .digest('hex')
    .toLowerCase();

  if (!timingSafeStringEqual(providedHex, expectedHex)) {
    return { ok: false, reason: 'Webhook HMAC signature mismatch.' };
  }

  return { ok: true };
}

export function verifyIncomingWebhook(params: {
  rawBody: string;
  queryToken: string | null;
  headerToken: string | null;
  authHeader: string | null;
  signatureHeader: string | null;
  timestampHeader: string | null;
}): { ok: true; mode: 'token' | 'hmac' | 'token+hmac' } | { ok: false; reason: string } {
  const expectedToken = cleanEnv('WEBHOOK_SECRET_TOKEN');
  const signingSecret = cleanEnv('SARVAM_WEBHOOK_SECRET');

  if (!expectedToken && !signingSecret) {
    return {
      ok: false,
      reason: 'Configure WEBHOOK_SECRET_TOKEN or SARVAM_WEBHOOK_SECRET in server/.env.',
    };
  }

  const tokenOk = expectedToken
    ? verifyWebhookToken({
        expectedToken,
        queryToken: params.queryToken,
        headerToken: params.headerToken,
        authHeader: params.authHeader,
      })
    : null;

  const hmacOk = signingSecret
    ? verifySarvamWebhookSignature({
        rawBody: params.rawBody,
        signatureHeader: params.signatureHeader,
        timestampHeader: params.timestampHeader,
        signingSecret,
      })
    : null;

  if (expectedToken && signingSecret) {
    if (tokenOk?.ok && hmacOk?.ok) return { ok: true, mode: 'token+hmac' };
    if (hmacOk?.ok) return { ok: true, mode: 'hmac' };
    if (tokenOk?.ok && !params.signatureHeader) return { ok: true, mode: 'token' };
    return {
      ok: false,
      reason:
        hmacOk?.ok === false
          ? hmacOk.reason
          : tokenOk?.ok === false
            ? tokenOk.reason
            : 'Unauthorized.',
    };
  }

  if (expectedToken) {
    return tokenOk?.ok
      ? { ok: true, mode: 'token' }
      : { ok: false, reason: tokenOk?.reason || 'Unauthorized.' };
  }

  return hmacOk?.ok
    ? { ok: true, mode: 'hmac' }
    : { ok: false, reason: hmacOk?.reason || 'Unauthorized.' };
}
