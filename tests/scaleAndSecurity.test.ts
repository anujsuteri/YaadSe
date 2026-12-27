import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request, Response } from 'express';
import {
  createRateLimiter,
  getValidatedVapidKeys,
  isValidTimeHHMM,
  trimWebhookPayload,
  validatePushEndpointUrl,
} from '../server/security.ts';
import {
  clearDbCache,
  readDb,
  updateDb,
  writeDb,
  type CallRecord,
  type ElderRecord,
} from '../server/store.ts';
import { parsePrismTriageResponse } from '../server/sarvam/languages.ts';
import {
  ensureCallEmbeddings,
  readVectorStore,
  semanticSearchCalls,
} from '../server/sarvam/vectorStore.ts';
import { normalizeL2 } from '../server/sarvam/embeddings.ts';
import { handleSamvaadWebhook } from '../server/webhookHandler.ts';
import { createHmac } from 'node:crypto';
import { initiateYaadSeCall } from '../server/dispatch.ts';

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

function makeTmpEnv(prefix: string) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const prevDataFile = process.env.DATA_FILE;
  process.env.DATA_FILE = path.join(tmpDir, 'yaadse-db.json');
  clearDbCache();
  return () => {
    clearDbCache();
    if (prevDataFile === undefined) delete process.env.DATA_FILE;
    else process.env.DATA_FILE = prevDataFile;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  };
}

function makeCall(id: string, overrides: Partial<CallRecord> = {}): CallRecord {
  const now = new Date().toISOString();
  return {
    id,
    owner_id: 'local-owner',
    elder_id: 'elder-1',
    elder_uuid: 'elder-1',
    medicine_id: null,
    call_time_id: null,
    medicine_name: 'Amlodipine 5 mg',
    medicine_note: 'After breakfast',
    transcript: 'YaadSe: Did you take medicine?\nElder: Yes.',
    language: 'hi-IN',
    called_at: now,
    dose_date: '2026-12-27',
    scheduled_time_hhmm: '08:00',
    duration_seconds: 35,
    attempts: 1,
    attempt_number: 1,
    is_retry: false,
    retry_of_call_id: null,
    retry_scheduled_at: null,
    call_status: 'completed',
    connectivity_status: 'connected',
    provider_attempt_id: null,
    provider_interaction_id: null,
    webhook_event_key: null,
    medicine_taken: 'yes',
    summary: 'Took Amlodipine after breakfast and felt rested.',
    mood: 'Rested',
    food: 'Breakfast',
    problem: null,
    urgent: false,
    urgent_keyword_hit: null,
    triage_level: 'normal',
    triage_confidence: 0.92,
    triage_probabilities: { normal: 0.92, 'follow-up': 0.06, urgent: 0.02 },
    triage_source: 'prism',
    stop_requested: false,
    review_status: 'ready',
    outputs_source: 'sarvam_105b',
    raw_model_error: null,
    last_problem_sent: null,
    push_sent_at: null,
    raw_webhook_payload: null,
    is_test_data: false,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function makeElder(overrides: Partial<ElderRecord> = {}): ElderRecord {
  const now = new Date().toISOString();
  return {
    id: '11111111-1111-4111-8111-111111111111',
    owner_id: 'local-owner',
    display_name: 'Amma',
    full_name: 'Lakshmi Devi',
    child_name: 'Arjun',
    phone_e164: '+919876543210',
    preferred_language: 'Hindi',
    timezone: 'Asia/Kolkata',
    consent_given: true,
    consent_recorded_at: now,
    consent_note: 'Confirmed on call',
    calls_paused: false,
    paused_reason: null,
    paused_at: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

await test('VAPID validator rejects combined/malformed keys and accepts valid P-256 base64url pair', () => {
  const prevPub = process.env.VAPID_PUBLIC_KEY;
  const prevPriv = process.env.VAPID_PRIVATE_KEY;
  try {
    const validPub = 'B' + 'A'.repeat(86);
    const validPriv = 'C'.repeat(43);

    // Combined value (leak scenario) must be rejected & masked
    process.env.VAPID_PUBLIC_KEY = `${validPub} VAPID_PRIVATE_KEY=${validPriv}`;
    process.env.VAPID_PRIVATE_KEY = '';
    const leaked = getValidatedVapidKeys();
    assert.equal(leaked.publicKey, null);
    assert.equal(leaked.configured, false);
    assert.equal(leaked.publicKeyMalformed, true);

    // Valid separated pair passes
    process.env.VAPID_PUBLIC_KEY = validPub;
    process.env.VAPID_PRIVATE_KEY = validPriv;
    const ok = getValidatedVapidKeys();
    assert.equal(ok.publicKey, validPub);
    assert.equal(ok.configured, true);
    assert.equal(ok.publicKeyMalformed, false);
    assert.equal(ok.privateKeyMalformed, false);
  } finally {
    if (prevPub === undefined) delete process.env.VAPID_PUBLIC_KEY;
    else process.env.VAPID_PUBLIC_KEY = prevPub;
    if (prevPriv === undefined) delete process.env.VAPID_PRIVATE_KEY;
    else process.env.VAPID_PRIVATE_KEY = prevPriv;
  }
});

await test('Strict HH:MM validator accepts valid 24h times and rejects impossible times', () => {
  assert.equal(isValidTimeHHMM('00:00'), true);
  assert.equal(isValidTimeHHMM('08:30'), true);
  assert.equal(isValidTimeHHMM('23:59'), true);
  assert.equal(isValidTimeHHMM('24:00'), false);
  assert.equal(isValidTimeHHMM('25:99'), false);
  assert.equal(isValidTimeHHMM('08:60'), false);
  assert.equal(isValidTimeHHMM('8:30'), false);
  assert.equal(isValidTimeHHMM('not-a-time'), false);
});

await test('Push endpoint validator blocks HTTP, loopback, private IPs, and cloud metadata SSRF targets', () => {
  assert.equal(validatePushEndpointUrl('https://fcm.googleapis.com/fcm/send/abc').ok, true);
  assert.equal(validatePushEndpointUrl('https://updates.push.services.mozilla.com/wpush/v2/xyz').ok, true);
  assert.equal(validatePushEndpointUrl('http://fcm.googleapis.com/fcm/send/abc').ok, false);
  assert.equal(validatePushEndpointUrl('https://localhost/push').ok, false);
  assert.equal(validatePushEndpointUrl('https://127.0.0.1/push').ok, false);
  assert.equal(validatePushEndpointUrl('https://169.254.169.254/latest/meta-data').ok, false);
  assert.equal(validatePushEndpointUrl('https://10.0.0.1/push').ok, false);
  assert.equal(validatePushEndpointUrl('https://192.168.1.10/push').ok, false);
  assert.equal(validatePushEndpointUrl('https://172.16.0.5/push').ok, false);
  assert.equal(validatePushEndpointUrl('https://[::1]/push').ok, false);
  assert.equal(validatePushEndpointUrl('https://user:pass@fcm.googleapis.com/send').ok, false);
});

await test('Prism parser supports official /v2/systemone choice response and derives confidence', () => {
  const official = parsePrismTriageResponse({
    model: 'sarvam-prism',
    answers: {
      call_triage: {
        choice: 'urgent',
        probabilities: { normal: 0.02, 'follow-up': 0.11, urgent: 0.87 },
      },
    },
  });
  assert.ok(official);
  assert.equal(official.triageLevel, 'urgent');
  assert.equal(official.confidence, 0.87);

  // Legacy top_option format still parses
  const legacy = parsePrismTriageResponse({
    model: 'sarvam-prism',
    answers: {
      call_triage: {
        top_option: 'normal',
        confidence: 0.94,
        probabilities: { normal: 0.94, 'follow-up': 0.05, urgent: 0.01 },
      },
    },
  });
  assert.ok(legacy);
  assert.equal(legacy.triageLevel, 'normal');
  assert.equal(legacy.confidence, 0.94);

  assert.equal(parsePrismTriageResponse({ answers: { call_triage: { choice: 'bad' } } }), null);
});

await test('Webhook payload trimmer preserves essential fields and caps oversized blobs', () => {
  const small = { event: 'call.completed', status: 'ok' };
  assert.deepEqual(trimWebhookPayload(small), small);

  const huge = {
    event: 'call.completed',
    attempt_id: 'att_123',
    connectivity_status: 'connected',
    transcript: 'x'.repeat(20_000),
  };
  const trimmed = trimWebhookPayload(huge, 1024);
  assert.equal(trimmed._truncated, true);
  assert.equal(trimmed.attempt_id, 'att_123');
  assert.equal(trimmed.connectivity_status, 'connected');
  assert.equal('transcript' in trimmed, false);
});

await test('Rate limiter enforces window cap and cleans up cleanly', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 3, maxEntries: 5 });
  const callReq = (ip: string) => {
    let status = 200;
    let nextCalled = false;
    const headers: Record<string, string> = {};
    const req = { ip, socket: { remoteAddress: ip } } as unknown as Request;
    const res = {
      setHeader: (k: string, v: string) => {
        headers[k] = v;
      },
      status: (code: number) => {
        status = code;
        return { json: () => undefined };
      },
    } as unknown as Response;
    limiter(req, res, () => {
      nextCalled = true;
    });
    return { status, nextCalled, headers };
  };

  assert.equal(callReq('203.0.113.1').nextCalled, true);
  assert.equal(callReq('203.0.113.1').nextCalled, true);
  assert.equal(callReq('203.0.113.1').nextCalled, true);
  const blocked = callReq('203.0.113.1');
  assert.equal(blocked.nextCalled, false);
  assert.equal(blocked.status, 429);
  assert.ok(blocked.headers['Retry-After']);

  // Distinct IP is unaffected
  assert.equal(callReq('203.0.113.2').nextCalled, true);
});

await test('Datastore backs up corrupt JSON instead of silently wiping data and handles 1,000 call records fast', () => {
  const cleanup = makeTmpEnv('yaadse-store-scale-');
  try {
    const dbPath = process.env.DATA_FILE!;
    const db = readDb();
    const elder = makeElder();
    db.elders.push(elder);
    for (let i = 0; i < 1000; i++) {
      db.calls.push(
        makeCall(`call-${i}`, {
          elder_id: elder.id,
          elder_uuid: elder.id,
          summary: `Check-in ${i}: took medicine after meal`,
        })
      );
    }

    const t0 = Date.now();
    writeDb(db);
    // Warm cached reads + disk reload
    clearDbCache();
    const reloaded = readDb();
    const cached = readDb();
    const elapsedMs = Date.now() - t0;

    assert.equal(reloaded.calls.length, 1000);
    assert.equal(cached.calls.length, 1000);
    assert.ok(elapsedMs < 2000, `Expected <2000ms for 1,000-record write+read, got ${elapsedMs}ms`);

    // Rapid sequential updateDb calls keep every update intact
    for (let i = 0; i < 25; i++) {
      updateDb((draft) => {
        draft.health_issues.push({
          id: `hi-${i}`,
          owner_id: 'local-owner',
          elder_id: elder.id,
          source_call_id: `call-${i}`,
          resolved_call_id: null,
          summary: `Issue ${i}`,
          severity: 'problem',
          status: 'open',
          reported_at: new Date().toISOString(),
          resolved_at: null,
          resolution_note: null,
        });
      });
    }
    assert.equal(readDb().health_issues.length, 25);

    // Corrupt JSON throws and writes .bak instead of silently returning empty DB
    fs.writeFileSync(dbPath, '{not-valid-json', 'utf8');
    clearDbCache();
    assert.throws(() => readDb(), /unreadable JSON/i);
    const dirFiles = fs.readdirSync(path.dirname(dbPath));
    assert.ok(dirFiles.some((f) => f.includes('.corrupt.') && f.endsWith('.bak')));
  } finally {
    cleanup();
  }
});

await test('Concurrent ensureCallEmbeddings calls are serialized and do not duplicate embedding work', async () => {
  const cleanup = makeTmpEnv('yaadse-vec-mutex-');
  try {
    const calls = [
      makeCall('v1', { summary: 'Knee pain when climbing stairs', problem: 'Knee pain' }),
      makeCall('v2', { summary: 'Slept well after lunch', problem: null }),
    ];

    let embedInvocations = 0;
    const slowMockEmbed = async ({ inputs }: { inputs: string[] }) => {
      embedInvocations++;
      await new Promise((r) => setTimeout(r, 40));
      return {
        ok: true as const,
        model: 'embeddinggemma-2',
        vectors: inputs.map(() => normalizeL2([0.8, 0.2, 0.1])),
      };
    };

    const [a, b, c] = await Promise.all([
      ensureCallEmbeddings(calls, slowMockEmbed),
      ensureCallEmbeddings(calls, slowMockEmbed),
      ensureCallEmbeddings(calls, slowMockEmbed),
    ]);

    assert.equal(a.ok, true);
    assert.equal(b.ok, true);
    assert.equal(c.ok, true);
    // Only the FIRST call in the serialized queue should invoke the embedding API
    assert.equal(embedInvocations, 1);
    assert.equal(Object.keys(readVectorStore().vectors).length, 2);

    const search = await semanticSearchCalls({
      query: 'knee discomfort',
      calls,
      embedFn: slowMockEmbed,
    });
    assert.equal(search.ok, true);
  } finally {
    cleanup();
  }
});

await test('Dispatch gates block missing consent, paused elder, and respect test-number guard', async () => {
  const cleanup = makeTmpEnv('yaadse-dispatch-');
  const prevApiKey = process.env.SARVAM_SAMVAAD_API_KEY;
  const prevOrg = process.env.SARVAM_ORG_ID;
  const prevWs = process.env.SARVAM_WORKSPACE_ID;
  const prevApp = process.env.SARVAM_AGENT_APP_ID;
  const prevConn = process.env.SARVAM_CONNECTION_ID;
  const prevFrom = process.env.SARVAM_AGENT_PHONE_NUMBER;
  const prevAllowAll = process.env.ALLOW_ALL_PHONE_NUMBERS;
  const prevAllowed = process.env.ALLOWED_TEST_PHONE_NUMBER;
  try {
    process.env.SARVAM_SAMVAAD_API_KEY = 'test-key';
    process.env.SARVAM_ORG_ID = '22222222-2222-4222-8222-222222222222';
    process.env.SARVAM_WORKSPACE_ID = '33333333-3333-4333-8333-333333333333';
    process.env.SARVAM_AGENT_APP_ID = 'YaadSe-app';
    process.env.SARVAM_CONNECTION_ID = 'conn-1';
    process.env.SARVAM_AGENT_PHONE_NUMBER = '+918000000000';
    process.env.ALLOW_ALL_PHONE_NUMBERS = 'false';
    process.env.ALLOWED_TEST_PHONE_NUMBER = '+919999988888';

    const noConsent = await initiateYaadSeCall({
      elder: makeElder({ consent_given: false, consent_recorded_at: null }),
      medicineName: 'Metformin',
      medicineNote: '',
    });
    assert.equal(noConsent.status, 'skipped_no_consent');

    const paused = await initiateYaadSeCall({
      elder: makeElder({ calls_paused: true, paused_reason: 'Asked to stop' }),
      medicineName: 'Metformin',
      medicineNote: '',
    });
    assert.equal(paused.status, 'skipped_paused');

    const blockedNum = await initiateYaadSeCall({
      elder: makeElder({ phone_e164: '+919876543210' }),
      medicineName: 'Metformin',
      medicineNote: '',
    });
    assert.equal(blockedNum.status, 'skipped_test_guard');
  } finally {
    const restore = (k: string, v: string | undefined) => {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    };
    restore('SARVAM_SAMVAAD_API_KEY', prevApiKey);
    restore('SARVAM_ORG_ID', prevOrg);
    restore('SARVAM_WORKSPACE_ID', prevWs);
    restore('SARVAM_AGENT_APP_ID', prevApp);
    restore('SARVAM_CONNECTION_ID', prevConn);
    restore('SARVAM_AGENT_PHONE_NUMBER', prevFrom);
    restore('ALLOW_ALL_PHONE_NUMBERS', prevAllowAll);
    restore('ALLOWED_TEST_PHONE_NUMBER', prevAllowed);
    cleanup();
  }
});

await test('Webhook end-to-end rejects unauthenticated requests, handles idempotency, pauses on stop_requested, and schedules +15m retry on no_answer', async () => {
  const cleanup = makeTmpEnv('yaadse-webhook-e2e-');
  const prevSecret = process.env.SARVAM_WEBHOOK_SECRET;
  const prevToken = process.env.WEBHOOK_SECRET_TOKEN;
  const prevSarvamKey = process.env.SARVAM_API_KEY;
  try {
    process.env.SARVAM_WEBHOOK_SECRET = 'whsec_test_end_to_end';
    delete process.env.WEBHOOK_SECRET_TOKEN;
    delete process.env.SARVAM_API_KEY;

    const elder = makeElder();
    updateDb((db) => {
      db.elders.push(elder);
    });

    // Unauthenticated request rejected with 401
    const unauth = await handleSamvaadWebhook({
      rawBody: JSON.stringify({ event_type: 'call.completed' }),
      queryToken: null,
      headerToken: null,
      authHeader: null,
      signatureHeader: null,
      timestampHeader: null,
    });
    assert.equal(unauth.status, 401);

    const sign = (rawBody: string) => {
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = createHmac('sha256', process.env.SARVAM_WEBHOOK_SECRET!)
        .update(`${ts}.${rawBody}`)
        .digest('hex');
      return { ts, sig: `sha256=${sig}` };
    };

    // no_answer schedules a single +15m retry
    const noAnswerBody = JSON.stringify({
      event_type: 'call.completed',
      attempt_id: 'att_no_ans_1',
      connectivity_status: 'no_answer',
      completion_status: 'failed',
      metadata: { elder_id: elder.id, medicine_name: 'Metformin' },
    });
    const naSign = sign(noAnswerBody);
    const naRes = await handleSamvaadWebhook({
      rawBody: noAnswerBody,
      queryToken: null,
      headerToken: null,
      authHeader: null,
      signatureHeader: naSign.sig,
      timestampHeader: naSign.ts,
    });
    assert.equal(naRes.status, 200);
    assert.equal(naRes.body.call_status, 'no_answer');
    assert.equal(naRes.body.retry_scheduled, true);

    // Replay of identical webhook is idempotent (duplicate: true)
    const dupRes = await handleSamvaadWebhook({
      rawBody: noAnswerBody,
      queryToken: null,
      headerToken: null,
      authHeader: null,
      signatureHeader: naSign.sig,
      timestampHeader: naSign.ts,
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.duplicate, true);

    // stop_requested pauses the elder immediately
    const stopBody = JSON.stringify({
      event_type: 'call.completed',
      attempt_id: 'att_stop_1',
      interaction_id: 'int_stop_1',
      connectivity_status: 'connected',
      metadata: { elder_id: elder.id, medicine_name: 'Metformin' },
      output_variables: {
        medicine_taken: 'yes',
        summary: 'Took medicine and asked not to be called again.',
        urgent: false,
        stop_requested: true,
      },
    });
    const stopSign = sign(stopBody);
    const stopRes = await handleSamvaadWebhook({
      rawBody: stopBody,
      queryToken: null,
      headerToken: null,
      authHeader: null,
      signatureHeader: stopSign.sig,
      timestampHeader: stopSign.ts,
    });
    assert.equal(stopRes.status, 200);
    assert.equal(stopRes.body.stop_requested, true);
    assert.equal(readDb().elders[0].calls_paused, true);
  } finally {
    if (prevSecret === undefined) delete process.env.SARVAM_WEBHOOK_SECRET;
    else process.env.SARVAM_WEBHOOK_SECRET = prevSecret;
    if (prevToken === undefined) delete process.env.WEBHOOK_SECRET_TOKEN;
    else process.env.WEBHOOK_SECRET_TOKEN = prevToken;
    if (prevSarvamKey === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prevSarvamKey;
    cleanup();
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
