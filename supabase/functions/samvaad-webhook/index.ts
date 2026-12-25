// Supabase Edge Function: samvaad-webhook
// Receives Sarvam Samvaad outbound call completion webhooks.
// - Verifies HMAC-SHA256 using Sarvam-Signature + Sarvam-Timestamp headers on the RAW body
// - Duplicate-safe via webhook_event_key / provider_interaction_id / provider_attempt_id
// - Extracts transcript & outputs; if any output is missing, derives them with Sarvam 105B
// - Captures stop_requested -> pauses future calls for that elder immediately
// - Schedules ONE retry (+15 min) on first no_answer / busy
// - Tracks open health_issues and closes them when problem_resolved === true
// - Triggers Web Push alerts for urgent, problem, and no_answer (after final attempt)
//
// Deploy with --no-verify-jwt (Sarvam signs via Sarvam-Signature HMAC, not Supabase JWT):
//   supabase functions deploy samvaad-webhook --no-verify-jwt

import { adminRest, jsonResponse } from '../_shared/http.ts';
import { verifySarvamWebhookSignature } from '../_shared/webhookVerify.ts';
import {
  detectStopRequestKeyword,
  detectUrgentKeyword,
  summarizeTranscriptWithSarvam105B,
  type MedicineTakenValue,
} from '../_shared/sarvam105b.ts';
import { dispatchPushAlertsForOwner } from '../_shared/push.ts';
import { fetchSarvamInteractionTranscript } from '../_shared/samvaad.ts';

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

function mapCallStatus(raw: string): 'connected' | 'no_answer' | 'busy' | 'failed' | 'completed' {
  const s = raw.trim().toLowerCase();
  if (s.includes('no_answer') || s.includes('no-answer') || s.includes('unanswered')) {
    return 'no_answer';
  }
  if (s.includes('busy')) return 'busy';
  if (s.includes('fail') || s.includes('error') || s.includes('rejected')) return 'failed';
  if (s.includes('partial') || s.includes('connect') || s.includes('complete') || s.includes('ended')) {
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

interface ExistingCallRow {
  id: string;
  owner_id: string | null;
  elder_uuid: string | null;
  elder_id: string;
  medicine_name: string | null;
  attempt_number: number;
  last_problem_sent: string | null;
  webhook_event_key: string | null;
  call_status: string;
  push_sent_at: string | null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Use POST.' }, 405);
  }

  // Read RAW body bytes before any JSON parsing (required by Sarvam HMAC spec)
  const rawBody = await req.text();
  const signingSecret = Deno.env.get('SARVAM_WEBHOOK_SECRET')?.trim() || '';
  const signatureHeader = req.headers.get('sarvam-signature');
  const timestampHeader = req.headers.get('sarvam-timestamp');

  const sigCheck = await verifySarvamWebhookSignature({
    rawBody,
    signatureHeader,
    timestampHeader,
    signingSecret,
  });

  if (!sigCheck.ok) {
    return jsonResponse({ ok: false, error: sigCheck.reason }, 401);
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload.' }, 400);
  }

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
      : (payload.webhook_metadata && typeof payload.webhook_metadata === 'object'
          ? payload.webhook_metadata
          : {})
  ) as Record<string, unknown>;

  const yaadseCallId =
    cleanStr(metadata.yaadse_call_id, 64) &&
    /^[0-9a-f-]{36}$/i.test(String(metadata.yaadse_call_id))
      ? String(metadata.yaadse_call_id)
      : null;

  const eventKey = `${eventType}:${interactionId || attemptId || yaadseCallId || 'unknown'}:${
    cleanStr(payload.connectivity_status, 40) ||
    cleanStr(payload.completion_status, 40) ||
    cleanStr(payload.status, 40) ||
    'done'
  }`;

  // Duplicate safety check
  const dupRes = await adminRest(
    `calls?select=id&webhook_event_key=eq.${encodeURIComponent(eventKey)}&limit=1`,
    { method: 'GET' }
  );
  if (dupRes.ok) {
    const dupRows = (await dupRes.json()) as Array<{ id: string }>;
    if (dupRows.length > 0) {
      return jsonResponse({ ok: true, duplicate: true, call_id: dupRows[0].id }, 200);
    }
  }

  // Locate existing call record created by start-call / cron-dispatch
  let existingCall: ExistingCallRow | null = null;
  const lookupFilters: string[] = [];
  if (yaadseCallId) lookupFilters.push(`id=eq.${encodeURIComponent(yaadseCallId)}`);
  if (attemptId) lookupFilters.push(`provider_attempt_id=eq.${encodeURIComponent(attemptId)}`);
  if (interactionId) {
    lookupFilters.push(`provider_interaction_id=eq.${encodeURIComponent(interactionId)}`);
  }

  for (const filter of lookupFilters) {
    const r = await adminRest(
      `calls?select=id,owner_id,elder_uuid,elder_id,medicine_name,attempt_number,last_problem_sent,webhook_event_key,call_status,push_sent_at&${filter}&limit=1`,
      { method: 'GET' }
    );
    if (r.ok) {
      const rows = (await r.json()) as ExistingCallRow[];
      if (rows[0]) {
        existingCall = rows[0];
        break;
      }
    }
  }

  // Also check elder fallback if webhook arrived from an outbound call created directly in Samvaad
  const elderUuid =
    existingCall?.elder_uuid ??
    (cleanStr(metadata.elder_id, 64) && /^[0-9a-f-]{36}$/i.test(String(metadata.elder_id))
      ? String(metadata.elder_id)
      : null);

  let elderDisplayName = 'your parent';
  let ownerId = existingCall?.owner_id ?? null;
  if (elderUuid) {
    const er = await adminRest(
      `elders?select=owner_id,display_name,full_name&id=eq.${encodeURIComponent(elderUuid)}&limit=1`,
      { method: 'GET' }
    );
    if (er.ok) {
      const erows = (await er.json()) as Array<{
        owner_id: string;
        display_name: string;
        full_name: string;
      }>;
      if (erows[0]) {
        ownerId = ownerId ?? erows[0].owner_id;
        elderDisplayName = erows[0].display_name || erows[0].full_name;
      }
    }
  }

  // Official outbound webhook fields: connectivity_status (connected|busy|no_answer|failed|null),
  // completion_status (completed|partial|failed), duration (seconds|null), interaction_id, app_id.
  // Prefer connectivity_status so no_answer/busy always trigger the single +15 min retry even when
  // completion_status is "failed".
  const rawStatus =
    cleanStr(payload.connectivity_status, 60) ||
    cleanStr(payload.completion_status, 60) ||
    cleanStr(payload.call_status, 60) ||
    cleanStr(payload.status, 60) ||
    'completed';
  const mappedStatus = mapCallStatus(rawStatus);

  let transcript = normalizeTranscript(
    payload.transcript ?? payload.messages ?? payload.conversation_transcript
  );
  let transcriptSource: 'webhook' | 'analytics_api' | 'none' = transcript ? 'webhook' : 'none';
  let transcriptFetchError: string | null = null;

  // Outbound webhooks do not guarantee inline transcripts; fetch via official Analytics API
  // using interaction_id whenever a call connected/completed without an inline transcript.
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

  const durationSecondsRaw = payload.duration_seconds ?? payload.duration;
  const durationSeconds =
    typeof durationSecondsRaw === 'number' && Number.isFinite(durationSecondsRaw) && durationSecondsRaw >= 0
      ? Math.round(durationSecondsRaw)
      : null;

  // Read Samvaad structured outputs (agent_variables / output_variables / extracted_variables)
  const rawOutputs = (
    payload.output_variables ||
    payload.extracted_variables ||
    payload.agent_variables ||
    payload.outputs ||
    {}
  ) as Record<string, unknown>;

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

  const outputsComplete =
    medicineTaken !== null && summary !== null && urgent !== null;

  if (mappedStatus === 'no_answer' || mappedStatus === 'busy' || mappedStatus === 'failed') {
    outputsSource = 'none';
    medicineTaken = 'unclear';
    summary =
      mappedStatus === 'no_answer'
        ? 'Call was not answered.'
        : mappedStatus === 'busy'
          ? 'Phone line was busy.'
          : 'Call attempt failed to connect.';
    urgent = false;
  } else if (outputsComplete) {
    outputsSource = 'samvaad_outputs';
  } else if (transcript) {
    // Missing or partial outputs -> derive with Sarvam 105B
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

  // Always apply keyword backups for safety
  const finalUrgent = Boolean(urgent) || urgentKeywordHit !== null;
  const finalStopRequested = stopRequested || stopKeywordHit !== null;
  const finalProblem =
    problem ??
    (urgentKeywordHit ? `Urgent phrase mentioned in transcript ("${urgentKeywordHit}").` : null);
  const finalMedicineTaken: MedicineTakenValue = medicineTaken ?? 'unclear';

  // Schedule ONE retry (+15 min) on first unanswered/busy attempt
  const attemptNumber = existingCall?.attempt_number ?? 1;
  const shouldScheduleRetry =
    (mappedStatus === 'no_answer' || mappedStatus === 'busy') && attemptNumber === 1;
  const retryScheduledAt = shouldScheduleRetry
    ? new Date(Date.now() + RETRY_DELAY_MINUTES * 60 * 1000).toISOString()
    : null;

  const callPatch: Record<string, unknown> = {
    webhook_event_key: eventKey,
    provider_attempt_id: attemptId ?? undefined,
    provider_interaction_id: interactionId ?? undefined,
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
    stop_requested: finalStopRequested,
    review_status: reviewStatus,
    outputs_source: outputsSource,
    raw_model_error: rawModelError,
    retry_scheduled_at: retryScheduledAt,
    raw_webhook_payload: payload,
  };

  let savedCallId = existingCall?.id ?? null;
  if (existingCall) {
    const updRes = await adminRest(`calls?id=eq.${encodeURIComponent(existingCall.id)}`, {
      method: 'PATCH',
      body: JSON.stringify(callPatch),
    });
    if (!updRes.ok) {
      return jsonResponse({ ok: false, error: 'Failed updating call record.' }, 500);
    }
  } else {
    const insRes = await adminRest('calls', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        ...callPatch,
        owner_id: ownerId,
        elder_id: elderUuid ?? 'unknown',
        elder_uuid: elderUuid,
        medicine_name: cleanStr(metadata.medicine_name, 120) ?? 'Reminder call',
        language: cleanStr(metadata.preferred_language, 20) === 'English' ? 'en-IN' : 'hi-IN',
        called_at: new Date().toISOString(),
        attempt_number: 1,
        attempts: 1,
      }),
    });
    if (!insRes.ok) {
      if (insRes.status === 409) {
        return jsonResponse({ ok: true, duplicate: true }, 200);
      }
      return jsonResponse({ ok: false, error: 'Failed inserting call record.' }, 500);
    }
    const inserted = (await insRes.json()) as Array<{ id?: string }>;
    savedCallId = inserted?.[0]?.id ?? null;
  }

  // Stop-requested rule: immediately pause future calls for this elder
  if (finalStopRequested && elderUuid) {
    await adminRest(`elders?id=eq.${encodeURIComponent(elderUuid)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        calls_paused: true,
        paused_reason: stopKeywordHit
          ? `Elder asked to stop calls ("${stopKeywordHit}").`
          : 'Elder asked to stop future calls during check-in.',
        paused_at: new Date().toISOString(),
      }),
    });
  }

  // Follow-up health problem memory:
  // 1) Close open issues when resolved
  if (problemResolved && elderUuid && ownerId) {
    await adminRest(
      `health_issues?elder_id=eq.${encodeURIComponent(elderUuid)}&owner_id=eq.${encodeURIComponent(ownerId)}&status=eq.open`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          resolved_call_id: savedCallId,
          resolution_note: 'Elder confirmed feeling better on follow-up call.',
        }),
      }
    );
  }
  // 2) Record a new open issue if a problem or urgent flag was reported
  if (finalProblem && elderUuid && ownerId) {
    await adminRest('health_issues', {
      method: 'POST',
      body: JSON.stringify({
        owner_id: ownerId,
        elder_id: elderUuid,
        source_call_id: savedCallId,
        summary: finalProblem,
        severity: finalUrgent ? 'urgent' : 'problem',
        status: 'open',
        reported_at: new Date().toISOString(),
      }),
    });
  }

  // Stage C: Web Push alerts for urgent, problem, and final no_answer
  const isFinalNoAnswer =
    (mappedStatus === 'no_answer' || mappedStatus === 'busy') && attemptNumber >= 2;
  const shouldSendPush =
    Boolean(ownerId) &&
    !existingCall?.push_sent_at &&
    (finalUrgent || Boolean(finalProblem) || isFinalNoAnswer);

  let pushResult = { sent: 0, failed: 0, deactivated: 0 };
  if (shouldSendPush && ownerId) {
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

    pushResult = await dispatchPushAlertsForOwner({
      ownerId,
      elderId: elderUuid,
      payload: {
        title,
        body,
        tag: `yaadse-${kind}-${savedCallId ?? elderUuid ?? 'alert'}`,
        url: '/dashboard',
        urgency: 'high',
        kind,
      },
    });

    if (savedCallId && pushResult.sent > 0) {
      await adminRest(`calls?id=eq.${encodeURIComponent(savedCallId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ push_sent_at: new Date().toISOString() }),
      });
    }
  }

  return jsonResponse(
    {
      ok: true,
      call_id: savedCallId,
      call_status: mappedStatus,
      outputs_source: outputsSource,
      transcript_source: transcriptSource,
      urgent: finalUrgent,
      stop_requested: finalStopRequested,
      retry_scheduled: shouldScheduleRetry,
      push_sent: pushResult.sent,
    },
    200
  );
});
