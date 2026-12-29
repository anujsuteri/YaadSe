// Shared online call-initiation pipeline and every-minute IST cron tick backed by Supabase.
// Reuses the already published Sarvam Samvaad agent "YaadSe".
// Enforces:
//   1. Recorded consent check (consent_given === true && consent_recorded_at !== null)
//   2. Pause check (calls_paused === false)
//   3. Test-number safety guard (ALLOWED_TEST_PHONE_NUMBER until ALLOW_ALL_PHONE_NUMBERS=true)
//   4. Concurrency cap -> queues calls with call_status = 'queued'
//   5. Injects latest open health issue as `last_problem`
//   6. Atomic duplicate dose slot protection via UNIQUE (call_time_id, dose_date, attempt_number)

import {
  DEFAULT_OWNER_ID,
  claimRetrySlot,
  countActiveDialingCallsDb,
  createCallSlotAtomic,
  expireStaleQueuedCalls,
  getAppConfig,
  getEldersByIds,
  getIstDateAndTime,
  getIstWindowHHMMs,
  getLatestOpenProblem,
  getMedicinesByIds,
  listDueActiveCallTimes,
  listDueRetries,
  listQueuedCalls,
  newId,
  updateCallById,
  type CallRecord,
  type ElderRecord,
} from './store.ts';
import { normalizeSupportedLanguageCode } from './sarvam/languages.ts';
import { refreshSamvaadScopeCache } from './sarvam/config.ts';
import {
  checkTestNumberGuard,
  loadSamvaadConfig,
  placeSamvaadOutboundCall,
} from './sarvam/samvaad.ts';
import { DEFAULT_V4_SPEAKER, isValidBulbulV4Speaker } from './sarvam/tts.ts';
import { isValidTimeHHMM } from './security.ts';
import { isDatabaseConfigured } from './supabase.ts';
import { MAX_DIALING_AGE_MS, reconcileStaleDialingCalls } from './reconcile.ts';

// Tracks call IDs whose outbound HTTP request is currently in-flight inside this process.
const inFlightCallIds = new Set<string>();
let activeTickPromise: Promise<CronTickSummary> | null = null;

export interface StartCallInput {
  elder: ElderRecord;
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

export async function countActiveDialingCalls(nowMs: number = Date.now()): Promise<number> {
  const sinceIso = new Date(nowMs - MAX_DIALING_AGE_MS).toISOString();
  const activeIds = new Set(await countActiveDialingCallsDb(sinceIso));
  for (const id of inFlightCallIds) {
    activeIds.add(id);
  }
  return activeIds.size;
}

export async function initiateYaadSeCall(input: StartCallInput): Promise<StartCallOutcome> {
  const { elder } = input;
  const attemptNumber: 1 | 2 = input.attemptNumber === 2 ? 2 : 1;

  // 1. Consent gate — never dial without recorded consent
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

  // 3. Refresh optional remote scope & validate Samvaad config
  await refreshSamvaadScopeCache();
  const cfgResult = loadSamvaadConfig();
  if (!cfgResult.ok) {
    return {
      ok: false,
      status: 'config_missing',
      call_id: input.existingQueuedCallId ?? null,
      reason: cfgResult.reason,
      missing: [...cfgResult.missing, ...cfgResult.invalid],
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
  const languageCode = normalizeSupportedLanguageCode(elder.preferred_language) ?? 'hi-IN';

  // 5. Create call record atomically (or reuse queued row) to guarantee slot uniqueness
  let callId = input.existingQueuedCallId ?? null;
  if (!callId) {
    const nowIso = new Date().toISOString();
    const record: CallRecord = {
      id: newId(),
      owner_id: elder.owner_id || DEFAULT_OWNER_ID,
      elder_id: elder.id,
      elder_uuid: elder.id,
      medicine_id: input.medicineId ?? null,
      call_time_id: input.callTimeId ?? null,
      medicine_name: input.medicineName.slice(0, 120),
      medicine_note: input.medicineNote.slice(0, 200),
      transcript: '',
      language: languageCode,
      called_at: nowIso,
      dose_date: input.doseDate ?? null,
      scheduled_time_hhmm: input.scheduledTimeHHMM ?? null,
      duration_seconds: null,
      attempts: attemptNumber,
      attempt_number: attemptNumber,
      is_retry: attemptNumber === 2,
      retry_of_call_id: input.retryOfCallId ?? null,
      retry_scheduled_at: null,
      call_status: 'queued',
      connectivity_status: null,
      provider_attempt_id: null,
      provider_interaction_id: null,
      webhook_event_key: null,
      medicine_taken: 'unclear',
      summary: null,
      mood: null,
      food: null,
      problem: null,
      urgent: false,
      urgent_keyword_hit: null,
      triage_level: null,
      triage_confidence: null,
      triage_probabilities: null,
      triage_source: null,
      stop_requested: false,
      review_status: 'ready',
      outputs_source: 'none',
      raw_model_error: null,
      last_problem_sent: lastProblem || null,
      push_sent_at: null,
      raw_webhook_payload: null,
      is_test_data: Boolean(input.isTestData),
      created_at: nowIso,
      updated_at: nowIso,
    };

    const slotResult = await createCallSlotAtomic(record);
    if (slotResult.duplicate) {
      return {
        ok: true,
        status: 'duplicate_slot',
        call_id: null,
        reason: 'Call slot already created for this IST dose and attempt.',
      };
    }
    callId = slotResult.call?.id ?? record.id;
  }

  if (!callId) {
    return { ok: false, status: 'failed', call_id: null, reason: 'Failed to allocate call id.' };
  }

  // 6. Reconcile finished calls first if concurrency looks full, then reserve slot
  let activeCount = await countActiveDialingCalls();
  if (activeCount >= config.maxConcurrent && !inFlightCallIds.has(callId)) {
    await reconcileStaleDialingCalls().catch(() => undefined);
    activeCount = await countActiveDialingCalls();
  }
  if (inFlightCallIds.has(callId) || activeCount >= config.maxConcurrent) {
    return {
      ok: true,
      status: 'queued',
      call_id: callId,
      reason: `Concurrency full (${activeCount}/${config.maxConcurrent}); call queued until active call finishes.`,
    };
  }
  inFlightCallIds.add(callId);

  try {
    const ownerId = elder.owner_id || DEFAULT_OWNER_ID;
    const savedVoicePref = await getAppConfig<{ speaker?: string }>(`voice_pref:${ownerId}`).catch(
      () => null
    );
    const savedSpeaker =
      savedVoicePref && typeof savedVoicePref.speaker === 'string'
        ? savedVoicePref.speaker.trim()
        : '';
    const envSpeaker = (process.env.SARVAM_TTS_SPEAKER || '').trim();
    const preferredVoice = isValidBulbulV4Speaker(savedSpeaker)
      ? savedSpeaker
      : isValidBulbulV4Speaker(envSpeaker)
        ? envSpeaker
        : DEFAULT_V4_SPEAKER;

    const safeElderName = (elder.display_name || elder.full_name || 'Ji').trim();
    const safeMedicineName = input.medicineName.trim() || 'Scheduled medicine';
    const safeMedicineNote = input.medicineNote.trim() || 'as scheduled';

    // 7. Trigger instant outbound call via Samvaad
    const callResult = await placeSamvaadOutboundCall({
      config,
      toPhoneE164: elder.phone_e164,
      vars: {
        elder_name: safeElderName,
        child_name: childName,
        medicine_name: safeMedicineName,
        medicine_note: safeMedicineNote,
        preferred_language: elder.preferred_language || 'Hindi',
        last_problem: lastProblem,
      },
      metadata: {
        yaadse_call_id: callId,
        elder_id: elder.id,
        dose_date: input.doseDate ?? null,
        call_time_id: input.callTimeId ?? null,
        attempt_number: attemptNumber,
        preferred_voice: preferredVoice,
        is_test_data: Boolean(input.isTestData),
      },
    });

    const updatedAt = new Date().toISOString();
    if (!callResult.ok) {
      if (callResult.rateLimited) {
        await updateCallById(callId, {
          call_status: 'queued',
          raw_model_error: callResult.error,
          updated_at: updatedAt,
        });
        return {
          ok: true,
          status: 'queued',
          call_id: callId,
          reason: callResult.error,
        };
      }

      await updateCallById(callId, {
        call_status: 'failed',
        raw_model_error: callResult.error,
        updated_at: updatedAt,
      });
      return {
        ok: false,
        status: 'failed',
        call_id: callId,
        reason: callResult.error,
      };
    }

    await updateCallById(callId, {
      call_status: 'dialing',
      provider_attempt_id: callResult.attemptId,
      called_at: updatedAt,
      updated_at: updatedAt,
    });

    return {
      ok: true,
      status: 'dialing',
      call_id: callId,
      attempt_id: callResult.attemptId,
    };
  } finally {
    inFlightCallIds.delete(callId);
  }
}

export interface CronTickSummary {
  skipped_db_unconfigured?: boolean;
  ist_date: string;
  ist_time: string;
  queued_dispatched: number;
  retries_processed: number;
  due_calls_processed: number;
  skipped: number;
  errors: number;
}

function parseTimeHHMMToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function getDueCallSlotForNow(
  ct: { time_hhmm: string; created_at: string },
  now: Date
): { doseDate: string; scheduledTimeHHMM: string } | null {
  if (!isValidTimeHHMM(ct.time_hhmm)) return null;
  const current = getIstDateAndTime(now);
  const nowMinutes = parseTimeHHMMToMinutes(current.timeHHMM);
  const slotMinutes = parseTimeHHMMToMinutes(ct.time_hhmm);

  let diffMinutes = nowMinutes - slotMinutes;
  let slotDoseDate = current.doseDate;
  if (diffMinutes < 0) {
    diffMinutes += 1440;
    const yesterday = new Date(now.getTime() - 86_400_000);
    slotDoseDate = getIstDateAndTime(yesterday).doseDate;
  }

  if (diffMinutes === 0) {
    return { doseDate: slotDoseDate, scheduledTimeHHMM: ct.time_hhmm };
  }

  // Catch-up grace window (1-3 min after slot) only if slot was created before that minute ended
  if (diffMinutes >= 1 && diffMinutes <= 3) {
    const slotEndMs = Date.parse(`${slotDoseDate}T${ct.time_hhmm}:59.999+05:30`);
    const createdMs = Date.parse(ct.created_at);
    if (!Number.isFinite(createdMs) || !Number.isFinite(slotEndMs) || createdMs <= slotEndMs) {
      return { doseDate: slotDoseDate, scheduledTimeHHMM: ct.time_hhmm };
    }
  }

  return null;
}

export async function runDueCallsTick(now: Date = new Date()): Promise<CronTickSummary> {
  if (activeTickPromise) return activeTickPromise;
  activeTickPromise = executeDueCallsTick(now).finally(() => {
    activeTickPromise = null;
  });
  return activeTickPromise;
}

async function executeDueCallsTick(now: Date): Promise<CronTickSummary> {
  const { doseDate, timeHHMM } = getIstDateAndTime(now);
  const summary: CronTickSummary = {
    ist_date: doseDate,
    ist_time: timeHHMM,
    queued_dispatched: 0,
    retries_processed: 0,
    due_calls_processed: 0,
    skipped: 0,
    errors: 0,
  };

  if (!isDatabaseConfigured()) {
    summary.skipped_db_unconfigured = true;
    return summary;
  }

  // 0. Sync stale 'dialing'/'connected' calls via Sarvam Analytics before draining queue
  await refreshSamvaadScopeCache();
  await reconcileStaleDialingCalls({ now }).catch(() => undefined);

  const cfgCheck = loadSamvaadConfig();
  const drainBatchLimit = cfgCheck.ok ? Math.max(cfgCheck.config.maxConcurrent * 2, 25) : 25;
  const nowIso = now.toISOString();

  // 1. Expire stale queued calls (> 5m old), then drain active queued calls (oldest first)
  const queueCutoffIso = new Date(now.getTime() - MAX_DIALING_AGE_MS).toISOString();
  await expireStaleQueuedCalls(queueCutoffIso, nowIso);

  const queued = await listQueuedCalls(drainBatchLimit);
  if (queued.length > 0) {
    const eldersMap = await getEldersByIds(
      queued.map((q) => q.elder_uuid ?? '').filter(Boolean)
    );
    for (const q of queued) {
      const elder = q.elder_uuid ? eldersMap.get(q.elder_uuid) : undefined;
      if (!elder) continue;
      const outcome = await initiateYaadSeCall({
        elder,
        existingQueuedCallId: q.id,
        medicineId: q.medicine_id,
        callTimeId: q.call_time_id,
        medicineName: q.medicine_name ?? 'Scheduled medicine',
        medicineNote: q.medicine_note ?? '',
        doseDate: q.dose_date,
        scheduledTimeHHMM: q.scheduled_time_hhmm,
        attemptNumber: q.attempt_number === 2 ? 2 : 1,
        overrideLastProblem: q.last_problem_sent ?? undefined,
      });
      if (outcome.status === 'dialing') {
        summary.queued_dispatched++;
      } else if (outcome.status === 'queued') {
        break;
      } else if (
        outcome.status === 'skipped_no_consent' ||
        outcome.status === 'skipped_paused' ||
        outcome.status === 'skipped_test_guard'
      ) {
        await updateCallById(q.id, {
          call_status: outcome.status,
          raw_model_error: outcome.reason ?? null,
          updated_at: new Date().toISOString(),
        });
        summary.skipped++;
      } else {
        summary.errors++;
      }
    }
  }

  // 2. Process ONE retry for unanswered/busy calls whose retry_scheduled_at is due
  const retries = await listDueRetries(nowIso, drainBatchLimit);
  if (retries.length > 0) {
    const retryElders = await getEldersByIds(
      retries.map((r) => r.elder_uuid ?? '').filter(Boolean)
    );
    for (const r of retries) {
      // Atomic claim guarantees multi-instance workers never retry the same call twice
      const claimed = await claimRetrySlot(r.id, new Date().toISOString());
      if (!claimed) continue;

      const elder = r.elder_uuid ? retryElders.get(r.elder_uuid) : undefined;
      if (!elder) continue;
      const outcome = await initiateYaadSeCall({
        elder,
        medicineId: r.medicine_id,
        callTimeId: r.call_time_id,
        medicineName: r.medicine_name ?? 'Scheduled medicine',
        medicineNote: r.medicine_note ?? '',
        doseDate: r.dose_date,
        scheduledTimeHHMM: r.scheduled_time_hhmm,
        attemptNumber: 2,
        retryOfCallId: r.id,
      });
      if (outcome.ok) summary.retries_processed++;
      else if (outcome.status.startsWith('skipped_')) summary.skipped++;
      else summary.errors++;
    }
  }

  // 3. Indexed query for active call_times matching current IST minute + 3m grace window
  const windowHHMMs = getIstWindowHHMMs(now, 3);
  const dueTimes = await listDueActiveCallTimes(windowHHMMs, 500);
  if (dueTimes.length > 0) {
    const [eldersMap, medsMap] = await Promise.all([
      getEldersByIds(dueTimes.map((ct) => ct.elder_id)),
      getMedicinesByIds(dueTimes.map((ct) => ct.medicine_id)),
    ]);

    for (const ct of dueTimes) {
      const dueSlot = getDueCallSlotForNow(ct, now);
      if (!dueSlot) continue;

      const elder = eldersMap.get(ct.elder_id);
      const med = medsMap.get(ct.medicine_id);
      if (!elder || !med || !med.is_active) {
        summary.skipped++;
        continue;
      }

      const outcome = await initiateYaadSeCall({
        elder,
        medicineId: ct.medicine_id,
        callTimeId: ct.id,
        medicineName: med.medicine_name,
        medicineNote: med.note ?? '',
        doseDate: dueSlot.doseDate,
        scheduledTimeHHMM: dueSlot.scheduledTimeHHMM,
        attemptNumber: 1,
      });
      if (outcome.status === 'duplicate_slot' || outcome.status.startsWith('skipped_')) {
        summary.skipped++;
      } else if (outcome.ok) {
        summary.due_calls_processed++;
      } else {
        summary.errors++;
      }
    }
  }

  return summary;
}
