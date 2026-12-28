// Sarvam Saaras v4 STT client via unified Sarvam gateway.
// Official API: POST https://api.sarvam.ai/speech-to-text (multipart/form-data)

import { getSarvamApiKey } from './config.ts';
import { sarvamCoreForm } from './client.ts';
import { normalizeSupportedLanguageCode } from './languages.ts';
import { getGeminiAudioClient } from '../gemini.ts';

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
  'video/webm',
]);

export function isAllowedAudioMime(mime: string, filename: string): boolean {
  const lowerMime = mime.toLowerCase().split(';')[0].trim();
  if (ALLOWED_AUDIO_MIMES.has(lowerMime)) return true;
  if (!lowerMime || lowerMime === 'application/octet-stream') {
    return /\.(webm|ogg|opus|wav|mp3|m4a|mp4|aac|flac)$/i.test(filename);
  }
  return false;
}

export async function transcribeMedicineAudioBuffer(params: {
  bytes: Uint8Array;
  mimeType: string;
  filename: string;
  language?: string;
}): Promise<
  | { ok: true; transcript: string; language_code: string | null; request_id: string | null }
  | { ok: false; status: number; error: string }
> {
  if (params.bytes.length === 0) {
    return { ok: false, status: 400, error: 'The recorded audio is empty. Please try again.' };
  }
  if (!isAllowedAudioMime(params.mimeType, params.filename)) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported audio format. Please record again or type it.',
    };
  }

  const languageCode = normalizeSupportedLanguageCode(params.language);
  const safeName =
    params.filename && /\.[a-z0-9]{2,5}$/i.test(params.filename)
      ? params.filename
      : 'medicine.webm';
  const cleanMime = (params.mimeType || 'audio/webm').split(';')[0].trim();

  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    const audioAi = getGeminiAudioClient();
    if (!audioAi) {
      return {
        ok: false,
        status: 503,
        error: 'Voice input is not configured yet. Add SARVAM_API_KEY in Secrets or server/.env.',
      };
    }

    try {
      const base64Audio = Buffer.from(params.bytes).toString('base64');
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: base64Audio,
            mime_type: cleanMime === 'video/webm' ? 'audio/webm' : cleanMime,
          },
          {
            type: 'text',
            text: `Transcribe the spoken response accurately${languageCode ? ` (expected language: ${languageCode})` : ''}. Return only the spoken words without commentary.`,
          },
        ],
        store: false,
      });
      const transcript = (interaction.output_text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
      if (!transcript) {
        return {
          ok: false,
          status: 422,
          error: 'Could not hear clearly. Please speak again or type your reply.',
        };
      }
      return {
        ok: true,
        transcript,
        language_code: languageCode,
        request_id: interaction.id ?? null,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Transcription failed.';
      return { ok: false, status: 502, error: message.slice(0, 220) };
    }
  }

  const outbound = new FormData();
  outbound.append('file', new Blob([Buffer.from(params.bytes)], { type: cleanMime }), safeName);
  outbound.append('model', 'saaras:v4');
  outbound.append('mode', 'transcribe');
  if (languageCode) {
    outbound.append('language_code', languageCode);
  }

  const res = await sarvamCoreForm<{
    transcript?: unknown;
    language_code?: unknown;
    request_id?: unknown;
  }>({
    path: '/speech-to-text',
    formData: outbound,
    apiKey,
    timeoutMs: 20000,
  });

  if (!res.ok) {
    if (res.unauthorized) {
      return {
        ok: false,
        status: 502,
        error: `Sarvam STT rejected the API key (${res.error}). Check SARVAM_API_KEY.`,
      };
    }
    if (res.rateLimited) {
      return {
        ok: false,
        status: 429,
        error: 'Speech service is busy right now. Please try again in a moment.',
      };
    }
    return {
      ok: false,
      status: res.timedOut ? 504 : 502,
      error: res.timedOut
        ? 'Speech transcription timed out. Please try again.'
        : `Sarvam STT error (HTTP ${res.status}): ${res.error}`,
    };
  }

  const transcript =
    typeof res.data.transcript === 'string'
      ? res.data.transcript.replace(/\s+/g, ' ').trim().slice(0, 120)
      : '';

  if (!transcript) {
    return {
      ok: false,
      status: 422,
      error: 'Could not hear a medicine name clearly. Please try again or type it.',
    };
  }

  return {
    ok: true,
    transcript,
    language_code: typeof res.data.language_code === 'string' ? res.data.language_code : languageCode,
    request_id: typeof res.data.request_id === 'string' ? res.data.request_id : null,
  };
}
