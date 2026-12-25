// Supabase Edge Function: send-push
// Sends a real Web Push notification to the signed-in family user's active devices
// (or a specific owner when invoked by a service/cron key).

import {
  buildCorsHeaders,
  getAuthenticatedUser,
  isValidCronOrServiceCall,
  jsonResponse,
  parseAllowedOrigins,
} from '../_shared/http.ts';
import { dispatchPushAlertsForOwner } from '../_shared/push.ts';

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
    return jsonResponse({ ok: false, error: 'Use POST.' }, 405, corsHeaders);
  }
  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, corsHeaders);
  }

  const isService = isValidCronOrServiceCall(req);
  const authUser = isService ? null : await getAuthenticatedUser(req);
  if (!isService && !authUser) {
    return jsonResponse({ ok: false, error: 'Authentication required.' }, 401, corsHeaders);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const ownerId =
    authUser?.id ??
    (typeof body.owner_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.owner_id)
      ? body.owner_id
      : '');
  if (!ownerId) {
    return jsonResponse({ ok: false, error: 'owner_id is required.' }, 400, corsHeaders);
  }

  const title =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim().slice(0, 100)
      : 'YaadSe alert';
  const message =
    typeof body.body === 'string' && body.body.trim()
      ? body.body.trim().slice(0, 240)
      : 'Test alert from YaadSe — notifications are working on this device.';
  const kind =
    body.kind === 'urgent' || body.kind === 'problem' || body.kind === 'no_answer'
      ? body.kind
      : 'test';

  const elderId =
    typeof body.elder_id === 'string' && /^[0-9a-f-]{36}$/i.test(body.elder_id)
      ? body.elder_id
      : null;

  const result = await dispatchPushAlertsForOwner({
    ownerId,
    elderId,
    payload: {
      title,
      body: message,
      tag: `yaadse-${kind}-${Date.now()}`,
      url: '/dashboard',
      urgency: 'high',
      kind,
    },
  });

  return jsonResponse({ ok: result.skipped === undefined, ...result }, 200, corsHeaders);
});
