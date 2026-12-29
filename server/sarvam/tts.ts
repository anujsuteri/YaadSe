// Sarvam Bulbul v4 TTS client via unified Sarvam gateway.
// Official API: POST https://api.sarvam.ai/text-to-speech
// Supports expressive prosody controls (pace, pitch, loudness, temperature) and emotion presets.

import { cleanEnv, getSarvamApiKey } from './config.ts';
import { sarvamCoreJson } from './client.ts';
import { normalizeSupportedLanguageCode } from './languages.ts';

export const DEFAULT_TTS_MODEL = 'bulbul:v4-flash';
export const DEFAULT_V4_SPEAKER = 'ritu_hi_customer';
const FALLBACK_V4_SPEAKER = 'kavya_hi_conversational';
const MAX_TEXT_CHARS = 500;
const MAX_CACHE_ENTRIES = 40;

export type TtsEmotion =
  | 'warm'
  | 'gentle'
  | 'caring'
  | 'reassuring'
  | 'happy'
  | 'joyful'
  | 'calm';

export interface TtsProsody {
  pace?: number;
  pitch?: number;
  loudness?: number;
  temperature?: number;
}

const EMOTION_PRESETS: Record<TtsEmotion, Required<TtsProsody>> = {
  warm: { pace: 0.96, pitch: 0.05, loudness: 1.05, temperature: 0.72 },
  gentle: { pace: 0.92, pitch: 0.01, loudness: 0.98, temperature: 0.66 },
  caring: { pace: 0.94, pitch: 0.02, loudness: 1.0, temperature: 0.72 },
  reassuring: { pace: 0.9, pitch: -0.06, loudness: 1.0, temperature: 0.68 },
  happy: { pace: 0.95, pitch: 0.04, loudness: 1.04, temperature: 0.78 },
  joyful: { pace: 0.96, pitch: 0.07, loudness: 1.06, temperature: 0.8 },
  calm: { pace: 0.9, pitch: -0.02, loudness: 0.96, temperature: 0.6 },
};

const ALLOWED_TTS_MODELS = new Set<string>([
  'bulbul:v4-flash',
  'bulbul:v3',
]);

export const ALLOWED_BULBUL_V4_SPEAKERS: readonly string[] = [
  'ritu_hi_customer',
  'kavya_hi_conversational',
  'ishita_hi_devotional',
  'simran_en_customer',
  'aayan_hi_conversational',
  'amit_hi_conversational',
  'kabir_hi_conversational',
  'rahul_hi_conversational',
  'sumit_hi_conversational',
  'shubh_enhi_ads',
];

interface CachedTtsResult {
  audio_base64: string;
  content_type: string;
  model: string;
  speaker: string;
  language_code: string;
}

const ttsCache = new Map<string, CachedTtsResult>();

function clampNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.max(min, Math.min(max, Number(value.toFixed(2))));
}

function normalizeEmotion(raw?: string): TtsEmotion | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw.trim().toLowerCase();
  if (clean in EMOTION_PRESETS) return clean as TtsEmotion;
  return undefined;
}

function resolveProsody(params: {
  emotion?: string;
  pace?: number;
  pitch?: number;
  loudness?: number;
  temperature?: number;
}): Required<TtsProsody> | null {
  const emotion = normalizeEmotion(params.emotion);
  const base = emotion ? EMOTION_PRESETS[emotion] : null;
  const pace = clampNumber(params.pace, 0.5, 2.0) ?? base?.pace;
  const pitch = clampNumber(params.pitch, -0.5, 0.5) ?? base?.pitch;
  const loudness = clampNumber(params.loudness, 0.1, 2.5) ?? base?.loudness;
  const temperature = clampNumber(params.temperature, 0.01, 1.0) ?? base?.temperature;

  if (
    pace === undefined &&
    pitch === undefined &&
    loudness === undefined &&
    temperature === undefined
  ) {
    return null;
  }

  return {
    pace: pace ?? 1.0,
    pitch: pitch ?? 0.0,
    loudness: loudness ?? 1.0,
    temperature: temperature ?? 0.65,
  };
}

function getCachedTts(key: string): CachedTtsResult | null {
  const hit = ttsCache.get(key);
  if (!hit) return null;
  // Refresh LRU order
  ttsCache.delete(key);
  ttsCache.set(key, hit);
  return hit;
}

function setCachedTts(key: string, value: CachedTtsResult): void {
  if (ttsCache.has(key)) ttsCache.delete(key);
  ttsCache.set(key, value);
  while (ttsCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = ttsCache.keys().next().value;
    if (oldestKey === undefined) break;
    ttsCache.delete(oldestKey);
  }
}

export function isValidBulbulV4Speaker(value: string): boolean {
  const clean = value.trim();
  if (!clean) return false;
  if (ALLOWED_BULBUL_V4_SPEAKERS.includes(clean)) return true;
  return /^[a-z0-9]+(?:_[a-z0-9]+){1,4}$/i.test(clean) && clean.length <= 64;
}

async function callSarvamTts(params: {
  apiKey: string;
  text: string;
  languageCode: string;
  model: string;
  speaker?: string;
  prosody: Required<TtsProsody> | null;
}) {
  const body: Record<string, unknown> = {
    text: params.text,
    language_code: params.languageCode,
    model: params.model,
    enable_preprocessing: true,
    ...(params.speaker ? { speaker: params.speaker } : {}),
    ...(params.prosody
      ? {
          pace: params.prosody.pace,
          pitch: params.prosody.pitch,
          loudness: params.prosody.loudness,
          temperature: params.prosody.temperature,
        }
      : {}),
  };

  return sarvamCoreJson<{ audios?: unknown }>({
    path: '/text-to-speech',
    method: 'POST',
    apiKey: params.apiKey,
    timeoutMs: 18000,
    body,
  });
}

export async function generateTtsPreview(params: {
  text: string;
  language: string;
  speaker?: string;
  model?: string;
  emotion?: string;
  pace?: number;
  pitch?: number;
  loudness?: number;
  temperature?: number;
}): Promise<
  | {
      ok: true;
      audio_base64: string;
      content_type: string;
      model: string;
      speaker: string;
      language_code: string;
    }
  | { ok: false; status: number; error: string }
> {
  const apiKey = getSarvamApiKey();

  const text = params.text.replace(/\s+/g, ' ').trim();
  if (!text) return { ok: false, status: 400, error: 'text is required.' };
  if (text.length > MAX_TEXT_CHARS) {
    return {
      ok: false,
      status: 400,
      error: `Preview text must be ${MAX_TEXT_CHARS} characters or fewer.`,
    };
  }

  const languageCode = normalizeSupportedLanguageCode(params.language);
  if (!languageCode) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported language. Choose one of the 12 supported YaadSe languages.',
    };
  }

  const requestedRaw = typeof params.model === 'string' ? params.model.trim() : '';
  const envModel = cleanEnv('SARVAM_TTS_MODEL');
  const requestedModel = ALLOWED_TTS_MODELS.has(requestedRaw)
    ? requestedRaw
    : envModel && ALLOWED_TTS_MODELS.has(envModel)
      ? envModel
      : DEFAULT_TTS_MODEL;

  const requestedSpeaker = typeof params.speaker === 'string' ? params.speaker.trim() : '';
  const configuredSpeaker = cleanEnv('SARVAM_TTS_SPEAKER');
  const candidateSpeaker = requestedSpeaker || configuredSpeaker;
  const isV4 = requestedModel.startsWith('bulbul:v4');

  const effectiveSpeaker = isV4
    ? candidateSpeaker && candidateSpeaker.includes('_')
      ? candidateSpeaker
      : DEFAULT_V4_SPEAKER
    : candidateSpeaker || 'ritu';

  const prosody = resolveProsody({
    emotion: params.emotion,
    pace: params.pace,
    pitch: params.pitch,
    loudness: params.loudness,
    temperature: params.temperature,
  });

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'Voice preview is not configured yet. Add SARVAM_API_KEY in Secrets or server/.env.',
    };
  }

  const cacheKey = JSON.stringify([
    requestedModel,
    effectiveSpeaker,
    languageCode,
    prosody ?? null,
    text,
  ]);
  const cached = getCachedTts(cacheKey);
  if (cached) {
    return { ok: true, ...cached };
  }

  const activeModel = requestedModel;

  let res = await callSarvamTts({
    apiKey,
    text,
    languageCode,
    model: activeModel,
    speaker: effectiveSpeaker,
    prosody,
  });

  // If a prosody field was rejected with 400/422, retry once with core fields only.
  if (
    !res.ok &&
    !res.unauthorized &&
    !res.rateLimited &&
    prosody !== null &&
    (res.status === 400 || res.status === 422)
  ) {
    res = await callSarvamTts({
      apiKey,
      text,
      languageCode,
      model: activeModel,
      speaker: effectiveSpeaker,
      prosody: null,
    });
  }

  let resolvedSpeaker = effectiveSpeaker;

  // Fallback gracefully if a custom/default speaker ID is rejected by the TTS gateway
  if (
    !res.ok &&
    !res.unauthorized &&
    !res.rateLimited &&
    isV4 &&
    effectiveSpeaker !== FALLBACK_V4_SPEAKER &&
    (res.status === 400 || res.status === 422) &&
    /speaker/i.test(res.error || '')
  ) {
    resolvedSpeaker = FALLBACK_V4_SPEAKER;
    res = await callSarvamTts({
      apiKey,
      text,
      languageCode,
      model: activeModel,
      speaker: resolvedSpeaker,
      prosody: null,
    });
  }

  if (!res.ok) {
    if (res.unauthorized) {
      return {
        ok: false,
        status: 502,
        error: `Sarvam TTS rejected the API key (${res.error}). Check SARVAM_API_KEY.`,
      };
    }
    if (res.rateLimited) {
      return {
        ok: false,
        status: 429,
        error: 'Voice preview service is busy. Please try again in a moment.',
      };
    }
    return {
      ok: false,
      status: res.timedOut ? 504 : 502,
      error: res.timedOut
        ? 'Voice preview timed out. Please try again.'
        : `Sarvam TTS error (HTTP ${res.status}): ${res.error}`,
    };
  }

  const audioBase64 =
    Array.isArray(res.data.audios) && typeof res.data.audios[0] === 'string'
      ? res.data.audios[0].trim()
      : '';

  if (!audioBase64) {
    return { ok: false, status: 502, error: 'Sarvam TTS did not return audio data.' };
  }

  const payload: CachedTtsResult = {
    audio_base64: audioBase64,
    content_type: 'audio/wav',
    model: activeModel,
    speaker: resolvedSpeaker ?? (activeModel.startsWith('bulbul:v4') ? DEFAULT_V4_SPEAKER : 'ritu'),
    language_code: languageCode,
  };
  setCachedTts(cacheKey, payload);

  return {
    ok: true,
    ...payload,
  };
}
