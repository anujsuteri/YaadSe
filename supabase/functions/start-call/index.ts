// Supabase Edge Function: start-call
// Triggers one outbound reminder call via your already published Samvaad agent "YaadSe".
// Accepts authenticated family user requests (checks elder ownership!) OR cron/service calls.
//
// Variables sent to Samvaad:
//   elder_name, child_name, medicine_name, medicine_note, preferred_language, last_problem
//
// Enforces:
//   - Recorded consent (consent_given && consent_recorded_at)
//   - Pause state (calls_paused === false)
//   - Test-number guard (ALLOWED_TEST_PHONE_NUMBER until ALLOW_ALL_PHONE_NUMBERS=true)
//   - Concurrency cap (queues into public.calls with call_status='queued' when full)

import {
  adminRest,
  buildCorsHeaders,
  getAuthenticatedUser,
  isValidCronOrServiceCall,
  jsonResponse,
  parseAllowedOrigins,
} from '../_shared/http.ts';
import { type ElderDbRow, initiateYaadSeCall } from '../_shared/dispatch.ts';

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

  const elderId = typeof body.elder_id === 'string' ? body.elder_id.trim() : '';
  if (!elderId || !/^[0-9a-f-]{36}$/i.test(elderId)) {
    return jsonResponse({ ok: false, error: 'Valid elder_id (UUID) is required.' }, 400, corsHeaders);
  }

  const elderRes = await adminRest(
    `elders?select=id,owner_id,display_name,full_name,child_name,phone_e164,preferred_language,consent_given,consent_recorded_at,calls_paused,paused_reason&id=eq.${encodeURIComponent(elderId)}&limit=1`,
    { method: 'GET' }
  );
  if (!elderRes.ok) {
    return jsonResponse({ ok: false, error: 'Could not load elder record.' }, 502, corsHeaders);
  }

  const elders = (await elderRes.json()) as ElderDbRow[];
  const elder = elders[0];
  if (!elder) {
    return jsonResponse({ ok: false, error: 'Elder not found.' }, 404, corsHeaders);
  }

  // Enforce strict owner scoping for user-initiated requests
  if (authUser && elder.owner_id !== authUser.id) {
    return jsonResponse({ ok: false, error: 'You do not have access to this elder.' }, 403, corsHeaders);
  }

  const medicineName =
    typeof body.medicine_name === 'string' && body.medicine_name.trim()
      ? body.medicine_name.trim().slice(0, 120)
      : 'Scheduled medicine';
  const medicineNote =
    typeof body.medicine_note === 'string' ? body.medicine_note.trim().slice(0, 200) : '';
  const overrideChildName =
    typeof body.child_name === 'string' && body.child_name.trim()
      ? body.child_name.trim().slice(0, 80)
      : null;
  const overrideLastProblem =
    typeof body.last_problem === 'string' ? body.last_problem.trim().slice(0, 240) : null;
  const medicineId =
    typeof body.medicine_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.medicine_id)
      ? body.medicine_id
      : null;
  const callTimeId =
    typeof body.call_time_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.call_time_id)
      ? body.call_time_id
      : null;
  const overrideLanguage =
    typeof body.preferred_language === 'string' && body.preferred_language.trim()
      ? body.preferred_language.trim().slice(0, 40)
      : elder.preferred_language;

  const outcome = await initiateYaadSeCall({
    elder: { ...elder, preferred_language: overrideLanguage },
    medicineId,
    callTimeId,
    medicineName,
    medicineNote,
    overrideChildName,
    overrideLastProblem,
    isTestData: body.is_test_data === true,
  });

  const httpStatus = outcome.ok
    ? 200
    : outcome.status === 'skipped_no_consent' ||
        outcome.status === 'skipped_paused' ||
        outcome.status === 'skipped_test_guard'
      ? 403
      : outcome.status === 'config_missing'
        ? 503
        : 502;

  return jsonResponse({ ...outcome }, httpStatus, corsHeaders);
});
