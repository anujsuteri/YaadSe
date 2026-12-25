// Supabase Edge Function: scan-medicine
// Calls the official Sarvam Vision Document AI API (/doc-ai/v1/job/extract)
// Docs: https://docs.sarvam.ai/api-reference-docs/doc-ai
//
// Required Supabase secret:
//   supabase secrets set SARVAM_API_KEY=<your-sarvam-api-key>
// Optional Supabase secret (comma-separated allowed origins):
//   supabase secrets set ALLOWED_ORIGINS=https://yaadse.vercel.app,http://localhost:3000

const SARVAM_API_BASE = 'https://api.sarvam.ai/doc-ai/v1';
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MiB cap for mobile strip/box photos
const POLL_INTERVAL_MS = 1200;
const MAX_POLL_ATTEMPTS = 22; // ~26 seconds bounded poll
const JOB_ID_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

const ALLOWED_ORIGINS_DEFAULT = [
  'https://yaadse.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

const ALLOWED_LANGUAGES = new Set([
  'en-IN',
  'hi-IN',
  'bn-IN',
  'ta-IN',
  'te-IN',
  'mr-IN',
  'gu-IN',
  'kn-IN',
  'pa-IN',
]);

// Schema intentionally extracts ONLY the printed medicine name.
// No dosage suggestions, timings, or medical advice are requested.
const MEDICINE_NAME_SCHEMA = JSON.stringify({
  type: 'object',
  properties: {
    medicine_name: {
      type: 'string',
      description:
        'Exact printed brand or product name of the medicine on the pack, strip, bottle, or box. Do not include dosage instructions, schedule, or medical advice. Return null if no medicine name is clearly readable.',
    },
  },
});

type ErrorCode =
  | 'method_not_allowed'
  | 'origin_not_allowed'
  | 'missing_secret'
  | 'invalid_request'
  | 'invalid_file'
  | 'file_too_large'
  | 'unreadable'
  | 'unauthorized'
  | 'rate_limited'
  | 'timeout'
  | 'api_error';

function parseAllowedOrigins(): Set<string> {
  const raw = Deno.env.get('ALLOWED_ORIGINS')?.trim();
  const list = raw
    ? raw
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    : ALLOWED_ORIGINS_DEFAULT;
  return new Set(list);
}

function buildCorsHeaders(origin: string | null, allowed: Set<string>): HeadersInit {
  const normalized = origin ? origin.trim().replace(/\/+$/, '') : '';
  const allowOrigin = normalized && allowed.has(normalized) ? origin! : '';
  return {
    ...(allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin } : {}),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: HeadersInit
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function errorResponse(
  code: ErrorCode,
  message: string,
  status: number,
  corsHeaders: HeadersInit
): Response {
  return jsonResponse({ ok: false, error: code, message }, status, corsHeaders);
}

function detectImageMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (bytes.length < 12) return null;

  // JPEG magic bytes: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapSarvamHttpError(status: number, corsHeaders: HeadersInit): Response {
  if (status === 401 || status === 403) {
    return errorResponse(
      'unauthorized',
      'Sarvam Vision rejected the API key. Check the SARVAM_API_KEY secret.',
      502,
      corsHeaders
    );
  }
  if (status === 413) {
    return errorResponse(
      'file_too_large',
      'That photo is too large. Please upload a JPG or PNG under 5 MB.',
      413,
      corsHeaders
    );
  }
  if (status === 429) {
    return errorResponse(
      'rate_limited',
      'Scan service is busy right now. Please wait a moment and try again.',
      429,
      corsHeaders
    );
  }
  if (status === 400 || status === 422) {
    return errorResponse(
      'unreadable',
      'Could not read that photo. Try a clear, well-lit JPG or PNG of the medicine pack.',
      422,
      corsHeaders
    );
  }
  return errorResponse(
    'api_error',
    'Sarvam Vision could not scan the photo right now. You can retry or type the name manually.',
    502,
    corsHeaders
  );
}

Deno.serve(async (req: Request) => {
  const allowedOrigins = parseAllowedOrigins();
  const origin = req.headers.get('origin');
  const corsHeaders = buildCorsHeaders(origin, allowedOrigins);

  if (req.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) {
      return errorResponse('origin_not_allowed', 'Origin not allowed.', 403, corsHeaders);
    }
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('method_not_allowed', 'Use POST with multipart/form-data.', 405, corsHeaders);
  }

  if (origin && !allowedOrigins.has(origin)) {
    return errorResponse('origin_not_allowed', 'Origin not allowed.', 403, corsHeaders);
  }

  const authHeader = req.headers.get('authorization') ?? '';
  const bearer = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '');
  const supabaseApiKey =
    Deno.env.get('SUPABASE_ANON_KEY')?.trim() ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();

  if (!supabaseUrl || !supabaseApiKey) {
    return errorResponse(
      'missing_secret',
      'Authentication service is not configured for medicine scan.',
      503,
      corsHeaders
    );
  }
  if (!bearer) {
    return errorResponse(
      'unauthorized',
      'Please sign in before scanning a medicine photo.',
      401,
      corsHeaders
    );
  }
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: { apikey: supabaseApiKey, Authorization: `Bearer ${bearer}` },
    });
    if (!userRes.ok) {
      return errorResponse(
        'unauthorized',
        'Session expired. Please sign in again to scan a medicine photo.',
        401,
        corsHeaders
      );
    }
  } catch {
    return errorResponse('api_error', 'Could not verify sign-in right now.', 502, corsHeaders);
  }

  const sarvamApiKey = Deno.env.get('SARVAM_API_KEY')?.trim();
  if (!sarvamApiKey) {
    return errorResponse(
      'missing_secret',
      'Medicine scan is not configured yet. Add SARVAM_API_KEY to Supabase Edge Function secrets.',
      503,
      corsHeaders
    );
  }

  const contentType = req.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return errorResponse(
      'invalid_request',
      'Expected a multipart/form-data upload containing a medicine photo.',
      400,
      corsHeaders
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return errorResponse(
      'invalid_request',
      'Could not read the uploaded form data.',
      400,
      corsHeaders
    );
  }

  const uploaded = formData.get('file');
  if (!(uploaded instanceof File)) {
    return errorResponse(
      'invalid_file',
      'Please choose a JPG or PNG photo of the medicine pack.',
      400,
      corsHeaders
    );
  }

  if (uploaded.size === 0) {
    return errorResponse(
      'invalid_file',
      'The uploaded photo is empty. Please try another photo.',
      400,
      corsHeaders
    );
  }

  if (uploaded.size > MAX_FILE_BYTES) {
    return errorResponse(
      'file_too_large',
      'Photo must be 5 MB or smaller. Please take a closer photo or choose a smaller file.',
      413,
      corsHeaders
    );
  }

  const rawBytes = new Uint8Array(await uploaded.arrayBuffer());
  const detectedMime = detectImageMime(rawBytes);
  if (!detectedMime) {
    return errorResponse(
      'invalid_file',
      'Only JPG and PNG photos are supported.',
      400,
      corsHeaders
    );
  }

  const requestedLanguage = formData.get('language');
  const language =
    typeof requestedLanguage === 'string' && ALLOWED_LANGUAGES.has(requestedLanguage)
      ? requestedLanguage
      : 'en-IN';

  // Step 1: Submit extraction job to Sarvam Vision Document AI API
  const safeExtension = detectedMime === 'image/png' ? 'png' : 'jpg';
  const outboundForm = new FormData();
  outboundForm.append(
    'file',
    new Blob([rawBytes], { type: detectedMime }),
    `medicine-label.${safeExtension}`
  );
  outboundForm.append('schema', MEDICINE_NAME_SCHEMA);
  outboundForm.append('language', language);
  outboundForm.append('output_format', 'json');
  outboundForm.append('mode', 'basic');

  let submitRes: Response;
  try {
    submitRes = await fetch(`${SARVAM_API_BASE}/job/extract`, {
      method: 'POST',
      headers: {
        'api-subscription-key': sarvamApiKey,
      },
      body: outboundForm,
    });
  } catch {
    return errorResponse(
      'api_error',
      'Could not reach Sarvam Vision right now. Please try again or type manually.',
      502,
      corsHeaders
    );
  }

  if (!submitRes.ok) {
    return mapSarvamHttpError(submitRes.status, corsHeaders);
  }

  let jobId = '';
  try {
    const submitPayload = (await submitRes.json()) as { job_id?: unknown };
    if (typeof submitPayload.job_id === 'string' && JOB_ID_PATTERN.test(submitPayload.job_id)) {
      jobId = submitPayload.job_id;
    }
  } catch {
    jobId = '';
  }

  if (!jobId) {
    return errorResponse(
      'api_error',
      'Sarvam Vision did not return a valid scan job ID.',
      502,
      corsHeaders
    );
  }

  const encodedJobId = encodeURIComponent(jobId);

  // Step 2: Poll job status until terminal state
  let terminalStatus = '';
  for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
    await sleep(attempt === 0 ? 900 : POLL_INTERVAL_MS);

    let statusRes: Response;
    try {
      statusRes = await fetch(`${SARVAM_API_BASE}/job/${encodedJobId}/status`, {
        method: 'GET',
        headers: {
          'api-subscription-key': sarvamApiKey,
        },
      });
    } catch {
      continue;
    }

    if (!statusRes.ok) {
      if (statusRes.status === 401 || statusRes.status === 403 || statusRes.status === 429) {
        return mapSarvamHttpError(statusRes.status, corsHeaders);
      }
      continue;
    }

    try {
      const statusPayload = (await statusRes.json()) as { status?: unknown };
      const state = typeof statusPayload.status === 'string' ? statusPayload.status.toLowerCase() : '';
      if (
        state === 'completed' ||
        state === 'partially_completed' ||
        state === 'failed' ||
        state === 'rejected'
      ) {
        terminalStatus = state;
        break;
      }
    } catch {
      continue;
    }
  }

  if (!terminalStatus) {
    return errorResponse(
      'timeout',
      'Scanning took too long. Please try again with a clearer, closer photo or type the name.',
      504,
      corsHeaders
    );
  }

  if (terminalStatus === 'failed' || terminalStatus === 'rejected') {
    return errorResponse(
      'unreadable',
      'Could not read text from this photo. Try better lighting, hold the strip flat, or type the name.',
      422,
      corsHeaders
    );
  }

  // Step 3: Fetch structured extraction results
  let resultsRes: Response;
  try {
    resultsRes = await fetch(`${SARVAM_API_BASE}/job/${encodedJobId}/results`, {
      method: 'GET',
      headers: {
        'api-subscription-key': sarvamApiKey,
      },
    });
  } catch {
    return errorResponse(
      'api_error',
      'Could not fetch the scan result. Please try again or type manually.',
      502,
      corsHeaders
    );
  }

  if (!resultsRes.ok) {
    return mapSarvamHttpError(resultsRes.status, corsHeaders);
  }

  let rawMedicineName = '';
  let confidence: number | null = null;
  try {
    const payload = (await resultsRes.json()) as {
      result?: { medicine_name?: unknown } | null;
      annotations?: {
        medicine_name?: { confidence?: unknown } | null;
      } | null;
    };

    const candidate = payload?.result?.medicine_name;
    if (typeof candidate === 'string') {
      rawMedicineName = candidate.replace(/\s+/g, ' ').trim().slice(0, 120);
    }

    const rawConfidence = payload?.annotations?.medicine_name?.confidence;
    if (typeof rawConfidence === 'number' && Number.isFinite(rawConfidence)) {
      confidence = Math.max(0, Math.min(1, rawConfidence));
    }
  } catch {
    return errorResponse(
      'api_error',
      'Could not understand the scan response. Please try again or type manually.',
      502,
      corsHeaders
    );
  }

  if (!rawMedicineName || rawMedicineName.toLowerCase() === 'null') {
    return errorResponse(
      'unreadable',
      'No medicine name was clearly readable in this photo. Try better light or type it manually.',
      422,
      corsHeaders
    );
  }

  return jsonResponse(
    {
      ok: true,
      medicine_name: rawMedicineName,
      confidence,
    },
    200,
    corsHeaders
  );
});
