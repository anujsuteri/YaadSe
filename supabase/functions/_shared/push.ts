// Standards-compliant Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID ES256)
// Built on native Web Crypto API — zero external Node polyfills required.
//
// Required Supabase secrets for Stage C:
//   VAPID_PUBLIC_KEY=<base64url uncompressed 65-byte P-256 public key>
//   VAPID_PRIVATE_KEY=<base64url 32-byte P-256 private scalar 'd'>
//   VAPID_SUBJECT=mailto:you@example.com

import { adminRest } from './http.ts';

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
  urgency?: 'high' | 'normal';
  kind?: 'urgent' | 'problem' | 'no_answer' | 'test';
}

export interface StoredPushSub {
  id: string;
  owner_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const bin = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

async function hmacSha256(keyBytes: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, data);
  return new Uint8Array(sig);
}

export async function createVapidJwt(params: {
  audience: string;
  subject: string;
  publicKeyB64Url: string;
  privateKeyB64Url: string;
  expSeconds?: number;
}): Promise<string> {
  const pubBytes = base64UrlToBytes(params.publicKeyB64Url);
  if (pubBytes.length !== 65 || pubBytes[0] !== 0x04) {
    throw new Error('VAPID_PUBLIC_KEY must be a 65-byte uncompressed P-256 point.');
  }
  const x = bytesToBase64Url(pubBytes.slice(1, 33));
  const y = bytesToBase64Url(pubBytes.slice(33, 65));

  const privateKey = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x,
      y,
      d: params.privateKeyB64Url,
      ext: true,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const enc = new TextEncoder();
  const headerB64 = bytesToBase64Url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = params.expSeconds ?? Math.floor(Date.now() / 1000) + 12 * 3600;
  const payloadB64 = bytesToBase64Url(
    enc.encode(JSON.stringify({ aud: params.audience, exp, sub: params.subject }))
  );
  const unsigned = `${headerB64}.${payloadB64}`;
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    enc.encode(unsigned)
  );
  return `${unsigned}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export async function encryptWebPushAes128Gcm(params: {
  payload: Uint8Array;
  subscriberP256dhB64Url: string;
  subscriberAuthB64Url: string;
  saltBytes?: Uint8Array;
}): Promise<Uint8Array> {
  const uaPublic = base64UrlToBytes(params.subscriberP256dhB64Url);
  const authSecret = base64UrlToBytes(params.subscriberAuthB64Url);
  const salt = params.saltBytes ?? crypto.getRandomValues(new Uint8Array(16));

  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublic,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );

  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey },
    ephemeral.privateKey,
    256
  );
  const sharedSecret = new Uint8Array(sharedBits);

  const enc = new TextEncoder();
  const keyInfo = concatBytes(enc.encode('WebPush: info\0'), uaPublic, asPublic);
  const prkKey = await hmacSha256(authSecret, sharedSecret);
  const ikm = await hmacSha256(prkKey, concatBytes(keyInfo, new Uint8Array([0x01])));

  const prk = await hmacSha256(salt, ikm);
  const cekFull = await hmacSha256(
    prk,
    concatBytes(enc.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([0x01]))
  );
  const cek = cekFull.slice(0, 16);
  const nonceFull = await hmacSha256(
    prk,
    concatBytes(enc.encode('Content-Encoding: nonce\0'), new Uint8Array([0x01]))
  );
  const nonce = nonceFull.slice(0, 12);

  const plaintextRecord = concatBytes(params.payload, new Uint8Array([0x02]));
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintextRecord)
  );

  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const idlen = new Uint8Array([asPublic.length]);

  return concatBytes(salt, rs, idlen, asPublic, ciphertext);
}

export function isPushEndpointAllowed(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    // Standard browser push service hostnames + block loopback/private targets
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1') return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function sendWebPushToSubscription(
  sub: StoredPushSub,
  payload: PushPayload
): Promise<{ ok: boolean; status: number; deactivate: boolean; error?: string }> {
  const pub = Deno.env.get('VAPID_PUBLIC_KEY')?.trim() || '';
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')?.trim() || '';
  const subject = Deno.env.get('VAPID_SUBJECT')?.trim() || 'mailto:alerts@yaadse.app';

  if (!pub || !priv) {
    return { ok: false, status: 503, deactivate: false, error: 'VAPID keys not configured.' };
  }
  if (!isPushEndpointAllowed(sub.endpoint)) {
    return { ok: false, status: 400, deactivate: true, error: 'Invalid push endpoint URL.' };
  }

  try {
    const audience = new URL(sub.endpoint).origin;
    const jwt = await createVapidJwt({
      audience,
      subject,
      publicKeyB64Url: pub,
      privateKeyB64Url: priv,
    });
    const body = await encryptWebPushAes128Gcm({
      payload: new TextEncoder().encode(JSON.stringify(payload)),
      subscriberP256dhB64Url: sub.p256dh,
      subscriberAuthB64Url: sub.auth,
    });

    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${jwt}, k=${pub}`,
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: payload.kind === 'urgent' ? '3600' : '900',
        Urgency: payload.urgency ?? 'high',
      },
      body,
    });

    if (res.status === 404 || res.status === 410) {
      return { ok: false, status: res.status, deactivate: true, error: `Subscription expired (${res.status}).` };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, deactivate: false, error: `Push service HTTP ${res.status}` };
    }
    return { ok: true, status: res.status, deactivate: false };
  } catch {
    return { ok: false, status: 502, deactivate: false, error: 'Network error sending push.' };
  }
}

export async function dispatchPushAlertsForOwner(params: {
  ownerId: string;
  elderId?: string | null;
  payload: PushPayload;
}): Promise<{ sent: number; failed: number; deactivated: number; skipped?: string }> {
  const pub = Deno.env.get('VAPID_PUBLIC_KEY')?.trim();
  const priv = Deno.env.get('VAPID_PRIVATE_KEY')?.trim();
  if (!pub || !priv) {
    return { sent: 0, failed: 0, deactivated: 0, skipped: 'VAPID keys not configured.' };
  }

  const query = new URLSearchParams({
    select: 'id,owner_id,endpoint,p256dh,auth',
    owner_id: `eq.${params.ownerId}`,
    is_active: 'eq.true',
  });
  if (params.elderId) {
    query.set('or', `(elder_id.is.null,elder_id.eq.${params.elderId})`);
  }

  const res = await adminRest(`push_subscriptions?${query.toString()}`, { method: 'GET' });
  if (!res.ok) {
    return { sent: 0, failed: 0, deactivated: 0, skipped: 'Could not load push subscriptions.' };
  }
  const subs = (await res.json()) as StoredPushSub[];
  let sent = 0;
  let failed = 0;
  let deactivated = 0;

  for (const sub of subs) {
    const outcome = await sendWebPushToSubscription(sub, params.payload);
    if (outcome.ok) {
      sent++;
    } else {
      failed++;
      if (outcome.deactivate) {
        deactivated++;
      }
      await adminRest(`push_subscriptions?id=eq.${encodeURIComponent(sub.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          is_active: !outcome.deactivate,
          last_error: outcome.error ?? null,
        }),
      });
    }
  }

  return { sent, failed, deactivated };
}
