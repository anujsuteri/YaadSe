// Every-minute IST scheduler + fast catch-up/reconciliation loop running inside Express.
// Safe to run alongside external schedulers calling POST /api/cron/tick thanks to atomic DB slot claims.

import cron, { type ScheduledTask } from 'node-cron';
import { runDueCallsTick } from './dispatch.ts';
import { isDatabaseConfigured } from './supabase.ts';

let activeTask: ScheduledTask | null = null;
let pollInterval: ReturnType<typeof setInterval> | null = null;
let startupTimer: ReturnType<typeof setTimeout> | null = null;
let soonTimer: ReturnType<typeof setTimeout> | null = null;
let tickRunning = false;
let loggedMissingDb = false;

function runTickSafe(): void {
  if (tickRunning) return;
  if (!isDatabaseConfigured()) {
    if (!loggedMissingDb) {
      loggedMissingDb = true;
      console.warn(
        '[yaadse] Scheduler waiting: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set yet.'
      );
    }
    return;
  }
  loggedMissingDb = false;
  tickRunning = true;
  void runDueCallsTick()
    .catch((err) => {
      console.error('[yaadse] Due-calls cron tick failed:', err instanceof Error ? err.message : err);
    })
    .finally(() => {
      tickRunning = false;
    });
}

/**
 * Triggers a prompt due-call & queue-drain check (e.g. right after saving a
 * medicine for the current IST minute, or recording consent / resuming calls).
 */
export function triggerDueCallsCheckSoon(delayMs = 250): void {
  if (process.env.DISABLE_CRON?.trim().toLowerCase() === 'true') return;
  if (!isDatabaseConfigured()) return;
  if (soonTimer) clearTimeout(soonTimer);
  soonTimer = setTimeout(() => {
    soonTimer = null;
    runTickSafe();
  }, Math.max(50, delayMs));
  soonTimer.unref();
}

export function startDueCallsCron(): void {
  if (process.env.DISABLE_CRON?.trim().toLowerCase() === 'true') {
    console.log('[yaadse] Cron scheduler disabled via DISABLE_CRON=true');
    return;
  }
  if (activeTask) return;

  activeTask = cron.schedule(
    '* * * * *',
    () => {
      runTickSafe();
    },
    {
      timezone: 'Asia/Kolkata',
    }
  );

  // Fast 20s sweep ensures queued calls, stale dialing reconciliation, and same-minute saves
  // never have to wait a full minute (indexed queries only touch active/pending rows).
  pollInterval = setInterval(() => {
    runTickSafe();
  }, 20_000);
  pollInterval.unref();

  startupTimer = setTimeout(() => {
    startupTimer = null;
    runTickSafe();
  }, 2000);
  startupTimer.unref();

  console.log('[yaadse] IST due-calls cron started (* * * * * Asia/Kolkata + 20s queue/reconcile sweep)');
}

export function stopDueCallsCron(): void {
  if (activeTask) {
    activeTask.stop();
    activeTask = null;
  }
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
  if (startupTimer) {
    clearTimeout(startupTimer);
    startupTimer = null;
  }
  if (soonTimer) {
    clearTimeout(soonTimer);
    soonTimer = null;
  }
}
