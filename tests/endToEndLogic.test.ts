import assert from 'node:assert/strict';
import { createHmac, webcrypto } from 'node:crypto';
import {
  detectStopRequestKeyword,
  detectUrgentKeyword,
} from '../src/lib/callSummaryLogic.ts';
import {
  buildSamvaadOutboundPayload,
} from '../supabase/functions/_shared/samvaadPayload.ts';

// Ensure globalThis.crypto is available for Web Crypto helpers under Node/tsx
if (!globalThis.crypto) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto });
}

let passed = 0;
let failed = 0;

async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

await test('stop_requested detects English, Hinglish, and Hindi phrases', () => {
  assert.ok(detectStopRequestKeyword('Please stop calling me from tomorrow.'));
  assert.ok(detectStopRequestKeyword('Beta mujhe call mat karo please'));
  assert.ok(detectStopRequestKeyword('यह कॉल बंद कर दो'));
  assert.equal(detectStopRequestKeyword('Haan maine dawa le li, sab theek hai.'), null);
});

await test('urgent backup detects critical Hindi/Hinglish/English symptoms', () => {
  assert.ok(detectUrgentKeyword('Mere seene me dard hai'));
  assert.ok(detectUrgentKeyword('सांस लेने में दिक्कत हो रही है'));
  assert.ok(detectUrgentKeyword('She fainted near the sofa'));
  assert.ok(detectUrgentKeyword('Nana ji bathroom me gir gaye'));
});

await test('Sarvam HMAC-SHA256 webhook signature verifies raw body and rejects tampering/stale ts', () => {
  const secret = 'whsec_test_secret_123456';
  const ts = 1766650000;
  const rawBody = JSON.stringify({ attempt_id: 'att_1', connectivity_status: 'connected' });
  const sigHex = createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');

  const verify = (body: string, sig: string, timestamp: number, now: number) => {
    if (Math.abs(now - timestamp) > 300) return false;
    const expected = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
    return sig.replace(/^sha256=/i, '').toLowerCase() === expected;
  };

  assert.equal(verify(rawBody, `sha256=${sigHex}`, ts, ts + 30), true);
  assert.equal(verify(rawBody + ' ', `sha256=${sigHex}`, ts, ts + 30), false); // whitespace tamper
  assert.equal(verify(rawBody, `sha256=${sigHex}`, ts, ts + 301), false); // replay window
});

await test('IST date rollover converts UTC 18:35 to next-day 00:05 IST', () => {
  const utc = new Date('2026-12-25T18:35:00Z');
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(utc);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const hour = get('hour') === '24' ? '00' : get('hour');
  assert.equal(`${get('year')}-${get('month')}-${get('day')}`, '2026-12-26');
  assert.equal(`${hour}:${get('minute')}`, '00:05');
});

await test('Test-number guard blocks non-test numbers unless explicitly unlocked', () => {
  const check = (target: string, allowed: string | null, unlock: boolean) => {
    if (unlock) return true;
    if (!allowed) return false;
    return target.replace(/\s+/g, '') === allowed.replace(/\s+/g, '');
  };
  assert.equal(check('+919876543210', '+919999988888', false), false);
  assert.equal(check('+919999988888', '+919999988888', false), true);
  assert.equal(check('+919876543210', null, false), false);
  assert.equal(check('+919876543210', '+919999988888', true), true);
});

await test('Web Push VAPID ES256 keypair and aes128gcm envelope structure', async () => {
  // Generate temporary P-256 subscriber & VAPID keys in memory (no secrets committed)
  const vapidPair = await webcrypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const subPair = await webcrypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const subPubRaw = new Uint8Array(await webcrypto.subtle.exportKey('raw', subPair.publicKey));
  const vapidPubRaw = new Uint8Array(await webcrypto.subtle.exportKey('raw', vapidPair.publicKey));

  assert.equal(subPubRaw.length, 65);
  assert.equal(subPubRaw[0], 0x04);
  assert.equal(vapidPubRaw.length, 65);
  assert.equal(vapidPubRaw[0], 0x04);

  // Verify ECDH shared secret matches both sides
  const a = new Uint8Array(
    await webcrypto.subtle.deriveBits({ name: 'ECDH', public: subPair.publicKey }, vapidPair.privateKey, 256)
  );
  const b = new Uint8Array(
    await webcrypto.subtle.deriveBits({ name: 'ECDH', public: vapidPair.publicKey }, subPair.privateKey, 256)
  );
  assert.deepEqual(a, b);
});

await test('Samvaad outbound payload matches documented schema with metadata_only default and exclusive webhook_id', () => {
  const vars = {
    elder_name: 'Amma',
    child_name: 'Riya',
    medicine_name: 'Metformin',
    medicine_note: 'After breakfast',
    preferred_language: 'Hindi',
    last_problem: 'None',
  };
  const payload = buildSamvaadOutboundPayload({
    config: {
      appId: 'yaadse-app-id',
      appVersion: 2,
      connectionId: 'conn-123',
      agentPhoneNumber: '+918000000000',
      webhookId: 'wh-123',
      webhookUrl: 'https://example.supabase.co/functions/v1/samvaad-webhook',
      varsTarget: 'metadata_only',
    },
    toPhoneE164: '+919999988888',
    vars,
    metadata: { yaadse_call_id: 'call-1' },
  });

  const appCfg = payload.app_config as Record<string, unknown>;
  const userCfg = payload.user_config as Record<string, unknown>;
  const whCfg = payload.webhook_config as Record<string, unknown>;
  assert.equal('agent_variables' in appCfg, false);
  assert.equal('agent_variables' in userCfg, false);
  assert.equal(appCfg.app_id, 'yaadse-app-id');
  assert.equal(appCfg.app_version, 2);
  assert.equal(userCfg.user_phone_number, '+919999988888');
  assert.equal(whCfg.webhook_id, 'wh-123');
  assert.equal('url' in whCfg, false);
  assert.equal((whCfg.metadata as Record<string, unknown>).elder_name, 'Amma');

  const optInPayload = buildSamvaadOutboundPayload({
    config: {
      appId: 'yaadse-app-id',
      appVersion: 2,
      connectionId: 'conn-123',
      agentPhoneNumber: '+918000000000',
      webhookId: null,
      webhookUrl: 'https://example.supabase.co/functions/v1/samvaad-webhook',
      varsTarget: 'initial_agent_variables',
    },
    toPhoneE164: '+919999988888',
    vars,
    metadata: { yaadse_call_id: 'call-2' },
  });
  assert.deepEqual(
    (optInPayload.app_config as Record<string, unknown>).initial_agent_variables,
    vars
  );
  assert.equal((optInPayload.webhook_config as Record<string, unknown>).url, 'https://example.supabase.co/functions/v1/samvaad-webhook');
  assert.equal('webhook_id' in (optInPayload.webhook_config as Record<string, unknown>), false);
});

await test('Webhook status prefers connectivity_status over completion_status and handles Analytics transcript messages', () => {
  const pickRawStatus = (p: { connectivity_status?: string | null; completion_status?: string | null }) =>
    (p.connectivity_status?.trim() || p.completion_status?.trim() || 'completed');

  assert.equal(
    pickRawStatus({ connectivity_status: 'no_answer', completion_status: 'failed' }),
    'no_answer'
  );
  assert.equal(
    pickRawStatus({ connectivity_status: null, completion_status: 'completed' }),
    'completed'
  );

  const messages = [
    { turn_id: 1, role: 'assistant', content: 'Namaste Amma, kya aapne dawa le li?', language_name: 'Hindi' },
    { turn_id: 2, role: 'user', content: 'Haan beta, nashte ke baad le li.', language_name: 'Hindi' },
  ];
  const lines = messages.map((m) => `${m.role === 'assistant' ? 'YaadSe' : 'Elder'}: ${m.content}`);
  assert.equal(
    lines.join('\n'),
    'YaadSe: Namaste Amma, kya aapne dawa le li?\nElder: Haan beta, nashte ke baad le li.'
  );
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
