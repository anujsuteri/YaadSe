// Sarvam Translate client via unified Sarvam gateway.
// Official API: POST https://api.sarvam.ai/translate (model: "sarvam-translate:v1")

import { getSarvamApiKey } from './config.ts';
import { sarvamCoreJson } from './client.ts';
import { normalizeSupportedLanguageCode } from './languages.ts';

const SARVAM_TRANSLATE_MODEL = 'sarvam-translate:v1';
const MAX_INPUT_CHARS = 1500;

function detectSourceLanguageCode(text: string): string {
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN'; // Devanagari
  if (/[\u0980-\u09FF]/.test(text)) return 'bn-IN'; // Bengali / Assamese
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN'; // Gurmukhi
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN'; // Gujarati
  if (/[\u0B00-\u0B7F]/.test(text)) return 'od-IN'; // Odia
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN'; // Tamil
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN'; // Telugu
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN'; // Kannada
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN'; // Malayalam
  return 'en-IN';
}

export async function translateSummaryText(params: {
  text: string;
  targetLanguage: string;
  sourceLanguage?: string;
}): Promise<
  | {
      ok: true;
      translated_text: string;
      source_language_code: string;
      target_language_code: string;
      model: string;
      skipped?: boolean;
    }
  | { ok: false; status: number; error: string }
> {
  const apiKey = getSarvamApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'Translation is not configured yet. Add SARVAM_API_KEY in Secrets or server/.env.',
    };
  }

  const text = params.text.trim();
  if (!text) return { ok: false, status: 400, error: 'text is required.' };
  if (text.length > MAX_INPUT_CHARS) {
    return {
      ok: false,
      status: 400,
      error: `Text must be ${MAX_INPUT_CHARS} characters or fewer.`,
    };
  }

  const targetCode = normalizeSupportedLanguageCode(params.targetLanguage);
  if (!targetCode) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported target language. Choose one of the 12 YaadSe languages.',
    };
  }

  const rawSource = params.sourceLanguage?.trim() || 'auto';
  // sarvam-translate:v1 requires an explicit BCP-47 source_language_code (rejects "auto").
  const sourceCode =
    rawSource === 'auto'
      ? detectSourceLanguageCode(text)
      : normalizeSupportedLanguageCode(rawSource) ?? detectSourceLanguageCode(text);

  if (sourceCode === targetCode) {
    return {
      ok: true,
      translated_text: text,
      source_language_code: sourceCode,
      target_language_code: targetCode,
      model: SARVAM_TRANSLATE_MODEL,
      skipped: true,
    };
  }

  const res = await sarvamCoreJson<{
    translated_text?: unknown;
    source_language_code?: unknown;
  }>({
    path: '/translate',
    method: 'POST',
    apiKey,
    timeoutMs: 15000,
    body: {
      input: text,
      source_language_code: sourceCode,
      target_language_code: targetCode,
      model: SARVAM_TRANSLATE_MODEL,
    },
  });

  if (!res.ok) {
    if (res.unauthorized) {
      return {
        ok: false,
        status: 502,
        error: `Sarvam Translate rejected the API key (${res.error}). Check SARVAM_API_KEY.`,
      };
    }
    if (res.rateLimited) {
      return {
        ok: false,
        status: 429,
        error: 'Translation service is busy. Please try again in a moment.',
      };
    }
    return {
      ok: false,
      status: res.timedOut ? 504 : 502,
      error: res.timedOut
        ? 'Translation timed out. Please try again.'
        : `Sarvam Translate error (HTTP ${res.status}): ${res.error}`,
    };
  }

  const translatedText =
    typeof res.data.translated_text === 'string' ? res.data.translated_text.trim() : '';

  if (!translatedText) {
    return {
      ok: false,
      status: 502,
      error: 'Sarvam Translate returned an empty translation.',
    };
  }

  return {
    ok: true,
    translated_text: translatedText,
    source_language_code:
      typeof res.data.source_language_code === 'string'
        ? res.data.source_language_code
        : sourceCode,
    target_language_code: targetCode,
    model: SARVAM_TRANSLATE_MODEL,
  };
}
