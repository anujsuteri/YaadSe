// Analytics polling & timeout reconciliation for in-flight ('dialing' / 'connected') calls.
// Uses BOTH Sarvam Analytics `/attempts` (which links `attempt_id` -> `interaction_id` & `connectivity_status`)
// AND `/interactions` (which returns transcripts, end timestamps, duration, and output variables),
// plus elder phone + called_at timestamp fallback matching so calls always update on screen even without webhooks.

import { getEldersByIds, listActiveDialingCalls, updateCallById, type CallRecord } from './store.ts';
import {
  fetchSarvamInteractionTranscript,
  listSamvaadAttempts,
  listSamvaadInteractions,
} from './sarvam/samvaad.ts';
import {
  isProviderStatusInProgress,
  processProviderCallOutcome,
} from './webhookHandler.ts';

export const MIN_AGE_FOR_POLL_MS = 8_000;
export const MAX_DIALING_AGE_MS = 5 * 60 * 1000;

export interface ReconcileSummary {
  checked: number;
  reconciled: number;
  timedOut: number;
  stillActive: number;
  interactionsFound: number;
  attemptsFound: number;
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

function normalizeLast10Digits(raw: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function extractPhoneDigits(item: Record<string, unknown>): string {
  const userCfg = asObj(item.user_config);
  const raw =
    asStr(item.user_contact) ||
    asStr(item.user_phone_number) ||
    asStr(item.phone_number) ||
    asStr(item.to_number) ||
    asStr(userCfg.user_phone_number);
  return normalizeLast10Digits(raw);
}

function extractTimestampMs(item: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const val = asStr(item[k]);
    if (val) {
      const ms = Date.parse(val);
      if (Number.isFinite(ms)) return ms;
    }
  }
  return null;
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
    interactionId:
      asStr(item.interaction_id) ||
      asStr(interactionObj.interaction_id) ||
      asStr(interactionObj.id) ||
      (asStr(item.id)?.includes('/') ? asStr(item.id) : null),
    attemptId:
      asStr(item.attempt_id) ||
      asStr(item.call_attempt_id) ||
      asStr(attemptObj.attempt_id) ||
      asStr(attemptObj.id),
    yaadseCallId: asStr(meta.yaadse_call_id),
  };
}

function extractProviderStatus(item: Record<string, unknown>): string {
  return (
    asStr(item.completion_status) ||
    asStr(item.interaction_status) ||
    asStr(item.connectivity_status) ||
    asStr(item.call_status) ||
    asStr(item.outcome) ||
    asStr(item.status) ||
    asStr(item.state) ||
    ''
  );
}

function hasTranscriptData(item: Record<string, unknown>): boolean {
  const raw =
    item.interaction_transcript ??
    item.transcript ??
    item.messages ??
    item.conversation_transcript ??
    item.turns ??
    item.conversation;
  if (typeof raw === 'string') return raw.trim().length > 0;
  return Array.isArray(raw) && raw.length > 0;
}

function hasInteractionFinished(item: Record<string, unknown>): boolean {
  const endMs = extractTimestampMs(item, [
    'end_datetime',
    'call_end_timestamp',
    'ended_at',
    'completed_at',
  ]);
  if (endMs !== null) return true;

  const rawStatus = extractProviderStatus(item);
  if (rawStatus && isProviderStatusInProgress(rawStatus)) {
    return false;
  }

  const durRaw = item.duration_seconds ?? item.duration;
  const dur =
    typeof durRaw === 'number'
      ? durRaw
      : typeof durRaw === 'string' && durRaw.trim()
        ? Number(durRaw)
        : NaN;
  if (Number.isFinite(dur) && dur > 0) return true;

  if (hasTranscriptData(item)) return true;

  if (rawStatus && !isProviderStatusInProgress(rawStatus)) {
    // 'connected' alone without end_datetime/duration/transcript means wait unless status explicitly indicates ended
    const s = rawStatus.toLowerCase();
    if (s !== 'connected') return true;
  }

  return false;
}

function matchesPhoneAndTimeWindow(
  item: Record<string, unknown>,
  call: CallRecord,
  elderPhoneLast10: string
): boolean {
  if (!elderPhoneLast10) return false;
  const itemPhone = extractPhoneDigits(item);
  if (!itemPhone || itemPhone !== elderPhoneLast10) return false;

  const callMs = Date.parse(call.called_at || call.created_at);
  const itemStartMs = extractTimestampMs(item, [
    'start_datetime',
    'started_at',
    'created_at',
    'timestamp',
  ]);
  if (!Number.isFinite(callMs) || itemStartMs === null) return false;
  const diffMs = itemStartMs - callMs;
  return diffMs >= -90_000 && diffMs <= 5 * 60_000;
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
    attemptsFound: 0,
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

  const [attemptsRes, interactionsRes, eldersMap] = await Promise.all([
    listSamvaadAttempts({ limit: 50 }).catch(() => ({
      ok: false as const,
      status: 500,
      error: 'Attempts query failed.',
    })),
    listSamvaadInteractions({ limit: 50, includeTranscript: true }).catch(() => ({
      ok: false as const,
      status: 500,
      error: 'Interactions query failed.',
    })),
    getEldersByIds(candidates.map((c) => c.elder_uuid ?? '').filter(Boolean)).catch(
      () => new Map()
    ),
  ]);

  const attempts = attemptsRes.ok ? attemptsRes.attempts : [];
  const interactions = interactionsRes.ok ? interactionsRes.interactions : [];
  summary.attemptsFound = attempts.length;
  summary.interactionsFound = interactions.length;

  if (!interactionsRes.ok) {
    summary.analyticsError = `HTTP ${interactionsRes.status}: ${interactionsRes.error}`;
  } else if (!attemptsRes.ok) {
    summary.analyticsError = `Attempts HTTP ${attemptsRes.status}: ${attemptsRes.error}`;
  }

  for (const call of candidates) {
    summary.checked++;
    const refMs = Date.parse(call.called_at || call.updated_at || call.created_at);
    const ageMs = Number.isFinite(refMs) ? Math.max(0, nowMs - refMs) : MAX_DIALING_AGE_MS + 1;
    const elderPhoneLast10 = normalizeLast10Digits(
      (call.elder_uuid ? eldersMap.get(call.elder_uuid)?.phone_e164 : null) ?? null
    );

    // 1. Match attempt by provider_attempt_id (or fallback yaadse_call_id / phone+time)
    const matchedAttempt = attempts.find((att) => {
      const ids = extractInteractionIds(att);
      if (ids.yaadseCallId && ids.yaadseCallId === call.id) return true;
      if (call.provider_attempt_id && ids.attemptId && ids.attemptId === call.provider_attempt_id) {
        return true;
      }
      if (call.provider_interaction_id && ids.interactionId && ids.interactionId === call.provider_interaction_id) {
        return true;
      }
      return matchesPhoneAndTimeWindow(att, call, elderPhoneLast10);
    });

    const attemptIds = matchedAttempt ? extractInteractionIds(matchedAttempt) : null;
    const linkedInteractionId =
      call.provider_interaction_id || attemptIds?.interactionId || null;

    // 2. Link interaction_id and live 'connected' status early if discovered via /attempts
    if (
      matchedAttempt &&
      attemptIds?.interactionId &&
      (call.provider_interaction_id !== attemptIds.interactionId || call.call_status === 'dialing')
    ) {
      const attConnectivity = asStr(matchedAttempt.connectivity_status)?.toLowerCase() ?? '';
      if (attConnectivity === 'connected') {
        await updateCallById(call.id, {
          call_status: 'connected',
          connectivity_status: attConnectivity,
          provider_interaction_id: attemptIds.interactionId,
          updated_at: new Date(nowMs).toISOString(),
        }).catch(() => undefined);
      }
    }

    // 3. Match interaction in /interactions by linked interaction_id, attempt_id, metadata, or phone+time
    const matchedInteraction = interactions.find((item) => {
      const ids = extractInteractionIds(item);
      if (ids.yaadseCallId && ids.yaadseCallId === call.id) return true;
      if (linkedInteractionId && ids.interactionId && ids.interactionId === linkedInteractionId) {
        return true;
      }
      if (call.provider_attempt_id && ids.attemptId && ids.attemptId === call.provider_attempt_id) {
        return true;
      }
      return matchesPhoneAndTimeWindow(item, call, elderPhoneLast10);
    });

    if (matchedInteraction && hasInteractionFinished(matchedInteraction)) {
      const rawStatus = extractProviderStatus(matchedInteraction) || 'completed';
      const ids = extractInteractionIds(matchedInteraction);
      const normalizedPayload: Record<string, unknown> = {
        ...(matchedAttempt ?? {}),
        ...matchedInteraction,
        attempt_id: ids.attemptId || attemptIds?.attemptId || call.provider_attempt_id,
        interaction_id: ids.interactionId || linkedInteractionId,
        completion_status:
          asStr(matchedInteraction.completion_status) ||
          asStr(matchedInteraction.interaction_status) ||
          (rawStatus === 'connected' ? 'completed' : rawStatus),
        metadata: {
          ...asObj(matchedAttempt?.metadata ?? matchedAttempt?.webhook_metadata),
          ...asObj(matchedInteraction.metadata ?? matchedInteraction.webhook_metadata),
          yaadse_call_id: call.id,
          elder_id: call.elder_uuid,
        },
      };

      const outcome = await processProviderCallOutcome({
        payload: normalizedPayload,
        verifyMode: 'analytics_poll',
        existingCallOverride: call,
        eventKeyOverride: `analytics:${ids.interactionId || call.provider_attempt_id || call.id}:completed`,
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

    // 4. Handle failed / no_answer / busy attempts that never produce an interaction row
    if (matchedAttempt) {
      const rawAttStatus =
        asStr(matchedAttempt.connectivity_status) ||
        asStr(matchedAttempt.status) ||
        '';
      const s = rawAttStatus.toLowerCase();

      const isAttemptFinalFailure =
        s &&
        !isProviderStatusInProgress(s) &&
        s !== 'connected';

      if (isAttemptFinalFailure) {
        const normalizedPayload: Record<string, unknown> = {
          ...matchedAttempt,
          attempt_id: attemptIds?.attemptId || call.provider_attempt_id,
          interaction_id: linkedInteractionId,
          metadata: {
            ...asObj(matchedAttempt.metadata ?? matchedAttempt.webhook_metadata),
            yaadse_call_id: call.id,
            elder_id: call.elder_uuid,
          },
        };
        const outcome = await processProviderCallOutcome({
          payload: normalizedPayload,
          verifyMode: 'analytics_poll',
          existingCallOverride: call,
          eventKeyOverride: `analytics:${call.provider_attempt_id || call.id}:${rawAttStatus}`,
        });

        summary.reconciled++;
        summary.details.push({
          call_id: call.id,
          attempt_id: call.provider_attempt_id,
          action: 'reconciled',
          provider_status: rawAttStatus,
          mapped_status:
            typeof outcome.body.call_status === 'string' ? outcome.body.call_status : null,
        });
        continue;
      }

      // 5. Fallback: if connected attempt has end_datetime or has been active >= 45s without /interactions,
      // probe /transcripts/{interaction_id} directly in case /interactions lags.
      const attEndMs = extractTimestampMs(matchedAttempt, [
        'end_datetime',
        'call_end_timestamp',
        'ended_at',
      ]);
      if (linkedInteractionId && (attEndMs !== null || ageMs >= 45_000)) {
        const transcriptRes = await fetchSarvamInteractionTranscript({
          interactionId: linkedInteractionId,
        }).catch(() => ({ ok: false as const, error: 'Transcript lookup failed' }));

        if (transcriptRes.ok && transcriptRes.messages.length > 0 && (attEndMs !== null || ageMs >= 45_000)) {
          const normalizedPayload: Record<string, unknown> = {
            ...matchedAttempt,
            attempt_id: attemptIds?.attemptId || call.provider_attempt_id,
            interaction_id: linkedInteractionId,
            completion_status: 'completed',
            interaction_transcript: transcriptRes.messages,
            metadata: {
              ...asObj(matchedAttempt.metadata ?? matchedAttempt.webhook_metadata),
              yaadse_call_id: call.id,
              elder_id: call.elder_uuid,
            },
          };

          const outcome = await processProviderCallOutcome({
            payload: normalizedPayload,
            verifyMode: 'analytics_poll',
            existingCallOverride: call,
            eventKeyOverride: `analytics:${linkedInteractionId}:completed`,
          });

          summary.reconciled++;
          summary.details.push({
            call_id: call.id,
            attempt_id: call.provider_attempt_id,
            action: 'reconciled',
            provider_status: 'completed',
            mapped_status:
              typeof outcome.body.call_status === 'string' ? outcome.body.call_status : null,
          });
          continue;
        }
      }
    }

    if (ageMs < MAX_DIALING_AGE_MS) {
      summary.stillActive++;
      summary.details.push({
        call_id: call.id,
        attempt_id: call.provider_attempt_id,
        action: 'still_active',
        provider_status:
          (matchedInteraction && extractProviderStatus(matchedInteraction)) ||
          (matchedAttempt && extractProviderStatus(matchedAttempt)) ||
          'in_progress',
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
