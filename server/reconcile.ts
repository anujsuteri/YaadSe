// Analytics polling & timeout reconciliation for in-flight ('dialing' / 'connected') calls.
// Prevents permanent concurrency deadlocks when webhooks cannot reach a server URL
// or when an outbound call terminates without delivering a webhook callback.

import { listActiveDialingCalls, updateCallById } from './store.ts';
import { listSamvaadInteractions } from './sarvam/samvaad.ts';
import {
  isProviderStatusInProgress,
  processProviderCallOutcome,
} from './webhookHandler.ts';

export const MIN_AGE_FOR_POLL_MS = 25_000;
export const MAX_DIALING_AGE_MS = 5 * 60 * 1000;

export interface ReconcileSummary {
  checked: number;
  reconciled: number;
  timedOut: number;
  stillActive: number;
  interactionsFound: number;
  analyticsError: string | null;
  details: Array<{
    call_id: string;
    attempt_id: string | null;
    action: 'reconciled' | 'timed_out' | 'still_active';
    provider_status: string | null;
    mapped_status: string | null;
  }>;
}

function asStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function extractInteractionIds(item: Record<string, unknown>): {
  interactionId: string | null;
  attemptId: string | null;
  yaadseCallId: string | null;
} {
  const meta = asObj(item.metadata ?? item.webhook_metadata);
  const attemptObj = asObj(item.attempt);
  const interactionObj = asObj(item.interaction);
  return {
    interactionId: asStr(item.interaction_id) || asStr(item.id) || asStr(interactionObj.id),
    attemptId: asStr(item.attempt_id) || asStr(item.call_attempt_id) || asStr(attemptObj.id),
    yaadseCallId: asStr(meta.yaadse_call_id),
  };
}

function extractProviderStatus(item: Record<string, unknown>): string {
  return (
    asStr(item.connectivity_status) ||
    asStr(item.completion_status) ||
    asStr(item.call_status) ||
    asStr(item.interaction_status) ||
    asStr(item.outcome) ||
    asStr(item.status) ||
    ''
  );
}

let reconcileInFlight: Promise<ReconcileSummary> | null = null;

export function reconcileStaleDialingCalls(options?: {
  force?: boolean;
  now?: Date;
}): Promise<ReconcileSummary> {
  if (reconcileInFlight) return reconcileInFlight;
  reconcileInFlight = runReconcile(options).finally(() => {
    reconcileInFlight = null;
  });
  return reconcileInFlight;
}

async function runReconcile(options?: {
  force?: boolean;
  now?: Date;
}): Promise<ReconcileSummary> {
  const nowMs = (options?.now ?? new Date()).getTime();
  const force = Boolean(options?.force);

  const activeCalls = await listActiveDialingCalls(100);

  const summary: ReconcileSummary = {
    checked: 0,
    reconciled: 0,
    timedOut: 0,
    stillActive: 0,
    interactionsFound: 0,
    analyticsError: null,
    details: [],
  };

  if (activeCalls.length === 0) return summary;

  const candidates = activeCalls.filter((c) => {
    if (force) return true;
    const refMs = Date.parse(c.called_at || c.updated_at || c.created_at);
    return !Number.isFinite(refMs) || nowMs - refMs >= MIN_AGE_FOR_POLL_MS;
  });

  if (candidates.length === 0) {
    summary.stillActive = activeCalls.length;
    return summary;
  }

  const interactionsRes = await listSamvaadInteractions({
    limit: 40,
    includeTranscript: true,
  });

  const interactions = interactionsRes.ok ? interactionsRes.interactions : [];
  summary.interactionsFound = interactions.length;
  if (!interactionsRes.ok) {
    summary.analyticsError = `HTTP ${interactionsRes.status}: ${interactionsRes.error}`;
  }

  for (const call of candidates) {
    summary.checked++;
    const refMs = Date.parse(call.called_at || call.updated_at || call.created_at);
    const ageMs = Number.isFinite(refMs) ? Math.max(0, nowMs - refMs) : MAX_DIALING_AGE_MS + 1;

    const matchedInteraction = interactions.find((item) => {
      const ids = extractInteractionIds(item);
      if (ids.yaadseCallId && ids.yaadseCallId === call.id) return true;
      if (call.provider_attempt_id && ids.attemptId && ids.attemptId === call.provider_attempt_id) {
        return true;
      }
      if (
        call.provider_interaction_id &&
        ids.interactionId &&
        ids.interactionId === call.provider_interaction_id
      ) {
        return true;
      }
      return false;
    });

    if (matchedInteraction) {
      const rawStatus = extractProviderStatus(matchedInteraction);
      const ids = extractInteractionIds(matchedInteraction);

      if (rawStatus && !isProviderStatusInProgress(rawStatus)) {
        const normalizedPayload: Record<string, unknown> = {
          ...matchedInteraction,
          attempt_id: ids.attemptId || call.provider_attempt_id,
          interaction_id: ids.interactionId || call.provider_interaction_id,
          metadata: {
            ...asObj(matchedInteraction.metadata ?? matchedInteraction.webhook_metadata),
            yaadse_call_id: call.id,
            elder_id: call.elder_uuid,
          },
        };

        const outcome = await processProviderCallOutcome({
          payload: normalizedPayload,
          verifyMode: 'analytics_poll',
          existingCallOverride: call,
          eventKeyOverride: `analytics:${ids.interactionId || call.provider_attempt_id || call.id}:${rawStatus}`,
        });

        summary.reconciled++;
        summary.details.push({
          call_id: call.id,
          attempt_id: call.provider_attempt_id,
          action: 'reconciled',
          provider_status: rawStatus,
          mapped_status:
            typeof outcome.body.call_status === 'string' ? outcome.body.call_status : null,
        });
        continue;
      }

      if (ageMs < MAX_DIALING_AGE_MS) {
        summary.stillActive++;
        summary.details.push({
          call_id: call.id,
          attempt_id: call.provider_attempt_id,
          action: 'still_active',
          provider_status: rawStatus || 'in_progress',
          mapped_status: null,
        });
        continue;
      }
    } else if (ageMs < MAX_DIALING_AGE_MS) {
      summary.stillActive++;
      summary.details.push({
        call_id: call.id,
        attempt_id: call.provider_attempt_id,
        action: 'still_active',
        provider_status: null,
        mapped_status: null,
      });
      continue;
    }

    // Hard ceiling reached (> 5m in dialing/connected): fail cleanly so queue never deadlocks
    await updateCallById(call.id, {
      call_status: 'failed',
      connectivity_status: call.connectivity_status ?? 'timeout',
      summary:
        'Call timed out awaiting completion update from Sarvam Samvaad (webhook did not arrive).',
      raw_model_error:
        'Timed out after 5 minutes in dialing state. Check SARVAM_CONNECTION_ID, SARVAM_AGENT_PHONE_NUMBER, DND/carrier reachability, and webhook URL.',
      review_status: 'needs_review',
      updated_at: new Date(nowMs).toISOString(),
    });

    summary.timedOut++;
    summary.details.push({
      call_id: call.id,
      attempt_id: call.provider_attempt_id,
      action: 'timed_out',
      provider_status: null,
      mapped_status: 'failed',
    });
  }

  return summary;
}
