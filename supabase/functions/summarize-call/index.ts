// Supabase Edge Function: summarize-call
// Summarizes a call transcript via Sarvam 105B (POST /v2/chat/completions, model: "sarvam-105b").
// Saves to public.calls scoped to the authenticated family owner (or service/cron call).
// Also pauses future calls if stop_requested=true and updates open health_issues.

import {
  adminRest,
  buildCorsHeaders,
  getAuthenticatedUser,
  isValidCronOrServiceCall,
  jsonResponse,
  parseAllowedOrigins,
} from '../_shared/http.ts';
import { summarizeTranscriptWithSarvam105B } from '../_shared/sarvam105b.ts';
import { dispatchPushAlertsForOwner } from '../_shared/push.ts';

const MAX_TRANSCRIPT_CHARS = 12000;

Deno.serve(async (req: Request) => {
  const allowedOrigins = parseAllowedOrigins();
  const origin = req.headers.get('origin');
  const corsHeaders = buildCorsHeaders(origin, allowedOrigins);

  if (req.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) {
      return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, corsHeaders);
    }
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Use POST with JSON body.' }, 405, corsHeaders);
  }
  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, corsHeaders);
  }

  const isService = isValidCronOrServiceCall(req);
  const authUser = isService ? null : await getAuthenticatedUser(req);
  if (!isService && !authUser) {
    return jsonResponse({ ok: false, error: 'Authentication required.' }, 401, corsHeaders);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, corsHeaders);
  }

  const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
  if (!transcript) {
    return jsonResponse({ ok: false, error: 'transcript is required.' }, 400, corsHeaders);
  }
  if (transcript.length > MAX_TRANSCRIPT_CHARS) {
    return jsonResponse(
      { ok: false, error: `transcript exceeds ${MAX_TRANSCRIPT_CHARS} characters.` },
      413,
      corsHeaders
    );
  }

  const rawElderId = typeof body.elder_id === 'string' ? body.elder_id.trim() : '';
  const elderUuid = /^[0-9a-f-]{36}$/i.test(rawElderId) ? rawElderId : null;
  let ownerId: string | null = authUser?.id ?? (typeof body.owner_id === 'string' ? body.owner_id : null);
  let elderDisplayName = 'your parent';

  if (elderUuid) {
    const er = await adminRest(
      `elders?select=owner_id,display_name,full_name&id=eq.${encodeURIComponent(elderUuid)}&limit=1`,
      { method: 'GET' }
    );
    if (er.ok) {
      const rows = (await er.json()) as Array<{
        owner_id: string;
        display_name: string;
        full_name: string;
      }>;
      const elder = rows[0];
      if (!elder) {
        return jsonResponse({ ok: false, error: 'Elder not found.' }, 404, corsHeaders);
      }
      if (authUser && elder.owner_id !== authUser.id) {
        return jsonResponse({ ok: false, error: 'Access denied for this elder.' }, 403, corsHeaders);
      }
      ownerId = elder.owner_id;
      elderDisplayName = elder.display_name || elder.full_name;
    }
  }

  const medicineName =
    typeof body.medicine_name === 'string' && body.medicine_name.trim()
      ? body.medicine_name.trim().slice(0, 120)
      : null;
  const lastProblem =
    typeof body.last_problem === 'string' && body.last_problem.trim()
      ? body.last_problem.trim().slice(0, 240)
      : null;
  const language =
    typeof body.language === 'string' && /^[a-z]{2}-[A-Z]{2}$/.test(body.language.trim())
      ? body.language.trim()
      : 'hi-IN';
  const calledAt =
    typeof body.called_at === 'string' && !Number.isNaN(Date.parse(body.called_at))
      ? new Date(body.called_at).toISOString()
      : new Date().toISOString();
  const durationSeconds =
    typeof body.duration_seconds === 'number' &&
    Number.isFinite(body.duration_seconds) &&
    body.duration_seconds >= 0
      ? Math.round(body.duration_seconds)
      : null;
  const attempts =
    typeof body.attempts === 'number' && Number.isInteger(body.attempts) && body.attempts >= 1
      ? Math.min(body.attempts, 10)
      : 1;
  const isTestData = body.is_test_data === true;

  const ai = await summarizeTranscriptWithSarvam105B({
    transcript,
    medicineName,
    lastProblem,
  });

  let savedToDb = false;
  let callId: string | null = null;
  try {
    const dbRes = await adminRest('calls', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        owner_id: ownerId,
        elder_id: elderUuid ?? (rawElderId || 'unknown'),
        elder_uuid: elderUuid,
        medicine_name: medicineName,
        transcript,
        language,
        called_at: calledAt,
        duration_seconds: durationSeconds,
        attempts,
        attempt_number: 1,
        call_status: 'completed',
        medicine_taken: ai.output.medicine_taken,
        summary: ai.output.summary,
        mood: ai.output.mood,
        food: ai.output.food,
        problem: ai.output.problem,
        urgent: ai.output.urgent,
        urgent_keyword_hit: ai.urgentKeywordHit,
        stop_requested: ai.output.stop_requested,
        outputs_source: ai.reviewStatus === 'ready' ? 'sarvam_105b' : 'none',
        review_status: ai.reviewStatus,
        raw_model_error: ai.rawError,
        is_test_data: isTestData,
      }),
    });
    if (dbRes.ok) {
      const rows = (await dbRes.json()) as Array<{ id?: string }>;
      callId = rows?.[0]?.id ?? null;
      savedToDb = Boolean(callId);
    }
  } catch {
    savedToDb = false;
  }

  if (ai.output.stop_requested && elderUuid) {
    await adminRest(`elders?id=eq.${encodeURIComponent(elderUuid)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        calls_paused: true,
        paused_reason: ai.stopKeywordHit
          ? `Elder asked to stop calls ("${ai.stopKeywordHit}").`
          : 'Elder asked to stop future calls during check-in.',
        paused_at: new Date().toISOString(),
      }),
    });
  }

  if (ai.output.problem_resolved && elderUuid && ownerId) {
    await adminRest(
      `health_issues?elder_id=eq.${encodeURIComponent(elderUuid)}&owner_id=eq.${encodeURIComponent(ownerId)}&status=eq.open`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          resolved_call_id: callId,
          resolution_note: 'Elder confirmed feeling better on follow-up call.',
        }),
      }
    );
  }

  if (ai.output.problem && elderUuid && ownerId) {
    await adminRest('health_issues', {
      method: 'POST',
      body: JSON.stringify({
        owner_id: ownerId,
        elder_id: elderUuid,
        source_call_id: callId,
        summary: ai.output.problem,
        severity: ai.output.urgent ? 'urgent' : 'problem',
        status: 'open',
        reported_at: calledAt,
      }),
    });
  }

  if ((ai.output.urgent || ai.output.problem) && ownerId && !isTestData) {
    await dispatchPushAlertsForOwner({
      ownerId,
      elderId: elderUuid,
      payload: {
        title: ai.output.urgent
          ? `Urgent: Call ${elderDisplayName} now`
          : `Check in with ${elderDisplayName}`,
        body: ai.output.problem ?? 'Urgent concern reported.',
        url: '/dashboard',
        urgency: 'high',
        kind: ai.output.urgent ? 'urgent' : 'problem',
      },
    });
  }

  return jsonResponse(
    {
      ok: ai.reviewStatus === 'ready',
      call_id: callId,
      saved_to_db: savedToDb,
      review_status: ai.reviewStatus,
      urgent_keyword_hit: ai.urgentKeywordHit,
      stop_keyword_hit: ai.stopKeywordHit,
      result: ai.output,
      ...(ai.rawError ? { error: ai.rawError } : {}),
    },
    200,
    corsHeaders
  );
});
