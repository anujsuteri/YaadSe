import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import {
  createRateLimiter,
  getValidatedVapidKeys,
  isValidTimeHHMM,
  trimWebhookPayload,
  validatePushEndpointUrl,
  verifyCronSecretHeader,
} from '../server/security.ts';
import {
  DEFAULT_OWNER_ID,
  getIstWindowHHMMs,
  type CallRecord,
  type CallVectorRecord,
  type ElderRecord,
} from '../server/store.ts';
import {
  classifyServiceRoleKey,
  DatabaseNotConfiguredError,
  getSupabaseClient,
  getSupabaseConfig,
  resetSupabaseClientCache,
  toDatabaseError,
} from '../server/supabase.ts';
import { parsePrismTriageResponse } from '../server/sarvam/languages.ts';
import {
  ensureCallEmbeddings,
  semanticSearchCalls,
  type VectorRepository,
} from '../server/sarvam/vectorStore.ts';
import { normalizeL2 } from '../server/sarvam/embeddings.ts';
import { handleSamvaadWebhook } from '../server/webhookHandler.ts';
import { getDueCallSlotForNow, initiateYaadSeCall } from '../server/dispatch.ts';
import { appendWebhookToken } from '../server/sarvam/config.ts';
import { buildSamvaadOutboundPayload } from '../server/sarvam/samvaad.ts';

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

function makeInMemoryVectorRepo(): { repo: VectorRepository; rows: Map<string, CallVectorRecord> } {
  const rows = new Map<string, CallVectorRecord>();
  const repo: VectorRepository = {
    loadByIds: async (ids) => {
      const out = new Map<string, CallVectorRecord>();
      for (const id of ids) {
        const hit = rows.get(id);
        if (hit) out.set(id, structuredClone(hit));
      }
      return out;
    },
    saveBatch: async (batch) => {
      for (const item of batch) {
        rows.set(item.call_id, structuredClone(item));
      }
    },
  };
  return { repo, rows };
}

function makeCall(id: string, overrides: Partial<CallRecord> = {}): CallRecord {
  const now = new Date().toISOString();
  return {
    id,
    owner_id: DEFAULT_OWNER_ID,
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
    owner_id: DEFAULT_OWNER_ID,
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

    process.env.VAPID_PUBLIC_KEY = `${validPub} VAPID_PRIVATE_KEY=${validPriv}`;
    process.env.VAPID_PRIVATE_KEY = '';
    const leaked = getValidatedVapidKeys();
    assert.equal(leaked.publicKey, null);
    assert.equal(leaked.configured, false);
    assert.equal(leaked.publicKeyMalformed, true);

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

await test('Database config fails honestly with 503 DatabaseNotConfiguredError when missing or insecure', () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    resetSupabaseClientCache();

    const missing = getSupabaseConfig();
    assert.equal(missing.configured, false);
    assert.deepEqual(missing.missing, ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']);
    assert.throws(() => getSupabaseClient(), DatabaseNotConfiguredError);

    process.env.SUPABASE_URL = 'http://insecure.example.com';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 's'.repeat(40);
    const insecure = getSupabaseConfig();
    assert.equal(insecure.configured, false);
    assert.ok(insecure.invalid.some((e) => /HTTPS/i.test(e)));
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    resetSupabaseClientCache();
  }
});

await test('Database key guard rejects publishable/anon keys, accepts secret/service_role keys, and maps 42501 to 503', () => {
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const makeJwt = (role: string) => {
    const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const p = Buffer.from(JSON.stringify({ role, ref: 'test' })).toString('base64url');
    return `${h}.${p}.signaturepart0123456789`;
  };
  try {
    process.env.SUPABASE_URL = 'https://example.supabase.co';

    assert.equal(classifyServiceRoleKey('sb_publishable_abcdefghijklmnopqrstuvwxyz'), 'publishable');
    assert.equal(classifyServiceRoleKey('sb_secret_abcdefghijklmnopqrstuvwxyz'), 'secret');
    assert.equal(classifyServiceRoleKey(makeJwt('anon')), 'anon');
    assert.equal(classifyServiceRoleKey(makeJwt('service_role')), 'service_role');

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_publishable_abcdefghijklmnopqrstuvwxyz';
    let cfg = getSupabaseConfig();
    assert.equal(cfg.configured, false);
    assert.equal(cfg.keyType, 'publishable');
    assert.throws(() => getSupabaseClient(), /publishable/i);

    process.env.SUPABASE_SERVICE_ROLE_KEY = makeJwt('anon');
    cfg = getSupabaseConfig();
    assert.equal(cfg.configured, false);
    assert.equal(cfg.keyType, 'anon');

    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_abcdefghijklmnopqrstuvwxyz';
    cfg = getSupabaseConfig();
    assert.equal(cfg.configured, true);
    assert.equal(cfg.keyType, 'secret');

    process.env.SUPABASE_SERVICE_ROLE_KEY = makeJwt('service_role');
    cfg = getSupabaseConfig();
    assert.equal(cfg.configured, true);
    assert.equal(cfg.keyType, 'service_role');

    const rlsErr = toDatabaseError(
      { code: '42501', message: 'new row violates row-level security policy for table "elders"' },
      'creating elder profile'
    );
    assert.equal(rlsErr.status, 503);
    assert.equal(rlsErr.code, 'database_permission_denied');
  } finally {
    if (prevUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    resetSupabaseClientCache();
  }
});

await test('CRON_SECRET header verification fails closed when unset, wrong, or missing', () => {
  const prev = process.env.CRON_SECRET;
  const mkReq = (headers: Record<string, string>) => ({ headers }) as unknown as Request;
  try {
    delete process.env.CRON_SECRET;
    assert.equal(verifyCronSecretHeader(mkReq({ authorization: 'Bearer abc' })).status, 503);

    process.env.CRON_SECRET = 'super-secret-cron-token-123';
    assert.equal(verifyCronSecretHeader(mkReq({})).status, 401);
    assert.equal(verifyCronSecretHeader(mkReq({ authorization: 'Bearer wrong' })).status, 401);
    assert.equal(
      verifyCronSecretHeader(mkReq({ authorization: 'Bearer super-secret-cron-token-123' })).ok,
      true
    );
    assert.equal(
      verifyCronSecretHeader(mkReq({ 'x-cron-secret': 'super-secret-cron-token-123' })).ok,
      true
    );
  } finally {
    if (prev === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prev;
  }
});

await test('Supabase.sql defines all required tables, unique dose slot constraint, due-lookup index, and RLS', () => {
  const sql = fs.readFileSync(path.resolve(process.cwd(), 'Supabase.sql'), 'utf8');
  for (const tbl of [
    'elders',
    'medicines',
    'call_times',
    'calls',
    'health_issues',
    'family_members',
    'push_subscriptions',
    'call_vectors',
    'app_config',
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${tbl}\\b`));
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${tbl} ENABLE ROW LEVEL SECURITY`));
  }
  assert.match(sql, /uq_calls_dose_slot/);
  assert.match(sql, /uq_calls_webhook_event_key/);
  assert.match(sql, /idx_call_times_due_lookup/);
});

await test('IST grace-window lookup covers current minute + 3 prior minutes across midnight rollover', () => {
  // 2026-12-27T18:31:00Z === 2026-12-28 00:01 IST
  const now = new Date('2026-12-27T18:31:00Z');
  const win = getIstWindowHHMMs(now, 3);
  assert.deepEqual(win, ['00:01', '00:00', '23:59', '23:58']);

  // Slot created before 23:59 ended qualifies for catch-up at 00:01
  const eligible = getDueCallSlotForNow(
    { time_hhmm: '23:59', created_at: '2026-12-27T18:20:00Z' },
    now
  );
  assert.deepEqual(eligible, { doseDate: '2026-12-27', scheduledTimeHHMM: '23:59' });

  // Slot created AFTER 23:59 ended must NOT retroactively fire
  const ineligible = getDueCallSlotForNow(
    { time_hhmm: '23:59', created_at: '2026-12-27T18:30:30Z' },
    now
  );
  assert.equal(ineligible, null);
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
  assert.equal(callReq('203.0.113.2').nextCalled, true);
});

await test('Concurrent ensureCallEmbeddings calls are serialized and do not duplicate embedding work', async () => {
  const { repo, rows } = makeInMemoryVectorRepo();
  const calls = [
    makeCall('11111111-1111-4111-8111-000000000001', {
      summary: 'Knee pain when climbing stairs',
      problem: 'Knee pain',
    }),
    makeCall('11111111-1111-4111-8111-000000000002', {
      summary: 'Slept well after lunch',
      problem: null,
    }),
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
    ensureCallEmbeddings(calls, slowMockEmbed, repo),
    ensureCallEmbeddings(calls, slowMockEmbed, repo),
    ensureCallEmbeddings(calls, slowMockEmbed, repo),
  ]);

  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(c.ok, true);
  assert.equal(embedInvocations, 1);
  assert.equal(rows.size, 2);

  const search = await semanticSearchCalls({
    query: 'knee discomfort',
    calls,
    embedFn: slowMockEmbed,
    repo,
  });
  assert.equal(search.ok, true);
});

await test('Dispatch gates block missing consent, paused elder, and respect test-number guard', async () => {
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
  }
});

await test('Webhook rejects unauthenticated requests with 401', async () => {
  const unauth = await handleSamvaadWebhook({
    rawBody: JSON.stringify({ event_type: 'call.completed' }),
    queryToken: null,
    headerToken: null,
    authHeader: null,
    signatureHeader: null,
    timestampHeader: null,
  });
  assert.equal(unauth.status, 401);
});

await test('Samvaad outbound payload prefers HTTPS webhook url over webhook_id and preserves secret token', () => {
  const tokenized = appendWebhookToken('https://example.com/api/webhooks/samvaad', 'my-token');
  assert.equal(tokenized, 'https://example.com/api/webhooks/samvaad?token=my-token');
  assert.equal(appendWebhookToken(tokenized, 'other'), tokenized);

  const payload = buildSamvaadOutboundPayload({
    config: {
      appId: 'app-1',
      appVersion: 1,
      connectionId: 'conn-1',
      agentPhoneNumber: '+918000000000',
      webhookId: 'wh_123',
      webhookUrl: tokenized,
      varsTarget: 'metadata_only',
    },
    toPhoneE164: '+919876543210',
    vars: {
      elder_name: 'Amma',
      child_name: 'Arjun',
      medicine_name: 'Amlodipine',
      medicine_note: 'After breakfast',
      preferred_language: 'Hindi',
      last_problem: '',
    },
    metadata: { call_id: 'c1' },
  });
  assert.equal(payload.webhook_config?.url, tokenized);
  assert.equal(payload.webhook_config?.webhook_id, undefined);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
