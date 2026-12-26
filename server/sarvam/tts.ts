// Sarvam Bulbul v4 Flash TTS client via unified Sarvam gateway.
// Official API: POST https://api.sarvam.ai/text-to-speech (model: "bulbul:v4-flash")

import { cleanEnv, getSarvamApiKey } from './config.ts';
import { sarvamCoreJson } from './client.ts';
import { normalizeSupportedLanguageCode } from './languages.ts';

export const DEFAULT_TTS_MODEL = 'bulbul:v4-flash';
export const DEFAULT_V4_SPEAKER = 'shubh_enhi_ads';
const MAX_TEXT_CHARS = 500;

export async function generateTtsPreview(params: {
  text: string;
  language: string;
  speaker?: string;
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
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'Voice preview is not configured yet. Add SARVAM_API_KEY in Secrets or server/.env.',
    };
  }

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

  const model = cleanEnv('SARVAM_TTS_MODEL') || DEFAULT_TTS_MODEL;
  const requestedSpeaker = typeof params.speaker === 'string' ? params.speaker.trim() : '';
  const configuredSpeaker = cleanEnv('SARVAM_TTS_SPEAKER');
  const candidateSpeaker = requestedSpeaker || configuredSpeaker;
  const isV4Flash = model === 'bulbul:v4-flash';

  // bulbul:v4-flash uses persona IDs (<name>_<lang>_<style>) and rejects legacy v3 short names
  // like "shubh". Omit speaker when unset or non-persona so Sarvam uses its official default.
  const effectiveSpeaker = isV4Flash
    ? candidateSpeaker && candidateSpeaker.includes('_')
      ? candidateSpeaker
      : undefined
    : candidateSpeaker || 'shubh';

  const body: Record<string, unknown> = {
    text,
    language_code: languageCode,
    model,
    enable_preprocessing: true,
    ...(effectiveSpeaker ? { speaker: effectiveSpeaker } : {}),
  };

  const res = await sarvamCoreJson<{ audios?: unknown }>({
    path: '/text-to-speech',
    method: 'POST',
    apiKey,
    timeoutMs: 18000,
    body,
  });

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

  return {
    ok: true,
    audio_base64: audioBase64,
    content_type: 'audio/wav',
    model,
    speaker: effectiveSpeaker ?? (isV4Flash ? DEFAULT_V4_SPEAKER : 'shubh'),
    language_code: languageCode,
  };
}
