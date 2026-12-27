// Zero-dependency RFC 8291 Web Push (aes128gcm) + ES256 VAPID sender for local alerts.

import crypto from 'node:crypto';
import { readDb, updateDb } from './store.ts';
import { getValidatedVapidKeys, validatePushEndpointUrl } from './security.ts';

const PUSH_TIMEOUT_MS = 10_000;
const PUSH_BATCH_CONCURRENCY = 20;

export interface PushNotificationPayload {
  title: string;
  body: string;
  tag: string;
  url: string;
  urgency: 'high' | 'normal';
  kind: 'urgent' | 'problem' | 'no_answer' | 'test';
}

function b64uEncode(buf: Buffer | Uint8Array): string {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function b64uDecode(str: string): Buffer {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(normalized + pad, 'base64');
}

function hkdfExtract(salt: Buffer, ikm: Buffer): Buffer {
  return crypto.createHmac('sha256', salt).update(ikm).digest();
}

function hkdfExpand(prk: Buffer, info: Buffer, length: number): Buffer {
  const hashLen = 32;
  const blocks = Math.ceil(length / hashLen);
  let prev = Buffer.alloc(0);
  const out: Buffer[] = [];
  for (let i = 1; i <= blocks; i++) {
    prev = crypto
      .createHmac('sha256', prk)
      .update(Buffer.concat([prev, info, Buffer.from([i])]))
      .digest();
    out.push(prev);
  }
  return Buffer.concat(out).subarray(0, length);
}

function buildVapidJwt(params: {
  audience: string;
  subject: string;
  publicKeyB64u: string;
  privateKeyB64u: string;
}): string {
  const pubRaw = b64uDecode(params.publicKeyB64u);
  if (pubRaw.length !== 65 || pubRaw[0] !== 0x04) {
    throw new Error('Invalid VAPID_PUBLIC_KEY format (expected 65-byte uncompressed P-256 key).');
  }
  const x = b64uEncode(pubRaw.subarray(1, 33));
  const y = b64uEncode(pubRaw.subarray(33, 65));

  const header = b64uEncode(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = b64uEncode(
    Buffer.from(JSON.stringify({ aud: params.audience, exp, sub: params.subject }))
  );
  const unsigned = `${header}.${payload}`;

  const privateKey = crypto.createPrivateKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x,
      y,
      d: params.privateKeyB64u,
    },
    format: 'jwk',
  });

  const signature = crypto.sign('sha256', Buffer.from(unsigned), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });

  return `${unsigned}.${b64uEncode(signature)}`;
}

function encryptWebPushPayload(params: {
  plaintext: string;
  p256dhB64u: string;
  authB64u: string;
}): Buffer {
  const uaPub = b64uDecode(params.p256dhB64u);
  const authSecret = b64uDecode(params.authB64u);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(undefined, 'uncompressed');
  const sharedSecret = ecdh.computeSecret(uaPub);

  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'utf8'), uaPub, asPub]);
  const prkKey = hkdfExtract(authSecret, sharedSecret);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const salt = crypto.randomBytes(16);
  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);

  const recordPlaintext = Buffer.concat([Buffer.from(params.plaintext, 'utf8'), Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ciphertext = Buffer.concat([cipher.update(recordPlaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096, 0);
  const idlen = Buffer.from([asPub.length]);

  return Buffer.concat([salt, rs, idlen, asPub, ciphertext, tag]);
}

export async function dispatchLocalPushAlerts(params: {
  elderId: string | null;
  payload: PushNotificationPayload;
}): Promise<{ sent: number; failed: number; deactivated: number; skipped?: string }> {
  const vapid = getValidatedVapidKeys();
  const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:alerts@yaadse.local';

  if (!vapid.configured || !vapid.publicKey || !vapid.privateKey) {
    const reason =
      vapid.publicKeyMalformed || vapid.privateKeyMalformed
        ? 'VAPID keys are misconfigured. Store VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY as separate valid base64url secrets and rotate the pair.'
        : 'Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Secrets or server/.env to enable Web Push.';
    return {
      sent: 0,
      failed: 0,
      deactivated: 0,
      skipped: reason,
    };
  }

  const publicKey = vapid.publicKey;
  const privateKey = vapid.privateKey;
  const db = readDb();
  const subs = db.push_subscriptions.filter(
    (s) => s.is_active && (!params.elderId || !s.elder_id || s.elder_id === params.elderId)
  );
  if (subs.length === 0) {
    return {
      sent: 0,
      failed: 0,
      deactivated: 0,
      skipped: 'No subscribed devices yet. Enable alerts in the Family tab first.',
    };
  }

  const jsonBody = JSON.stringify(params.payload);
  let sent = 0;
  let failed = 0;
  let deactivated = 0;
  const statusUpdates: Array<{ id: string; deactivate: boolean; error: string | null }> = [];

  for (let start = 0; start < subs.length; start += PUSH_BATCH_CONCURRENCY) {
    const batch = subs.slice(start, start + PUSH_BATCH_CONCURRENCY);
    await Promise.all(
      batch.map(async (sub) => {
        const endpointCheck = validatePushEndpointUrl(sub.endpoint);
        if (!endpointCheck.ok) {
          deactivated++;
          statusUpdates.push({ id: sub.id, deactivate: true, error: endpointCheck.reason });
          return;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), PUSH_TIMEOUT_MS);
        try {
          const origin = endpointCheck.url.origin;
          const jwt = buildVapidJwt({
            audience: origin,
            subject,
            publicKeyB64u: publicKey,
            privateKeyB64u: privateKey,
          });
          const encrypted = encryptWebPushPayload({
            plaintext: jsonBody,
            p256dhB64u: sub.p256dh,
            authB64u: sub.auth,
          });

          const res = await fetch(endpointCheck.url.toString(), {
            method: 'POST',
            headers: {
              Authorization: `vapid t=${jwt}, k=${publicKey}`,
              'Content-Encoding': 'aes128gcm',
              'Content-Type': 'application/octet-stream',
              TTL: '60',
              Urgency: params.payload.urgency,
            },
            body: new Uint8Array(encrypted),
            signal: controller.signal,
            redirect: 'error',
          });

          if (res.status === 404 || res.status === 410) {
            deactivated++;
            statusUpdates.push({
              id: sub.id,
              deactivate: true,
              error: `Endpoint expired (HTTP ${res.status})`,
            });
          } else if (!res.ok) {
            failed++;
            statusUpdates.push({
              id: sub.id,
              deactivate: false,
              error: `Push HTTP ${res.status}`,
            });
          } else {
            sent++;
          }
        } catch (err) {
          failed++;
          const msg =
            err instanceof Error && err.name === 'AbortError'
              ? 'Push request timed out'
              : err instanceof Error
                ? err.message
                : 'Push delivery failed';
          statusUpdates.push({ id: sub.id, deactivate: false, error: msg.slice(0, 180) });
        } finally {
          clearTimeout(timer);
        }
      })
    );
  }

  if (statusUpdates.length > 0) {
    const updateMap = new Map(statusUpdates.map((u) => [u.id, u]));
    updateDb((draft) => {
      for (const row of draft.push_subscriptions) {
        const upd = updateMap.get(row.id);
        if (!upd) continue;
        if (upd.deactivate) row.is_active = false;
        row.last_error = upd.error;
      }
    });
  }

  return { sent, failed, deactivated };
}
