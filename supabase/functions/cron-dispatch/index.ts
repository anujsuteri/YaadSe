// Supabase Edge Function: cron-dispatch
// Invoked every minute by pg_cron (with x-cron-secret header).
// Does 3 things in strict order:
//   1. Drains queued calls (when Samvaad concurrency has headroom)
//   2. Schedules ONE retry for unanswered/busy calls whose retry_scheduled_at <= now()
//   3. Finds active call_times matching the current IST minute ("HH:MM") and starts due calls
//
// Enforces:
//   - Unique dose slot (call_time_id, dose_date, attempt_number) -> zero duplicate calls
//   - Recorded consent only, skips paused elders, honours test-number safety guard
//   - Injects open health_issues.summary as last_problem

import {
  adminRest,
  getIstDateAndTime,
  isValidCronOrServiceCall,
  jsonResponse,
} from '../_shared/http.ts';
import { type ElderDbRow, initiateYaadSeCall } from '../_shared/dispatch.ts';

interface QueuedCallRow {
  id: string;
  elder_uuid: string | null;
  medicine_id: string | null;
  call_time_id: string | null;
  medicine_name: string | null;
  medicine_note: string | null;
  dose_date: string | null;
  scheduled_time_hhmm: string | null;
  attempt_number: number;
  last_problem_sent: string | null;
}

interface RetryCallRow {
  id: string;
  elder_uuid: string | null;
  medicine_id: string | null;
  call_time_id: string | null;
  medicine_name: string | null;
  medicine_note: string | null;
  dose_date: string | null;
  scheduled_time_hhmm: string | null;
}

interface DueCallTimeRow {
  id: string;
  elder_id: string;
  medicine_id: string;
  time_hhmm: string;
  medicines: {
    medicine_name: string;
    note: string;
    is_active: boolean;
  } | null;
  elders: ElderDbRow | null;
}

async function fetchElder(elderId: string): Promise<ElderDbRow | null> {
  const res = await adminRest(
    `elders?select=id,owner_id,display_name,full_name,child_name,phone_e164,preferred_language,consent_given,consent_recorded_at,calls_paused,paused_reason&id=eq.${encodeURIComponent(elderId)}&limit=1`,
    { method: 'GET' }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as ElderDbRow[];
  return rows[0] ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Use POST.' }, 405);
  }
  if (!isValidCronOrServiceCall(req)) {
    return jsonResponse({ ok: false, error: 'Unauthorized cron call.' }, 401);
  }

  const now = new Date();
  const { doseDate, timeHHMM } = getIstDateAndTime(now);
  const summary = {
    ist_date: doseDate,
    ist_time: timeHHMM,
    queued_dispatched: 0,
    retries_processed: 0,
    due_calls_processed: 0,
    skipped: 0,
    errors: 0,
  };

  // 1. Drain previously queued calls (oldest first)
  const queueRes = await adminRest(
    'calls?select=id,elder_uuid,medicine_id,call_time_id,medicine_name,medicine_note,dose_date,scheduled_time_hhmm,attempt_number,last_problem_sent&call_status=eq.queued&order=created_at.asc&limit=5',
    { method: 'GET' }
  );
  if (queueRes.ok) {
    const queued = (await queueRes.json()) as QueuedCallRow[];
    for (const q of queued) {
      if (!q.elder_uuid) continue;
      const elder = await fetchElder(q.elder_uuid);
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
        // Still at concurrency limit; stop draining for this tick
        break;
      } else if (
        outcome.status === 'skipped_no_consent' ||
        outcome.status === 'skipped_paused' ||
        outcome.status === 'skipped_test_guard'
      ) {
        await adminRest(`calls?id=eq.${encodeURIComponent(q.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            call_status: outcome.status,
            raw_model_error: outcome.reason ?? null,
          }),
        });
        summary.skipped++;
      } else {
        summary.errors++;
      }
    }
  }

  // 2. Process ONE retry for no_answer / busy calls whose retry_scheduled_at is due
  const retryRes = await adminRest(
    `calls?select=id,elder_uuid,medicine_id,call_time_id,medicine_name,medicine_note,dose_date,scheduled_time_hhmm&call_status=in.(no_answer,busy)&attempt_number=eq.1&retry_scheduled_at=lte.${encodeURIComponent(now.toISOString())}&limit=5`,
    { method: 'GET' }
  );
  if (retryRes.ok) {
    const retries = (await retryRes.json()) as RetryCallRow[];
    for (const r of retries) {
      // Clear retry_scheduled_at first so a retry is never processed twice
      await adminRest(`calls?id=eq.${encodeURIComponent(r.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ retry_scheduled_at: null }),
      });
      if (!r.elder_uuid) continue;
      const elder = await fetchElder(r.elder_uuid);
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

  // 3. Find due IST call_times for current minute ("HH:MM")
  const dueRes = await adminRest(
    `call_times?select=id,elder_id,medicine_id,time_hhmm,medicines(medicine_name,note,is_active),elders(id,owner_id,display_name,full_name,child_name,phone_e164,preferred_language,consent_given,consent_recorded_at,calls_paused,paused_reason)&is_active=eq.true&time_hhmm=eq.${encodeURIComponent(timeHHMM)}`,
    { method: 'GET' }
  );
  if (dueRes.ok) {
    const dueRows = (await dueRes.json()) as DueCallTimeRow[];
    for (const row of dueRows) {
      if (!row.elders || !row.medicines || !row.medicines.is_active) {
        summary.skipped++;
        continue;
      }
      const outcome = await initiateYaadSeCall({
        elder: row.elders,
        medicineId: row.medicine_id,
        callTimeId: row.id,
        medicineName: row.medicines.medicine_name,
        medicineNote: row.medicines.note ?? '',
        doseDate,
        scheduledTimeHHMM: row.time_hhmm,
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

  return jsonResponse({ ok: true, ...summary }, 200);
});
