// Every-minute IST scheduler running inside Express via node-cron.

import cron, { type ScheduledTask } from 'node-cron';
import { runDueCallsTick } from './dispatch.ts';

let activeTask: ScheduledTask | null = null;
let tickRunning = false;

export function startDueCallsCron(): void {
  if (process.env.DISABLE_CRON?.trim().toLowerCase() === 'true') {
    console.log('[yaadse] Cron scheduler disabled via DISABLE_CRON=true');
    return;
  }
  if (activeTask) return;

  activeTask = cron.schedule(
    '* * * * *',
    () => {
      if (tickRunning) return;
      tickRunning = true;
      void runDueCallsTick()
        .catch((err) => {
          console.error('[yaadse] Due-calls cron tick failed:', err);
        })
        .finally(() => {
          tickRunning = false;
        });
    },
    {
      timezone: 'Asia/Kolkata',
    }
  );

  console.log('[yaadse] IST due-calls cron started (* * * * * Asia/Kolkata)');
}

export function stopDueCallsCron(): void {
  if (activeTask) {
    activeTask.stop();
    activeTask = null;
  }
}
