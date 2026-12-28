// Every-minute IST scheduler + fast catch-up/reconciliation loop running inside Express.

import cron, { type ScheduledTask } from 'node-cron';
import { runDueCallsTick } from './dispatch.ts';

let activeTask: ScheduledTask | null = null;
let pollInterval: ReturnType<typeof setInterval> | null = null;
let startupTimer: ReturnType<typeof setTimeout> | null = null;
let soonTimer: ReturnType<typeof setTimeout> | null = null;
let tickRunning = false;

function runTickSafe(): void {
  if (tickRunning) return;
  tickRunning = true;
  void runDueCallsTick()
    .catch((err) => {
      console.error('[yaadse] Due-calls cron tick failed:', err);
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
  // never have to wait a full minute (all heavy network calls only run when calls are pending/due).
  pollInterval = setInterval(() => {
    runTickSafe();
  }, 20_000);
  pollInterval.unref();

  // Catch up any missed slot or reconcile pre-restart dialing calls shortly after boot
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
