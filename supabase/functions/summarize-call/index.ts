// Supabase Edge Function: summarize-call
// Calls the official Sarvam 105B Chat Completions V2 API:
//   POST https://api.sarvam.ai/v2/chat/completions
//   model: "sarvam-105b"
// Docs: https://docs.sarvam.ai/api-reference-docs/chat/completions-v2
//
// Required Supabase secrets (never prefix with VITE_):
//   supabase secrets set SARVAM_API_KEY=<your-sarvam-api-key>
//   supabase secrets set SUPABASE_URL=<your-project-url>
//   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
// Optional:
//   supabase secrets set ALLOWED_ORIGINS=https://yaadse.vercel.app,http://localhost:3000

const SARVAM_CHAT_V2_URL = 'https://api.sarvam.ai/v2/chat/completions';
const SARVAM_MODEL_ID = 'sarvam-105b';
const MAX_TRANSCRIPT_CHARS = 12000;
const REQUEST_TIMEOUT_MS = 20000;

const ALLOWED_ORIGINS_DEFAULT = [
  'https://yaadse.vercel.app',
  'http://localhost:3000',
  'http://localhost:5173',
];

const SYSTEM_PROMPT = `You summarize a medicine-reminder phone call with an elderly parent for their family.
Use ONLY facts explicitly stated by the elder in the transcript.
If something was not clearly stated, use null (or "unclear" for medicine_taken).
Do NOT diagnose, speculate, or give medicine or dosage advice.
Write short, plain English values so family can read them quickly.

Return ONLY a JSON object with these exact keys:
- medicine_taken: "yes" | "no" | "unclear"
- summary: concise 1-2 sentence factual summary of what the elder said, or null if unclear
- mood: brief phrase describing how the elder said they feel, or null if not mentioned
- food: brief phrase describing what the elder said they ate/did not eat, or null if not mentioned
- problem: brief phrase describing any discomfort or problem explicitly mentioned by the elder, or null if none
- urgent: boolean — MUST be true if the elder mentions chest pain, breathing difficulty, fainting, or a fall (in any language, including Hindi). Otherwise false.`;

const CALL_SUMMARY_JSON_SCHEMA = {
  name: 'yaadse_call_summary',
  strict: true,
  description: 'Factual family call summary extracted strictly from what the elder said.',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['medicine_taken', 'summary', 'mood', 'food', 'problem', 'urgent'],
    properties: {
      medicine_taken: {
        type: 'string',
        enum: ['yes', 'no', 'unclear'],
      },
      summary: { type: ['string', 'null'] },
      mood: { type: ['string', 'null'] },
      food: { type: ['string', 'null'] },
      problem: { type: ['string', 'null'] },
      urgent: { type: 'boolean' },
    },
  },
};

type MedicineTakenValue = 'yes' | 'no' | 'unclear';

interface CallSummaryOutput {
  medicine_taken: MedicineTakenValue;
  summary: string | null;
  mood: string | null;
  food: string | null;
  problem: string | null;
  urgent: boolean;
}

const URGENT_PHRASES: readonly string[] = [
  'chest pain',
  'chest tightness',
  'pain in chest',
  'heart pain',
  'seene mein dard',
  'seene me dard',
  'sine me dard',
  'chhati mein dard',
  'chhati me dard',
  'सीने में दर्द',
  'सीने में जकड़न',
  'छाती में दर्द',
  'दिल में दर्द',
  'सीना भारी',
  'difficulty breathing',
  'shortness of breath',
  'trouble breathing',
  'cannot breathe',
  "can't breathe",
  'breathless',
  'breathing difficulty',
  'saans lene mein dikkat',
  'saans lene me dikkat',
  'saans lene mein takleef',
  'saans lene me takleef',
  'saans phool',
  'saans nahi aa',
  'dam ghut',
  'सांस लेने में दिक्कत',
  'सांस लेने में तकलीफ',
  'साँस लेने में दिक्कत',
  'साँस लेने में तकलीफ',
  'सांस फूल',
  'साँस फूल',
  'सांस नहीं आ',
  'साँस नहीं आ',
  'दम घुट',
  'fainted',
  'fainting',
  'passed out',
  'blacked out',
  'unconscious',
  'behosh',
  'बेहोश',
  'बेहोशी',
  'चक्कर खाकर गिर',
  'मूर्छित',
  'fell down',
  'i fell',
  'had a fall',
  'slipped and fell',
  'gir gayi',
  'gir gaya',
  'gir gaye',
  'gir padi',
  'gir pada',
  'gir pade',
  'fisal kar gir',
  'फिसल कर गिर',
  'फिसलकर गिर',
  'गिर गई',
  'गिर गया',
  'गिर गए',
  'गिर पड़ी',
  'गिर पड़ा',
  'गिर पड़े',
];

function detectUrgentKeyword(transcript: string): string | null {
  const normalized = transcript.toLowerCase().replace(/\s+/g, ' ');
  for (const phrase of URGENT_PHRASES) {
    if (normalized.includes(phrase.toLowerCase())) {
      return phrase;
    }
  }
  return null;
}

function parseAllowedOrigins(): Set<string> {
  const raw = Deno.env.get('ALLOWED_ORIGINS')?.trim();
  const list = raw
    ? raw
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : ALLOWED_ORIGINS_DEFAULT;
  return new Set(list);
}

function buildCorsHeaders(origin: string | null, allowed: Set<string>): HeadersInit {
  const allowOrigin = origin && allowed.has(origin) ? origin : '';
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

function extractJsonObjectString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

function normalizeNullableString(value: unknown, maxLen: number): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const clean = value.replace(/\s+/g, ' ').trim();
  if (!clean || clean.toLowerCase() === 'null') return null;
  return clean.slice(0, maxLen);
}

function validateSummary(
  input: unknown
): { valid: true; data: CallSummaryOutput } | { valid: false; reason: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, reason: 'Model output was not a JSON object.' };
  }
  const obj = input as Record<string, unknown>;
  const med = obj.medicine_taken;
  if (med !== 'yes' && med !== 'no' && med !== 'unclear') {
    return { valid: false, reason: 'Invalid medicine_taken enum value.' };
  }
  const summary = normalizeNullableString(obj.summary, 400);
  const mood = normalizeNullableString(obj.mood, 160);
  const food = normalizeNullableString(obj.food, 160);
  const problem = normalizeNullableString(obj.problem, 240);
  if (summary === undefined || mood === undefined || food === undefined || problem === undefined) {
    return { valid: false, reason: 'Expected string or null fields.' };
  }
  if (typeof obj.urgent !== 'boolean') {
    return { valid: false, reason: 'Expected boolean urgent field.' };
  }
  return {
    valid: true,
    data: { medicine_taken: med, summary, mood, food, problem, urgent: obj.urgent },
  };
}

async function callSarvam105B(
  apiKey: string,
  transcript: string,
  medicineName: string | null,
  attempt: number
): Promise<{ ok: true; data: CallSummaryOutput } | { ok: false; reason: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const userContent = [
    medicineName ? `Scheduled medicine: ${medicineName}` : null,
    'Call transcript:',
    transcript,
    attempt > 1
      ? '\nReminder: Reply with valid JSON matching the exact schema keys only.'
      : null,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetch(SARVAM_CHAT_V2_URL, {
      method: 'POST',
      headers: {
        'api-subscription-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: SARVAM_MODEL_ID,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
        temperature: 0.1,
        max_tokens: 1500,
        response_format: {
          type: 'json_schema',
          json_schema: CALL_SUMMARY_JSON_SCHEMA,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, reason: `Sarvam API HTTP ${res.status}` };
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const rawContent = payload?.choices?.[0]?.message?.content;
    if (typeof rawContent !== 'string' || !rawContent.trim()) {
      return { ok: false, reason: 'Empty message content from Sarvam 105B.' };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(extractJsonObjectString(rawContent));
    } catch {
      return { ok: false, reason: 'Sarvam 105B output was not valid JSON.' };
    }

    const validated = validateSummary(parsed);
    if (!validated.valid) {
      return { ok: false, reason: validated.reason };
    }

    return { ok: true, data: validated.data };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, reason: 'Sarvam 105B request timed out.' };
    }
    return { ok: false, reason: 'Network error calling Sarvam 105B.' };
  } finally {
    clearTimeout(timeout);
  }
}

async function saveCallRecord(record: Record<string, unknown>): Promise<{
  saved: boolean;
  id: string | null;
}> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();

  if (!supabaseUrl || !serviceKey) {
    return { saved: false, id: null };
  }

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/calls`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      },
      body: JSON.stringify(record),
    });
    if (!res.ok) return { saved: false, id: null };
    const rows = (await res.json()) as Array<{ id?: unknown }>;
    const id = typeof rows?.[0]?.id === 'string' ? rows[0].id : null;
    return { saved: true, id };
  } catch {
    return { saved: false, id: null };
  }
}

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

  const elderId =
    typeof body.elder_id === 'string' && body.elder_id.trim()
      ? body.elder_id.trim().slice(0, 64)
      : 'elder_001';
  const medicineName =
    typeof body.medicine_name === 'string' && body.medicine_name.trim()
      ? body.medicine_name.trim().slice(0, 120)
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

  const urgentKeywordHit = detectUrgentKeyword(transcript);
  const sarvamApiKey = Deno.env.get('SARVAM_API_KEY')?.trim();

  let modelResult: CallSummaryOutput | null = null;
  let lastError: string | null = null;

  if (!sarvamApiKey) {
    lastError = 'SARVAM_API_KEY secret is not configured.';
  } else {
    // Attempt 1 + 1 retry on error or invalid JSON
    for (let attempt = 1; attempt <= 2; attempt++) {
      const outcome = await callSarvam105B(sarvamApiKey, transcript, medicineName, attempt);
      if (outcome.ok) {
        modelResult = outcome.data;
        lastError = null;
        break;
      }
      lastError = outcome.reason;
    }
  }

  const reviewStatus: 'ready' | 'needs_review' = modelResult ? 'ready' : 'needs_review';
  const finalSummary: CallSummaryOutput = modelResult
    ? {
        ...modelResult,
        urgent: modelResult.urgent || urgentKeywordHit !== null,
        problem:
          modelResult.problem ??
          (urgentKeywordHit
            ? `Urgent phrase mentioned in transcript ("${urgentKeywordHit}").`
            : null),
      }
    : {
        medicine_taken: 'unclear',
        summary: null,
        mood: null,
        food: null,
        problem: urgentKeywordHit
          ? `Urgent phrase mentioned in transcript ("${urgentKeywordHit}").`
          : null,
        urgent: urgentKeywordHit !== null,
      };

  const dbOutcome = await saveCallRecord({
    elder_id: elderId,
    medicine_name: medicineName,
    transcript,
    language,
    called_at: calledAt,
    duration_seconds: durationSeconds,
    attempts,
    medicine_taken: finalSummary.medicine_taken,
    summary: finalSummary.summary,
    mood: finalSummary.mood,
    food: finalSummary.food,
    problem: finalSummary.problem,
    urgent: finalSummary.urgent,
    urgent_keyword_hit: urgentKeywordHit,
    review_status: reviewStatus,
    raw_model_error: lastError,
    is_test_data: isTestData,
  });

  return jsonResponse(
    {
      ok: reviewStatus === 'ready',
      call_id: dbOutcome.id,
      saved_to_db: dbOutcome.saved,
      review_status: reviewStatus,
      urgent_keyword_hit: urgentKeywordHit,
      result: finalSummary,
      ...(lastError ? { error: lastError } : {}),
    },
    200,
    corsHeaders
  );
});
