// Sarvam Samvaad webhook & Analytics reconciliation outcome processor (Supabase-backed).
// - Verifies secret token and/or Sarvam HMAC-SHA256 on RAW body bytes
// - Duplicate-safe via unique webhook_event_key constraint
// - Prefers connectivity_status over completion_status so no_answer/busy always retry once (+15m)
// - Fetches missing transcript via Sarvam Analytics API
// - Runs Sarvam 105B summary + Sarvam Prism Decisions triage + mandatory emergency keyword backup
// - Pauses elder immediately on stop_requested
// - Tracks & closes open health_issues
// - Sends Web Push alerts for urgent, problem, and final no_answer

import {
  DEFAULT_OWNER_ID,
  createCallSlotAtomic,
  findCallByProviderAttemptId,
  findCallByProviderInteractionId,
  findCallByWebhookEventKey,
  getCallById,
  getElderById,
  insertHealthIssue,
  isUuid,
  listCalls,
  newId,
  pauseElder,
  resolveOpenIssuesForElder,
  updateCallById,
  type CallRecord,
} from './store.ts';
import { verifyIncomingWebhook } from './webhookVerify.ts';
import {
  detectStopRequestKeyword,
  detectUrgentKeyword,
  summarizeTranscriptWithSarvam105B,
  type MedicineTakenValue,
} from './sarvam/sarvam105b.ts';
import { classifyCallWithPrism } from './sarvam/prism.ts';
import {
  combineTriageWithKeywordBackup,
  normalizeSupportedLanguageCode,
} from './sarvam/languages.ts';
import { fetchSarvamInteractionTranscript } from './sarvam/samvaad.ts';
import { dispatchLocalPushAlerts } from './push.ts';
import { ensureCallEmbeddings } from './sarvam/vectorStore.ts';
import { trimWebhookPayload } from './security.ts';
import { DatabaseNotConfiguredError, DatabaseOperationError } from './supabase.ts';

const RETRY_DELAY_MINUTES = 15;

function normalizeTranscript(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (!Array.isArray(raw)) return '';
  const lines: string[] = [];
  for (const turn of raw) {
    if (!turn || typeof turn !== 'object') continue;
    const t = turn as Record<string, unknown>;
    const roleRaw = typeof t.role === 'string' ? t.role.toLowerCase() : 'speaker';
    const role = roleRaw === 'assistant' || roleRaw === 'agent' ? 'YaadSe' : 'Elder';
    const text =
      (typeof t.text === 'string' && t.text.trim()) ||
      (typeof t.en_text === 'string' && t.en_text.trim()) ||
      (typeof t.content === 'string' && t.content.trim()) ||
      (typeof t.message === 'string' && t.message.trim()) ||
      '';
    if (text) lines.push(`${role}: ${text}`);
  }
  return lines.join('\n').trim();
}

function parseBool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    if (s === 'true' || s === 'yes' || s === '1') return true;
    if (s === 'false' || s === 'no' || s === '0') return false;
  }
  return null;
}

function parseMedicineTaken(v: unknown): MedicineTakenValue | null {
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  if (s === 'yes' || s === 'taken' || s === 'true') return 'yes';
  if (s === 'no' || s === 'not_taken' || s === 'skipped' || s === 'false') return 'no';
  if (s === 'unclear' || s === 'unknown') return 'unclear';
  return null;
}

export function isProviderStatusInProgress(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  if (!s) return true;
  return (
    s === 'dialing' ||
    s === 'ringing' ||
    s === 'initiated' ||
    s === 'queued' ||
    s === 'pending' ||
    s === 'in_progress' ||
    s === 'in-progress' ||
    s === 'ongoing' ||
    s === 'active' ||
    s === 'started'
  );
}

export function mapCallStatus(raw: string): 'connected' | 'no_answer' | 'busy' | 'failed' | 'completed' {
  const s = raw.trim().toLowerCase();
  if (
    s.includes('no_answer') ||
    s.includes('no-answer') ||
    s.includes('unanswered') ||
    s.includes('did_not_answer') ||
    s.includes('not_answered') ||
    s.includes('ring_timeout') ||
    s.includes('timeout')
  ) {
    return 'no_answer';
  }
  if (s.includes('busy')) return 'busy';
  if (
    s.includes('not_connected') ||
    s.includes('not-connected') ||
    s.includes('fail') ||
    s.includes('error') ||
    s.includes('rejected') ||
    s.includes('cancel') ||
    s.includes('unreachable') ||
    s.includes('invalid')
  ) {
    return 'failed';
  }
  if (
    s.includes('partial') ||
    s.includes('connect') ||
    s.includes('complete') ||
    s.includes('ended') ||
    s.includes('finish') ||
    s.includes('success')
  ) {
    return 'completed';
  }
  return 'completed';
}

function cleanStr(v: unknown, maxLen: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  if (!s || s.toLowerCase() === 'null' || s.toLowerCase() === 'none') return null;
  return s.slice(0, maxLen);
}

export async function handleSamvaadWebhook(params: {
  rawBody: string;
  queryToken: string | null;
  headerToken: string | null;
  authHeader: string | null;
  signatureHeader: string | null;
  timestampHeader: string | null;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const verify = verifyIncomingWebhook({
    rawBody: params.rawBody,
    queryToken: params.queryToken,
    headerToken: params.headerToken,
    authHeader: params.authHeader,
    signatureHeader: params.signatureHeader,
    timestampHeader: params.timestampHeader,
  });

  if (!verify.ok) {
    return { status: 401, body: { ok: false, error: verify.reason } };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(params.rawBody) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { ok: false, error: 'Invalid JSON payload.' } };
  }

  try {
    return await processProviderCallOutcome({
      payload,
      verifyMode: verify.mode,
    });
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return { status: 503, body: { ok: false, code: err.code, error: err.message } };
    }
    if (err instanceof DatabaseOperationError) {
      return { status: err.status, body: { ok: false, code: err.code, error: err.message } };
    }
    console.error('[yaadse] Webhook processing error:', err instanceof Error ? err.message : err);
    return { status: 500, body: { ok: false, error: 'Webhook processing failed.' } };
  }
}

export async function processProviderCallOutcome(params: {
  payload: Record<string, unknown>;
  verifyMode: 'token' | 'hmac' | 'token+hmac' | 'analytics_poll';
  existingCallOverride?: CallRecord;
  eventKeyOverride?: string;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { payload, verifyMode } = params;

  const attemptId =
    cleanStr(payload.attempt_id, 128) ||
    cleanStr((payload.attempt as Record<string, unknown> | undefined)?.id, 128);
  const interactionId =
    cleanStr(payload.interaction_id, 128) ||
    cleanStr((payload.interaction as Record<string, unknown> | undefined)?.id, 128);
  const eventType =
    cleanStr(payload.event_type, 80) || cleanStr(payload.event, 80) || 'call.completed';

  const metadata = (
    payload.metadata && typeof payload.metadata === 'object'
      ? payload.metadata
      : payload.webhook_metadata && typeof payload.webhook_metadata === 'object'
        ? payload.webhook_metadata
        : {}
  ) as Record<string, unknown>;

  const rawCallId = cleanStr(metadata.yaadse_call_id, 64);
  const yaadseCallId = rawCallId && isUuid(rawCallId) ? rawCallId : null;

  const eventKey =
    params.eventKeyOverride ||
    `${eventType}:${interactionId || attemptId || yaadseCallId || 'unknown'}:${
      cleanStr(payload.connectivity_status, 40) ||
      cleanStr(payload.completion_status, 40) ||
      cleanStr(payload.status, 40) ||
      'done'
    }`;

  // Duplicate safety check: only skip if we already processed a full outcome for this event key,
  // allowing a later webhook/poll WITH a transcript or outputs to upgrade a transcript-less record.
  const dup = await findCallByWebhookEventKey(eventKey);
  const incomingHasTranscript = Boolean(
    normalizeTranscript(
      payload.interaction_transcript ??
        payload.transcript ??
        payload.messages ??
        payload.conversation_transcript ??
        payload.turns ??
        payload.conversation
    )
  );
  if (
    dup &&
    (dup.outputs_source !== 'none' ||
      Boolean(dup.transcript) ||
      dup.call_status === 'no_answer' ||
      dup.call_status === 'busy' ||
      dup.call_status === 'failed' ||
      !incomingHasTranscript)
  ) {
    return { status: 200, body: { ok: true, duplicate: true, call_id: dup.id } };
  }

  // Locate existing call created by start-call / cron
  let existingCall: CallRecord | undefined = params.existingCallOverride ?? dup ?? undefined;
  if (!existingCall && yaadseCallId) {
    existingCall = (await getCallById(yaadseCallId)) ?? undefined;
  }
  if (!existingCall && attemptId) {
    existingCall = (await findCallByProviderAttemptId(attemptId)) ?? undefined;
  }
  if (!existingCall && interactionId) {
    existingCall = (await findCallByProviderInteractionId(interactionId)) ?? undefined;
  }

  const rawMetaElderId = cleanStr(metadata.elder_id, 64);
  const elderUuid =
    existingCall?.elder_uuid ?? (rawMetaElderId && isUuid(rawMetaElderId) ? rawMetaElderId : null);

  const elder = elderUuid ? await getElderById(elderUuid) : null;
  const elderDisplayName = elder?.display_name || elder?.full_name || 'your parent';
  const ownerId = existingCall?.owner_id || elder?.owner_id || DEFAULT_OWNER_ID;

  // Prefer completion_status / call_status / connectivity_status accurately
  const rawStatus =
    cleanStr(payload.connectivity_status, 60) ||
    cleanStr(payload.completion_status, 60) ||
    cleanStr(payload.call_status, 60) ||
    cleanStr(payload.interaction_status, 60) ||
    cleanStr(payload.status, 60) ||
    'completed';

  let transcript = normalizeTranscript(
    payload.interaction_transcript ??
      payload.transcript ??
      payload.messages ??
      payload.conversation_transcript ??
      payload.turns ??
      payload.conversation
  );

  const durationSecondsRaw = payload.duration_seconds ?? payload.duration;
  const parsedDuration =
    typeof durationSecondsRaw === 'number'
      ? durationSecondsRaw
      : typeof durationSecondsRaw === 'string' && durationSecondsRaw.trim()
        ? Number(durationSecondsRaw)
        : NaN;
  const durationSeconds =
    Number.isFinite(parsedDuration) && parsedDuration >= 0 ? Math.round(parsedDuration) : null;

  const rawOutputs = (
    payload.final_agent_variables ||
    payload.output_variables ||
    payload.output_agent_variables ||
    payload.extracted_variables ||
    payload.agent_variables ||
    payload.outputs ||
    {}
  ) as Record<string, unknown>;

  const hasOutputsObject = Object.keys(rawOutputs).length > 0;
  const hasEndedTimestamp = Boolean(
    cleanStr(payload.end_datetime, 64) ||
      cleanStr(payload.call_end_timestamp, 64) ||
      cleanStr(payload.ended_at, 64)
  );

  // If webhook/poll only reports an intermediate dialing/ringing/in-progress event without transcript or end timestamp,
  // update tracking IDs/status in place without finalizing the call or consuming a completion key.
  if (
    isProviderStatusInProgress(rawStatus) &&
    !transcript &&
    !hasEndedTimestamp &&
    (durationSeconds === null || durationSeconds === 0) &&
    !hasOutputsObject
  ) {
    const intermediateStatus = rawStatus.toLowerCase().includes('connect') ? 'connected' : 'dialing';
    if (existingCall) {
      await updateCallById(existingCall.id, {
        call_status: intermediateStatus,
        connectivity_status: rawStatus,
        ...(attemptId ? { provider_attempt_id: attemptId } : {}),
        ...(interactionId ? { provider_interaction_id: interactionId } : {}),
        updated_at: new Date().toISOString(),
      });
    }
    return {
      status: 200,
      body: {
        ok: true,
        in_progress: true,
        verify_mode: verifyMode,
        call_id: existingCall?.id ?? null,
        call_status: intermediateStatus,
      },
    };
  }

  const mappedStatus = mapCallStatus(rawStatus);

  let transcriptSource: 'webhook' | 'analytics_api' | 'none' = transcript ? 'webhook' : 'none';
  let transcriptFetchError: string | null = null;

  const canFetchTranscript =
    !transcript &&
    Boolean(interactionId) &&
    mappedStatus !== 'no_answer' &&
    mappedStatus !== 'busy';

  if (canFetchTranscript && interactionId) {
    const fetched = await fetchSarvamInteractionTranscript({
      interactionId,
      appIdOverride: cleanStr(payload.app_id, 128),
    });
    if (fetched.ok) {
      const normalized = normalizeTranscript(fetched.messages);
      if (normalized) {
        transcript = normalized;
        transcriptSource = 'analytics_api';
      }
    } else {
      transcriptFetchError = fetched.error;
    }
  }

  let medicineTaken = parseMedicineTaken(rawOutputs.medicine_taken);
  let summary = cleanStr(rawOutputs.summary, 400);
  let mood = cleanStr(rawOutputs.mood, 160);
  let food = cleanStr(rawOutputs.food, 160);
  let problem = cleanStr(rawOutputs.problem, 240);
  let urgent = parseBool(rawOutputs.urgent);
  let stopRequested = parseBool(rawOutputs.stop_requested) ?? false;
  let problemResolved = parseBool(rawOutputs.problem_resolved) ?? false;

  const urgentKeywordHit = transcript ? detectUrgentKeyword(transcript) : null;
  const stopKeywordHit = transcript ? detectStopRequestKeyword(transcript) : null;

  let outputsSource: 'samvaad_outputs' | 'sarvam_105b' | 'hybrid' | 'none' = 'none';
  let reviewStatus: 'ready' | 'needs_review' = 'ready';
  let rawModelError: string | null = null;

  const outputsComplete = medicineTaken !== null && summary !== null && urgent !== null;

  const rawFailureReason =
    cleanStr(payload.error_message, 260) ||
    cleanStr(payload.failure_reason, 260) ||
    cleanStr(payload.disconnect_reason, 260) ||
    cleanStr(payload.reason, 260);
  const failureReason =
    rawFailureReason && rawFailureReason.toUpperCase() !== 'NO_FAILURE_REASON'
      ? rawFailureReason
      : null;

  if (mappedStatus === 'no_answer' || mappedStatus === 'busy' || mappedStatus === 'failed') {
    outputsSource = 'none';
    medicineTaken = 'unclear';
    summary =
      mappedStatus === 'no_answer'
        ? 'Call was not answered.'
        : mappedStatus === 'busy'
          ? 'Phone line was busy.'
          : failureReason
            ? `Call failed: ${failureReason}`
            : 'Call attempt failed to connect.';
    rawModelError = mappedStatus === 'failed' ? failureReason : null;
    urgent = false;
  } else if (outputsComplete) {
    outputsSource = 'samvaad_outputs';
  } else if (transcript) {
    const ai = await summarizeTranscriptWithSarvam105B({
      transcript,
      medicineName: existingCall?.medicine_name ?? cleanStr(metadata.medicine_name, 120),
      lastProblem: existingCall?.last_problem_sent ?? cleanStr(metadata.last_problem, 240),
    });
    outputsSource =
      medicineTaken !== null || summary !== null || mood !== null || food !== null
        ? 'hybrid'
        : 'sarvam_105b';
    reviewStatus = ai.reviewStatus;
    rawModelError = ai.rawError;

    medicineTaken = medicineTaken ?? ai.output.medicine_taken;
    summary = summary ?? ai.output.summary;
    mood = mood ?? ai.output.mood;
    food = food ?? ai.output.food;
    problem = problem ?? ai.output.problem;
    urgent = Boolean(urgent) || ai.output.urgent;
    stopRequested = stopRequested || ai.output.stop_requested;
    problemResolved = problemResolved || ai.output.problem_resolved;
  } else {
    reviewStatus = 'needs_review';
    outputsSource = 'none';
    rawModelError = transcriptFetchError
      ? `Webhook had no inline transcript and Analytics API fetch failed: ${transcriptFetchError}`
      : 'Webhook had neither complete outputs nor a transcript.';
  }

  const finalStopRequested = stopRequested || stopKeywordHit !== null;
  const finalProblem =
    problem ??
    (urgentKeywordHit ? `Urgent phrase mentioned in transcript ("${urgentKeywordHit}").` : null);
  const finalMedicineTaken: MedicineTakenValue = medicineTaken ?? 'unclear';

  const isMissedAttempt =
    mappedStatus === 'no_answer' || mappedStatus === 'busy' || mappedStatus === 'failed';
  const prismResult = isMissedAttempt
    ? { answer: null, error: null }
    : await classifyCallWithPrism({
        transcript,
        summary,
        medicineTaken: finalMedicineTaken,
        problem: finalProblem,
      });

  const triage = isMissedAttempt
    ? {
        triage_level: 'follow-up' as const,
        triage_confidence: null,
        triage_probabilities: null,
        triage_source: 'none' as const,
        urgent: false,
      }
    : combineTriageWithKeywordBackup({
        prism: prismResult.answer,
        urgentKeywordHit,
        modelUrgent: Boolean(urgent),
        hasProblem: Boolean(finalProblem),
        medicineTaken: finalMedicineTaken,
      });

  const finalUrgent = Boolean(urgent) || urgentKeywordHit !== null || triage.urgent;

  const attemptNumber = existingCall?.attempt_number ?? 1;
  const shouldScheduleRetry =
    (mappedStatus === 'no_answer' || mappedStatus === 'busy') && attemptNumber === 1;
  const retryScheduledAt = shouldScheduleRetry
    ? new Date(Date.now() + RETRY_DELAY_MINUTES * 60 * 1000).toISOString()
    : null;

  const nowIso = new Date().toISOString();
  let savedCall: CallRecord | null = null;

  if (existingCall) {
    savedCall = await updateCallById(existingCall.id, {
      webhook_event_key: eventKey,
      ...(attemptId ? { provider_attempt_id: attemptId } : {}),
      ...(interactionId ? { provider_interaction_id: interactionId } : {}),
      call_status: mappedStatus,
      connectivity_status: rawStatus,
      transcript: transcript || '',
      duration_seconds: durationSeconds,
      medicine_taken: finalMedicineTaken,
      summary,
      mood,
      food,
      problem: finalProblem,
      urgent: finalUrgent,
      urgent_keyword_hit: urgentKeywordHit,
      triage_level: triage.triage_level,
      triage_confidence: triage.triage_confidence,
      triage_probabilities: triage.triage_probabilities,
      triage_source: triage.triage_source,
      stop_requested: finalStopRequested,
      review_status: reviewStatus,
      outputs_source: outputsSource,
      raw_model_error: rawModelError,
      retry_scheduled_at: retryScheduledAt,
      raw_webhook_payload: trimWebhookPayload(payload),
      updated_at: nowIso,
    });
  } else {
    const record: CallRecord = {
      id: newId(),
      owner_id: ownerId,
      elder_id: elderUuid ?? 'unknown',
      elder_uuid: elderUuid,
      medicine_id: null,
      call_time_id: null,
      medicine_name: cleanStr(metadata.medicine_name, 120) ?? 'Reminder call',
      medicine_note: null,
      transcript: transcript || '',
      language:
        normalizeSupportedLanguageCode(cleanStr(metadata.preferred_language, 30)) ?? 'hi-IN',
      called_at: nowIso,
      dose_date: null,
      scheduled_time_hhmm: null,
      duration_seconds: durationSeconds,
      attempts: 1,
      attempt_number: 1,
      is_retry: false,
      retry_of_call_id: null,
      retry_scheduled_at: retryScheduledAt,
      call_status: mappedStatus,
      connectivity_status: rawStatus,
      provider_attempt_id: attemptId,
      provider_interaction_id: interactionId,
      webhook_event_key: eventKey,
      medicine_taken: finalMedicineTaken,
      summary,
      mood,
      food,
      problem: finalProblem,
      urgent: finalUrgent,
      urgent_keyword_hit: urgentKeywordHit,
      triage_level: triage.triage_level,
      triage_confidence: triage.triage_confidence,
      triage_probabilities: triage.triage_probabilities,
      triage_source: triage.triage_source,
      stop_requested: finalStopRequested,
      review_status: reviewStatus,
      outputs_source: outputsSource,
      raw_model_error: rawModelError,
      last_problem_sent: null,
      push_sent_at: null,
      raw_webhook_payload: trimWebhookPayload(payload),
      is_test_data: false,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const inserted = await createCallSlotAtomic(record);
    if (inserted.duplicate) {
      return { status: 200, body: { ok: true, duplicate: true, call_id: null } };
    }
    savedCall = inserted.call;
  }

  const savedCallId = savedCall?.id ?? existingCall?.id ?? newId();

  // Stop-requested rule: immediately pause future calls for this elder
  if (finalStopRequested && elderUuid) {
    await pauseElder(
      elderUuid,
      stopKeywordHit
        ? `Elder asked to stop calls ("${stopKeywordHit}").`
        : 'Elder asked to stop future calls during check-in.',
      nowIso
    );
  }

  // Follow-up health problem memory
  if (problemResolved && elderUuid) {
    await resolveOpenIssuesForElder(
      elderUuid,
      savedCallId,
      'Elder confirmed feeling better on follow-up call.',
      nowIso
    );
  }
  if (finalProblem && elderUuid) {
    await insertHealthIssue({
      id: newId(),
      owner_id: ownerId,
      elder_id: elderUuid,
      source_call_id: isUuid(savedCallId) ? savedCallId : null,
      resolved_call_id: null,
      summary: finalProblem,
      severity: finalUrgent ? 'urgent' : 'problem',
      status: 'open',
      reported_at: nowIso,
      resolved_at: null,
      resolution_note: null,
    });
  }

  // Web Push alerts for urgent, problem, and final no_answer
  const isFinalNoAnswer =
    (mappedStatus === 'no_answer' || mappedStatus === 'busy') && attemptNumber >= 2;
  const shouldSendPush =
    !existingCall?.push_sent_at &&
    (finalUrgent || Boolean(finalProblem) || isFinalNoAnswer);

  let pushResult = { sent: 0, failed: 0, deactivated: 0 };
  if (shouldSendPush) {
    const kind = finalUrgent ? 'urgent' : finalProblem ? 'problem' : 'no_answer';
    const title = finalUrgent
      ? `Urgent: Call ${elderDisplayName} now`
      : finalProblem
        ? `Check in with ${elderDisplayName}`
        : `No answer from ${elderDisplayName}`;
    const body = finalUrgent
      ? `${finalProblem ?? 'Urgent concern reported.'} Call directly now (emergency: 112).`
      : finalProblem
        ? finalProblem
        : `YaadSe tried twice without reaching ${elderDisplayName}. Please call when you can.`;

    pushResult = await dispatchLocalPushAlerts({
      elderId: elderUuid,
      ownerId,
      payload: {
        title,
        body,
        tag: `yaadse-${kind}-${savedCallId}`,
        url: '/dashboard',
        urgency: 'high',
        kind,
      },
    });

    if (pushResult.sent > 0) {
      await updateCallById(savedCallId, { push_sent_at: new Date().toISOString() });
    }
  }

  // Index call & problem vectors online for History semantic search & recurrence detection
  if (savedCall) {
    void listCalls({ ownerId, limit: 40 })
      .then((res) =>
        ensureCallEmbeddings([
          savedCall!,
          ...res.calls.filter((c) => c.id !== savedCall!.id),
        ])
      )
      .catch(() => undefined);
  }

  return {
    status: 200,
    body: {
      ok: true,
      verify_mode: verifyMode,
      call_id: savedCallId,
      call_status: mappedStatus,
      outputs_source: outputsSource,
      transcript_source: transcriptSource,
      triage_level: triage.triage_level,
      triage_source: triage.triage_source,
      urgent: finalUrgent,
      stop_requested: finalStopRequested,
      retry_scheduled: shouldScheduleRetry,
      push_sent: pushResult.sent,
    },
  };
}
