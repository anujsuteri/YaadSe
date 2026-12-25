// Shared call-initiation pipeline reused by both `start-call` and `cron-dispatch`.
// Enforces:
//   1. Recorded consent check (consent_given === true && consent_recorded_at !== null)
//   2. Pause check (calls_paused === false)
//   3. Test-number safety guard (ALLOWED_TEST_PHONE_NUMBER until ALLOW_ALL_PHONE_NUMBERS=true)
//   4. Concurrency cap -> queues calls into `public.calls` with call_status = 'queued'
//   5. Injects latest open health issue as `last_problem`
//   6. Reuses already published Samvaad agent "YaadSe" (never creates a new agent or number)

import { adminRest } from './http.ts';
import {
  checkTestNumberGuard,
  loadSamvaadConfig,
  placeSamvaadOutboundCall,
} from './samvaad.ts';

export interface ElderDbRow {
  id: string;
  owner_id: string;
  display_name: string;
  full_name: string;
  child_name: string;
  phone_e164: string;
  preferred_language: string;
  consent_given: boolean;
  consent_recorded_at: string | null;
  calls_paused: boolean;
  paused_reason: string | null;
}

export async function getLatestOpenProblem(elderId: string): Promise<string> {
  const res = await adminRest(
    `health_issues?select=summary&elder_id=eq.${encodeURIComponent(elderId)}&status=eq.open&order=reported_at.desc&limit=1`,
    { method: 'GET' }
  );
  if (!res.ok) return '';
  const rows = (await res.json()) as Array<{ summary?: string }>;
  return typeof rows?.[0]?.summary === 'string' ? rows[0].summary : '';
}

export async function countActiveDialingCalls(): Promise<number> {
  const res = await adminRest(
    'calls?select=id&call_status=in.(dialing,connected)',
    { method: 'GET' }
  );
  if (!res.ok) return 0;
  const rows = (await res.json()) as Array<{ id: string }>;
  return rows.length;
}

export interface StartCallInput {
  elder: ElderDbRow;
  medicineId?: string | null;
  callTimeId?: string | null;
  medicineName: string;
  medicineNote: string;
  doseDate?: string | null;
  scheduledTimeHHMM?: string | null;
  attemptNumber?: 1 | 2;
  retryOfCallId?: string | null;
  existingQueuedCallId?: string | null;
  overrideChildName?: string | null;
  overrideLastProblem?: string | null;
  isTestData?: boolean;
}

export type StartCallOutcome = {
  ok: boolean;
  status:
    | 'dialing'
    | 'queued'
    | 'skipped_no_consent'
    | 'skipped_paused'
    | 'skipped_test_guard'
    | 'duplicate_slot'
    | 'config_missing'
    | 'failed';
  call_id: string | null;
  attempt_id?: string | null;
  reason?: string;
  missing?: string[];
};

function mapLanguageToBcp47(lang: string): string {
  const lower = lang.trim().toLowerCase();
  const map: Record<string, string> = {
    hindi: 'hi-IN',
    english: 'en-IN',
    bengali: 'bn-IN',
    tamil: 'ta-IN',
    telugu: 'te-IN',
    marathi: 'mr-IN',
    gujarati: 'gu-IN',
    kannada: 'kn-IN',
    punjabi: 'pa-IN',
    spanish: 'es-ES',
  };
  if (/^[a-z]{2}-[A-Z]{2}$/.test(lang.trim())) return lang.trim();
  return map[lower] ?? 'hi-IN';
}

export async function initiateYaadSeCall(input: StartCallInput): Promise<StartCallOutcome> {
  const { elder } = input;
  const attemptNumber: 1 | 2 = input.attemptNumber === 2 ? 2 : 1;

  // 1. Consent gate — NEVER dial without recorded consent
  if (!elder.consent_given || !elder.consent_recorded_at) {
    return {
      ok: false,
      status: 'skipped_no_consent',
      call_id: input.existingQueuedCallId ?? null,
      reason: 'Calls blocked: recorded consent is required for this elder.',
    };
  }

  // 2. Pause gate (stop_requested or manually paused)
  if (elder.calls_paused) {
    return {
      ok: false,
      status: 'skipped_paused',
      call_id: input.existingQueuedCallId ?? null,
      reason: elder.paused_reason || 'Calls are paused for this elder.',
    };
  }

  // 3. Load Samvaad config (reusing already published "YaadSe" agent)
  const cfgResult = loadSamvaadConfig();
  if (!cfgResult.ok) {
    return {
      ok: false,
      status: 'config_missing',
      call_id: input.existingQueuedCallId ?? null,
      reason: `Missing Supabase secrets: ${cfgResult.missing.join(', ')}`,
      missing: cfgResult.missing,
    };
  }
  const config = cfgResult.config;

  // 4. Test-number safety guard
  const guard = checkTestNumberGuard(elder.phone_e164, config);
  if (!guard.allowed) {
    return {
      ok: false,
      status: 'skipped_test_guard',
      call_id: input.existingQueuedCallId ?? null,
      reason: guard.reason,
    };
  }

  const lastProblem =
    input.overrideLastProblem !== undefined && input.overrideLastProblem !== null
      ? input.overrideLastProblem.trim()
      : await getLatestOpenProblem(elder.id);
  const childName = (input.overrideChildName?.trim() || elder.child_name || 'Family').slice(0, 80);
  const languageCode = mapLanguageToBcp47(elder.preferred_language);

  // 5. Create call row first (or reuse existing queued row) to guarantee slot uniqueness
  let callId = input.existingQueuedCallId ?? null;
  if (!callId) {
    const insertRes = await adminRest('calls', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        owner_id: elder.owner_id,
        elder_id: elder.id,
        elder_uuid: elder.id,
        medicine_id: input.medicineId ?? null,
        call_time_id: input.callTimeId ?? null,
        medicine_name: input.medicineName.slice(0, 120),
        medicine_note: input.medicineNote.slice(0, 200),
        transcript: '',
        language: languageCode,
        called_at: new Date().toISOString(),
        dose_date: input.doseDate ?? null,
        scheduled_time_hhmm: input.scheduledTimeHHMM ?? null,
        attempt_number: attemptNumber,
        attempts: attemptNumber,
        is_retry: attemptNumber === 2,
        retry_of_call_id: input.retryOfCallId ?? null,
        call_status: 'queued',
        medicine_taken: 'unclear',
        review_status: 'ready',
        outputs_source: 'none',
        last_problem_sent: lastProblem || null,
        is_test_data: Boolean(input.isTestData),
      }),
    });

    if (insertRes.status === 409) {
      return {
        ok: true,
        status: 'duplicate_slot',
        call_id: null,
        reason: 'Call slot already created for this IST dose and attempt.',
      };
    }

    if (!insertRes.ok) {
      return {
        ok: false,
        status: 'failed',
        call_id: null,
        reason: `Could not create call record (HTTP ${insertRes.status}).`,
      };
    }

    const rows = (await insertRes.json()) as Array<{ id?: string }>;
    callId = rows?.[0]?.id ?? null;
  }

  if (!callId) {
    return { ok: false, status: 'failed', call_id: null, reason: 'Call row missing id.' };
  }

  // 6. Check concurrency cap — leave queued if full
  const activeCount = await countActiveDialingCalls();
  if (activeCount >= config.maxConcurrent) {
    return {
      ok: true,
      status: 'queued',
      call_id: callId,
      reason: `Concurrency full (${activeCount}/${config.maxConcurrent}); call queued for next cron tick.`,
    };
  }

  // 7. Place instant outbound call via Samvaad using existing published YaadSe agent
  const callResult = await placeSamvaadOutboundCall({
    config,
    toPhoneE164: elder.phone_e164,
    vars: {
      elder_name: elder.display_name || elder.full_name,
      child_name: childName,
      medicine_name: input.medicineName,
      medicine_note: input.medicineNote,
      preferred_language: elder.preferred_language,
      last_problem: lastProblem,
    },
    metadata: {
      yaadse_call_id: callId,
      elder_id: elder.id,
      dose_date: input.doseDate ?? null,
      call_time_id: input.callTimeId ?? null,
      attempt_number: attemptNumber,
      is_test_data: Boolean(input.isTestData),
    },
  });

  if (!callResult.ok) {
    if (callResult.rateLimited) {
      await adminRest(`calls?id=eq.${encodeURIComponent(callId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          call_status: 'queued',
          raw_model_error: callResult.error,
        }),
      });
      return {
        ok: true,
        status: 'queued',
        call_id: callId,
        reason: callResult.error,
      };
    }

    await adminRest(`calls?id=eq.${encodeURIComponent(callId)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        call_status: 'failed',
        raw_model_error: callResult.error,
      }),
    });
    return {
      ok: false,
      status: 'failed',
      call_id: callId,
      reason: callResult.error,
    };
  }

  await adminRest(`calls?id=eq.${encodeURIComponent(callId)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      call_status: 'dialing',
      provider_attempt_id: callResult.attemptId,
      called_at: new Date().toISOString(),
    }),
  });

  return {
    ok: true,
    status: 'dialing',
    call_id: callId,
    attempt_id: callResult.attemptId,
  };
}
