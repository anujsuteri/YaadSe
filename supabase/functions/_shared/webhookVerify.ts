// Official Sarvam Samvaad webhook HMAC-SHA256 verification.
// Docs: https://docs.sarvam.ai — headers:
//   Sarvam-Signature: sha256=<hex>
//   Sarvam-Timestamp: <unix seconds>
// Signed payload: `${timestamp}.${rawBody}` using full signing secret (e.g. whsec_...)

import { constantTimeEqual } from './http.ts';

const MAX_SKEW_SECONDS = 300; // 5 minutes replay window

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifySarvamWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  signingSecret: string;
  nowSeconds?: number;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const { rawBody, signatureHeader, timestampHeader, signingSecret } = params;
  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);

  if (!signingSecret) {
    return { ok: false, reason: 'SARVAM_WEBHOOK_SECRET is not configured.' };
  }
  if (!signatureHeader || !timestampHeader) {
    return { ok: false, reason: 'Missing Sarvam-Signature or Sarvam-Timestamp header.' };
  }

  const ts = Number(timestampHeader.trim());
  if (!Number.isFinite(ts) || ts <= 0) {
    return { ok: false, reason: 'Invalid Sarvam-Timestamp header.' };
  }
  if (Math.abs(nowSec - ts) > MAX_SKEW_SECONDS) {
    return { ok: false, reason: 'Webhook timestamp outside 5-minute replay window.' };
  }

  const cleanSig = signatureHeader.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(cleanSig)) {
    return { ok: false, reason: 'Malformed Sarvam-Signature header.' };
  }

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(signingSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signedPayload = `${timestampHeader.trim()}.${rawBody}`;
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(signedPayload));
  const computedHex = bytesToHex(new Uint8Array(mac));

  const valid = constantTimeEqual(enc.encode(computedHex), enc.encode(cleanSig));
  if (!valid) {
    return { ok: false, reason: 'Webhook HMAC signature mismatch.' };
  }

  return { ok: true };
}
