// Shared local call-initiation pipeline and every-minute IST cron tick.
// Reuses the already published Sarvam Samvaad agent "YaadSe" and stores all records in JSON.
// Enforces:
//   1. Recorded consent check (consent_given === true && consent_recorded_at !== null)
//   2. Pause check (calls_paused === false)
//   3. Test-number safety guard (ALLOWED_TEST_PHONE_NUMBER until ALLOW_ALL_PHONE_NUMBERS=true)
//   4. Concurrency cap -> queues calls with call_status = 'queued'
//   5. Injects latest open health issue as `last_problem`
//   6. Duplicate dose slot protection (call_time_id, dose_date, attempt_number)

import {
  LOCAL_OWNER_ID,
  getIstDateAndTime,
  newId,
  readDb,
  updateDb,
  type CallRecord,
  type ElderRecord,
} from './store.ts';
import { normalizeSupportedLanguageCode } from './sarvam/languages.ts';
import {
  checkTestNumberGuard,
  loadSamvaadConfig,
  placeSamvaadOutboundCall,
} from './sarvam/samvaad.ts';
import { isValidTimeHHMM } from './security.ts';
import { MAX_DIALING_AGE_MS, reconcileStaleDialingCalls } from './reconcile.ts';

// Tracks call IDs whose outbound HTTP request is currently in-flight so concurrent
// requests cannot overshoot config.maxConcurrent before DB status flips to 'dialing'.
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

export function getLatestOpenProblem(elderId: string): string {
  const db = readDb();
  const open = db.health_issues
    .filter((i) => i.elder_id === elderId && i.status === 'open')
    .sort((a, b) => b.reported_at.localeCompare(a.reported_at));
  return open[0]?.summary ?? '';
}

export function countActiveDialingCalls(nowMs: number = Date.now()): number {
  const db = readDb();
  const dbActiveIds = new Set<string>();
  for (const c of db.calls) {
    if (c.call_status === 'dialing' || c.call_status === 'connected') {
      const refMs = Date.parse(c.called_at || c.updated_at || c.created_at);
      if (!Number.isFinite(refMs) || nowMs - refMs < MAX_DIALING_AGE_MS) {
        dbActiveIds.add(c.id);
      }
    }
  }
  for (const id of inFlightCallIds) {
    dbActiveIds.add(id);
  }
  return dbActiveIds.size;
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

  // 3. Load & validate Samvaad config from Secrets / server/.env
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
      : getLatestOpenProblem(elder.id);
  const childName = (input.overrideChildName?.trim() || elder.child_name || 'Family').slice(0, 80);
  const languageCode = normalizeSupportedLanguageCode(elder.preferred_language) ?? 'hi-IN';

  // 5. Create call record first (or reuse queued row) to guarantee slot uniqueness
  let callId = input.existingQueuedCallId ?? null;
  if (!callId) {
    const slotResult = updateDb<{ duplicate: boolean; id: string | null }>((db) => {
      if (input.callTimeId && input.doseDate) {
        const exists = db.calls.some(
          (c) =>
            c.call_time_id === input.callTimeId &&
            c.dose_date === input.doseDate &&
            c.attempt_number === attemptNumber
        );
        if (exists) {
          return { duplicate: true, id: null };
        }
      }

      const nowIso = new Date().toISOString();
      const record: CallRecord = {
        id: newId(),
        owner_id: elder.owner_id || LOCAL_OWNER_ID,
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
      db.calls.unshift(record);
      return { duplicate: false, id: record.id };
    });

    if (slotResult.duplicate) {
      return {
        ok: true,
        status: 'duplicate_slot',
        call_id: null,
        reason: 'Call slot already created for this IST dose and attempt.',
      };
    }
    callId = slotResult.id;
  }

  if (!callId) {
    return { ok: false, status: 'failed', call_id: null, reason: 'Failed to allocate call id.' };
  }

  // 6. Reconcile finished calls first if concurrency looks full, then reserve slot
  let activeCount = countActiveDialingCalls();
  if (activeCount >= config.maxConcurrent && !inFlightCallIds.has(callId)) {
    await reconcileStaleDialingCalls().catch(() => undefined);
    activeCount = countActiveDialingCalls();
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
    // 7. Trigger instant outbound call via Samvaad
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

    const updatedAt = new Date().toISOString();
    if (!callResult.ok) {
      if (callResult.rateLimited) {
        updateDb((db) => {
          const row = db.calls.find((c) => c.id === callId);
          if (row) {
            row.call_status = 'queued';
            row.raw_model_error = callResult.error;
            row.updated_at = updatedAt;
          }
        });
        return {
          ok: true,
          status: 'queued',
          call_id: callId,
          reason: callResult.error,
        };
      }

      updateDb((db) => {
        const row = db.calls.find((c) => c.id === callId);
        if (row) {
          row.call_status = 'failed';
          row.raw_model_error = callResult.error;
          row.updated_at = updatedAt;
        }
      });
      return {
        ok: false,
        status: 'failed',
        call_id: callId,
        reason: callResult.error,
      };
    }

    updateDb((db) => {
      const row = db.calls.find((c) => c.id === callId);
      if (row) {
        row.call_status = 'dialing';
        row.provider_attempt_id = callResult.attemptId;
        row.called_at = updatedAt;
        row.updated_at = updatedAt;
      }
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
  // 0. Sync stale 'dialing'/'connected' calls via Sarvam Analytics before draining queue
  await reconcileStaleDialingCalls({ now }).catch(() => undefined);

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

  const snapshot = readDb();
  const eldersById = new Map(snapshot.elders.map((e) => [e.id, e]));
  const medsById = new Map(snapshot.medicines.map((m) => [m.id, m]));
  const cfgCheck = loadSamvaadConfig();
  const drainBatchLimit = cfgCheck.ok ? Math.max(cfgCheck.config.maxConcurrent * 2, 25) : 25;

  // 1. Expire stale queued calls (> 5m old), then drain active queued calls (oldest first)
  const nowMs = now.getTime();
  const staleQueuedIds = snapshot.calls
    .filter((c) => {
      if (c.call_status !== 'queued') return false;
      const createdMs = Date.parse(c.created_at || c.called_at);
      return Number.isFinite(createdMs) && nowMs - createdMs >= MAX_DIALING_AGE_MS;
    })
    .map((c) => c.id);

  if (staleQueuedIds.length > 0) {
    const expiredAt = now.toISOString();
    updateDb((draft) => {
      for (const row of draft.calls) {
        if (staleQueuedIds.includes(row.id) && row.call_status === 'queued') {
          row.call_status = 'failed';
          row.summary = 'Queued call expired before dialing line became available.';
          row.raw_model_error = 'Expired after waiting 5 minutes in queue.';
          row.updated_at = expiredAt;
        }
      }
    });
  }

  const staleSet = new Set(staleQueuedIds);
  const queued = snapshot.calls
    .filter((c) => c.call_status === 'queued' && !staleSet.has(c.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, drainBatchLimit);

  for (const q of queued) {
    const elder = q.elder_uuid ? eldersById.get(q.elder_uuid) : undefined;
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
      updateDb((db) => {
        const row = db.calls.find((c) => c.id === q.id);
        if (row) {
          row.call_status = outcome.status;
          row.raw_model_error = outcome.reason ?? null;
          row.updated_at = new Date().toISOString();
        }
      });
      summary.skipped++;
    } else {
      summary.errors++;
    }
  }

  // 2. Process ONE retry for unanswered/busy calls whose retry_scheduled_at is due
  const nowIso = now.toISOString();
  const afterQueueDb = readDb();
  const latestEldersById = new Map(afterQueueDb.elders.map((e) => [e.id, e]));
  const retries = afterQueueDb.calls
    .filter(
      (c) =>
        (c.call_status === 'no_answer' || c.call_status === 'busy') &&
        c.attempt_number === 1 &&
        c.retry_scheduled_at !== null &&
        c.retry_scheduled_at <= nowIso
    )
    .slice(0, drainBatchLimit);

  for (const r of retries) {
    // Clear retry_scheduled_at first so a retry is never processed twice
    updateDb((db) => {
      const row = db.calls.find((c) => c.id === r.id);
      if (row) {
        row.retry_scheduled_at = null;
        row.updated_at = new Date().toISOString();
      }
    });
    const elder = r.elder_uuid ? latestEldersById.get(r.elder_uuid) : undefined;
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

  // 3. Start active call_times matching current IST minute ("HH:MM") or recent missed tick
  const currentDb = readDb();
  const currentEldersById = new Map(currentDb.elders.map((e) => [e.id, e]));
  const currentMedsById = new Map(currentDb.medicines.map((m) => [m.id, m]));
  for (const ct of currentDb.call_times) {
    if (!ct.is_active) continue;
    const dueSlot = getDueCallSlotForNow(ct, now);
    if (!dueSlot) continue;

    const elder = currentEldersById.get(ct.elder_id) ?? eldersById.get(ct.elder_id);
    const med = currentMedsById.get(ct.medicine_id) ?? medsById.get(ct.medicine_id);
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

  return summary;
}
