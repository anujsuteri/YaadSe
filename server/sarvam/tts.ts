// Sarvam Bulbul v4 Flash TTS client via unified Sarvam gateway.
// Official API: POST https://api.sarvam.ai/text-to-speech (model: "bulbul:v4-flash")

import { cleanEnv, getSarvamApiKey } from './config.ts';
import { sarvamCoreJson } from './client.ts';
import { normalizeSupportedLanguageCode } from './languages.ts';
import { getGeminiAudioClient } from '../gemini.ts';

export const DEFAULT_TTS_MODEL = 'bulbul:v4-flash';
export const DEFAULT_V4_SPEAKER = 'kavya_hi_conversational';
const MAX_TEXT_CHARS = 500;

export const ALLOWED_BULBUL_V4_SPEAKERS: readonly string[] = [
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

export function isValidBulbulV4Speaker(value: string): boolean {
  const clean = value.trim();
  if (!clean) return false;
  if (ALLOWED_BULBUL_V4_SPEAKERS.includes(clean)) return true;
  return /^[a-z0-9]+_[a-z0-9]+_[a-z0-9]+$/i.test(clean) && clean.length <= 64;
}

function mapSpeakerToGeminiVoice(speaker: string): string {
  const clean = speaker.trim().toLowerCase();
  if (clean.startsWith('ishita')) return 'Zephyr';
  if (clean.startsWith('simran') || clean.startsWith('kavya')) return 'Kore';
  if (clean.startsWith('aayan') || clean.startsWith('kabir')) return 'Charon';
  if (clean.startsWith('amit') || clean.startsWith('sumit')) return 'Fenrir';
  if (clean.startsWith('rahul') || clean.startsWith('shubh')) return 'Puck';
  if (/^(kavya|ishita|simran|priya|neha|pooja|ananya|roopa|shreya|ritu)/i.test(clean)) {
    return 'Kore';
  }
  return 'Puck';
}

async function generateGeminiTtsFallback(params: {
  text: string;
  languageCode: string;
  speaker: string;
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
  const audioAi = getGeminiAudioClient();
  if (!audioAi) {
    return {
      ok: false,
      status: 503,
      error: 'Voice preview is not configured yet. Add SARVAM_API_KEY in Secrets or server/.env.',
    };
  }

  const voice = mapSpeakerToGeminiVoice(params.speaker);
  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: params.text,
          annotations: [
            {
              type: 'speech_metadata',
              style:
                'Warm, caring, unhurried Indian phone-call voice speaking naturally to an elderly parent.',
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: params.languageCode,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return { ok: false, status: 502, error: 'Voice generator returned empty audio.' };
    }

    return {
      ok: true,
      audio_base64: audio.data,
      content_type: audio.mime_type || 'audio/wav',
      model: 'gemini-3.8-flash-lite-tts',
      speaker: params.speaker,
      language_code: params.languageCode,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Voice generation failed.';
    return { ok: false, status: 502, error: message.slice(0, 240) };
  }
}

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

  const effectiveSpeaker = isV4Flash
    ? candidateSpeaker && candidateSpeaker.includes('_')
      ? candidateSpeaker
      : DEFAULT_V4_SPEAKER
    : candidateSpeaker || 'kavya';

  if (!apiKey) {
    return generateGeminiTtsFallback({
      text,
      languageCode,
      speaker: effectiveSpeaker || DEFAULT_V4_SPEAKER,
    });
  }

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
    speaker: effectiveSpeaker ?? (isV4Flash ? DEFAULT_V4_SPEAKER : 'kavya'),
    language_code: languageCode,
  };
}
