// Shared Sarvam 105B summarization, urgent keyword backup, and stop_requested detection.
// Official API: POST https://api.sarvam.ai/v2/chat/completions (model: "sarvam-105b")
// Docs: https://docs.sarvam.ai/api-reference-docs/chat/completions-v2

export const SARVAM_CHAT_V2_URL = 'https://api.sarvam.ai/v2/chat/completions';
export const SARVAM_MODEL_ID = 'sarvam-105b';
const REQUEST_TIMEOUT_MS = 20000;

export type MedicineTakenValue = 'yes' | 'no' | 'unclear';

export interface CallSummaryOutput {
  medicine_taken: MedicineTakenValue;
  summary: string | null;
  mood: string | null;
  food: string | null;
  problem: string | null;
  urgent: boolean;
  stop_requested: boolean;
  problem_resolved: boolean;
}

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
- urgent: boolean — MUST be true if the elder mentions chest pain, breathing difficulty, fainting, or a fall (in any language, including Hindi). Otherwise false.
- stop_requested: boolean — true ONLY if the elder clearly asks to stop receiving future reminder calls (e.g. "don't call me again", "call mat karo", "band karo"). Otherwise false.
- problem_resolved: boolean — true ONLY if a previous open problem was asked about and the elder explicitly confirmed it is now better / resolved. Otherwise false.`;

const CALL_SUMMARY_JSON_SCHEMA = {
  name: 'yaadse_call_summary',
  strict: true,
  description: 'Factual family call summary extracted strictly from what the elder said.',
  schema: {
    type: 'object',
    additionalProperties: false,
    required: [
      'medicine_taken',
      'summary',
      'mood',
      'food',
      'problem',
      'urgent',
      'stop_requested',
      'problem_resolved',
    ],
    properties: {
      medicine_taken: { type: 'string', enum: ['yes', 'no', 'unclear'] },
      summary: { type: ['string', 'null'] },
      mood: { type: ['string', 'null'] },
      food: { type: ['string', 'null'] },
      problem: { type: ['string', 'null'] },
      urgent: { type: 'boolean' },
      stop_requested: { type: 'boolean' },
      problem_resolved: { type: 'boolean' },
    },
  },
};

export const URGENT_PHRASES: readonly string[] = [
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

export const STOP_REQUEST_PHRASES: readonly string[] = [
  'stop calling',
  "don't call me",
  'do not call me',
  'stop these calls',
  'cancel these calls',
  'unsubscribe',
  'call mat karo',
  'call mat karna',
  'phone mat karo',
  'phone mat karna',
  'call band karo',
  'call band kar do',
  'calls band karo',
  'dubara call mat',
  'दोबारा कॉल मत',
  'कॉल मत करो',
  'कॉल मत करना',
  'फोन मत करो',
  'फ़ोन मत करो',
  'कॉल बंद करो',
  'कॉल बंद कर दो',
  'परेशान मत करो',
];

export function detectUrgentKeyword(transcript: string): string | null {
  const normalized = transcript.toLowerCase().replace(/\s+/g, ' ');
  for (const phrase of URGENT_PHRASES) {
    if (normalized.includes(phrase.toLowerCase())) {
      return phrase;
    }
  }
  return null;
}

export function detectStopRequestKeyword(transcript: string): string | null {
  const normalized = transcript.toLowerCase().replace(/\s+/g, ' ');
  for (const phrase of STOP_REQUEST_PHRASES) {
    if (normalized.includes(phrase.toLowerCase())) {
      return phrase;
    }
  }
  return null;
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
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return undefined;
  const clean = value.replace(/\s+/g, ' ').trim();
  if (!clean || clean.toLowerCase() === 'null') return null;
  return clean.slice(0, maxLen);
}

export function validateSummary(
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
  const stopRequested = typeof obj.stop_requested === 'boolean' ? obj.stop_requested : false;
  const problemResolved =
    typeof obj.problem_resolved === 'boolean' ? obj.problem_resolved : false;

  return {
    valid: true,
    data: {
      medicine_taken: med,
      summary,
      mood,
      food,
      problem,
      urgent: obj.urgent,
      stop_requested: stopRequested,
      problem_resolved: problemResolved,
    },
  };
}

export async function summarizeTranscriptWithSarvam105B(params: {
  transcript: string;
  medicineName: string | null;
  lastProblem?: string | null;
}): Promise<{
  reviewStatus: 'ready' | 'needs_review';
  output: CallSummaryOutput;
  urgentKeywordHit: string | null;
  stopKeywordHit: string | null;
  rawError: string | null;
}> {
  const { transcript, medicineName, lastProblem } = params;
  const urgentKeywordHit = detectUrgentKeyword(transcript);
  const stopKeywordHit = detectStopRequestKeyword(transcript);
  const sarvamApiKey = Deno.env.get('SARVAM_API_KEY')?.trim();

  let modelResult: CallSummaryOutput | null = null;
  let lastError: string | null = null;

  if (!sarvamApiKey) {
    lastError = 'SARVAM_API_KEY secret is not configured.';
  } else {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      const userContent = [
        medicineName ? `Scheduled medicine: ${medicineName}` : null,
        lastProblem ? `Previous open problem we asked about: ${lastProblem}` : null,
        'Call transcript:',
        transcript,
        attempt > 1 ? '\nReminder: Reply with valid JSON matching the exact schema keys only.' : null,
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const res = await fetch(SARVAM_CHAT_V2_URL, {
          method: 'POST',
          headers: {
            'api-subscription-key': sarvamApiKey,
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
          lastError = `Sarvam API HTTP ${res.status}`;
          continue;
        }

        const payload = (await res.json()) as {
          choices?: Array<{ message?: { content?: unknown } }>;
        };
        const rawContent = payload?.choices?.[0]?.message?.content;
        if (typeof rawContent !== 'string' || !rawContent.trim()) {
          lastError = 'Empty message content from Sarvam 105B.';
          continue;
        }

        let parsed: unknown;
        try {
          parsed = JSON.parse(extractJsonObjectString(rawContent));
        } catch {
          lastError = 'Sarvam 105B output was not valid JSON.';
          continue;
        }

        const validated = validateSummary(parsed);
        if (!validated.valid) {
          lastError = validated.reason;
          continue;
        }

        modelResult = validated.data;
        lastError = null;
        break;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          lastError = 'Sarvam 105B request timed out.';
        } else {
          lastError = 'Network error calling Sarvam 105B.';
        }
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  const reviewStatus: 'ready' | 'needs_review' = modelResult ? 'ready' : 'needs_review';
  const output: CallSummaryOutput = modelResult
    ? {
        ...modelResult,
        urgent: modelResult.urgent || urgentKeywordHit !== null,
        stop_requested: modelResult.stop_requested || stopKeywordHit !== null,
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
        stop_requested: stopKeywordHit !== null,
        problem_resolved: false,
      };

  return {
    reviewStatus,
    output,
    urgentKeywordHit,
    stopKeywordHit,
    rawError: lastError,
  };
}
