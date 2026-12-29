// Client helpers for Sarvam Bulbul TTS, Saaras STT, Prism triage display, and Translate.
// All API calls go to the local Express server (/api/sarvam/*) — zero secrets in the browser.

import { ApiRequestError, apiRequestForm, apiRequestJson } from './apiClient';
import { cachedFetch, peekCached, setCached } from './dashboardCache';
import { naturalizeMealNote } from '@/data/liveDemoScript';

export const SUPPORTED_LANGUAGE_MAP = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Bengali: 'bn-IN',
  Tamil: 'ta-IN',
  Telugu: 'te-IN',
  Marathi: 'mr-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Punjabi: 'pa-IN',
  Odia: 'od-IN',
  Assamese: 'as-IN',
} as const;

export type SupportedLanguageName = keyof typeof SUPPORTED_LANGUAGE_MAP;
export type TriageLevel = 'normal' | 'follow-up' | 'urgent';
export type TriageSource = 'prism' | 'keyword_backup' | 'hybrid' | 'none';

export const SUPPORTED_LANGUAGE_NAMES: readonly SupportedLanguageName[] = [
  'English',
  'Hindi',
  'Bengali',
  'Tamil',
  'Telugu',
  'Marathi',
  'Gujarati',
  'Kannada',
  'Malayalam',
  'Punjabi',
  'Odia',
  'Assamese',
];

const SUMMARY_LANG_STORAGE_KEY = 'yaadse_summary_language';

export function getSavedSummaryLanguage(): SupportedLanguageName {
  if (typeof window === 'undefined') return 'English';
  try {
    const raw = window.localStorage.getItem(SUMMARY_LANG_STORAGE_KEY);
    if (raw && raw in SUPPORTED_LANGUAGE_MAP) {
      return raw as SupportedLanguageName;
    }
  } catch {
    // Ignore storage errors (private browsing, etc.)
  }
  return 'English';
}

export function saveSummaryLanguage(language: SupportedLanguageName): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SUMMARY_LANG_STORAGE_KEY, language);
  } catch {
    // Ignore storage errors
  }
}

export type VoiceGender = 'female' | 'male';

export interface BulbulVoiceOption {
  id: string;
  label: string;
  hint: string;
  gender: VoiceGender;
}

export const BULBUL_V4_VOICES: readonly BulbulVoiceOption[] = [
  { id: 'ritu_hi_customer', label: 'Ritu', hint: 'Female · Default, Hindi & conversational', gender: 'female' },
  { id: 'kavya_hi_conversational', label: 'Kavya', hint: 'Female · Warm & conversational', gender: 'female' },
  { id: 'ishita_hi_devotional', label: 'Ishita', hint: 'Female · Calm & gentle', gender: 'female' },
  { id: 'simran_en_customer', label: 'Simran', hint: 'Female · Friendly English', gender: 'female' },
  { id: 'aayan_hi_conversational', label: 'Aayan', hint: 'Male · Hindi conversational', gender: 'male' },
  { id: 'amit_hi_conversational', label: 'Amit', hint: 'Male · Hindi conversational', gender: 'male' },
  { id: 'kabir_hi_conversational', label: 'Kabir', hint: 'Male · Hindi conversational', gender: 'male' },
  { id: 'rahul_hi_conversational', label: 'Rahul', hint: 'Male · Hindi conversational', gender: 'male' },
  { id: 'sumit_hi_conversational', label: 'Sumit', hint: 'Male · Hindi conversational', gender: 'male' },
  { id: 'shubh_enhi_ads', label: 'Shubh', hint: 'Male · Crisp Hinglish', gender: 'male' },
];

export function getVoiceGender(speakerId: string): VoiceGender {
  const clean = speakerId.trim().toLowerCase();
  const match = BULBUL_V4_VOICES.find((v) => v.id === clean);
  if (match) return match.gender;
  if (/^(kavya|ishita|simran|priya|neha|pooja|ananya|roopa|shreya|ritu|suhani|tanya|meera)/i.test(clean)) {
    return 'female';
  }
  return 'male';
}

const TTS_SPEAKER_STORAGE_KEY = 'yaadse_tts_speaker';

export function hasSavedTtsSpeaker(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(TTS_SPEAKER_STORAGE_KEY);
    return Boolean(raw && BULBUL_V4_VOICES.some((v) => v.id === raw));
  } catch {
    return false;
  }
}

export function getSavedTtsSpeaker(): string {
  if (typeof window === 'undefined') return BULBUL_V4_VOICES[0].id;
  try {
    const raw = window.localStorage.getItem(TTS_SPEAKER_STORAGE_KEY);
    if (raw && BULBUL_V4_VOICES.some((v) => v.id === raw)) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return BULBUL_V4_VOICES[0].id;
}

export function saveTtsSpeaker(speakerId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TTS_SPEAKER_STORAGE_KEY, speakerId);
  } catch {
    // Ignore storage errors
  }
}

const VOICE_PREF_CACHE_KEY = 'sarvam:voice-pref';
const AGENT_VOICE_CACHE_KEY = 'sarvam:agent-voice';

export function peekVoicePreference(): string | null {
  return peekCached<string | null>(VOICE_PREF_CACHE_KEY);
}

export async function fetchVoicePreference(): Promise<string | null> {
  try {
    return await cachedFetch(
      VOICE_PREF_CACHE_KEY,
      async () => {
        const data = await apiRequestJson<{ ok?: boolean; speaker?: string | null }>(
          '/api/voice-preference'
        );
        if (data.ok === true && typeof data.speaker === 'string' && data.speaker.trim()) {
          return data.speaker.trim();
        }
        return null;
      },
      { maxAgeMs: 120_000 }
    );
  } catch {
    return peekVoicePreference();
  }
}

export async function saveVoicePreference(
  speaker: string
): Promise<{ ok: true; speaker: string } | { ok: false; error: string }> {
  try {
    const data = await apiRequestJson<{ ok?: boolean; speaker?: string; error?: string }>(
      '/api/voice-preference',
      {
        method: 'PUT',
        body: JSON.stringify({ speaker }),
      },
      'Could not save voice preference right now.'
    );
    if (data.ok === true && typeof data.speaker === 'string') {
      setCached(VOICE_PREF_CACHE_KEY, data.speaker);
      return { ok: true, speaker: data.speaker };
    }
    return { ok: false, error: data.error || 'Could not save voice preference right now.' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not save voice preference right now.',
    };
  }
}

export interface AgentVoiceInfo {
  source: 'samvaad' | 'env' | 'default';
  speaker: string;
  model: string;
  perLanguageVoices: Record<string, string>;
  syncedFromAgent: boolean;
}

export function peekAgentVoice(): AgentVoiceInfo | null {
  return peekCached<AgentVoiceInfo | null>(AGENT_VOICE_CACHE_KEY);
}

export async function fetchAgentVoice(): Promise<AgentVoiceInfo | null> {
  try {
    return await cachedFetch(
      AGENT_VOICE_CACHE_KEY,
      async () => {
        const data = await apiRequestJson<{
          ok?: boolean;
          source?: string;
          speaker?: string;
          model?: string;
          perLanguageVoices?: Record<string, string>;
          syncedFromAgent?: boolean;
        }>('/api/sarvam/agent-voice');
        if (data.ok !== true || typeof data.speaker !== 'string') return null;
        const source: AgentVoiceInfo['source'] =
          data.source === 'samvaad' || data.source === 'env' ? data.source : 'default';
        return {
          source,
          speaker: data.speaker,
          model: typeof data.model === 'string' ? data.model : 'bulbul:v4-flash',
          perLanguageVoices:
            data.perLanguageVoices && typeof data.perLanguageVoices === 'object'
              ? data.perLanguageVoices
              : {},
          syncedFromAgent: data.syncedFromAgent === true,
        };
      },
      { maxAgeMs: 120_000 }
    );
  } catch {
    return peekAgentVoice();
  }
}

export function getBcp47ForLanguage(language: string): string {
  if (language in SUPPORTED_LANGUAGE_MAP) {
    return SUPPORTED_LANGUAGE_MAP[language as SupportedLanguageName];
  }
  if (language.toLowerCase() === 'or-in' || language.toLowerCase() === 'oriya') {
    return 'od-IN';
  }
  if (/^[a-z]{2}-IN$/i.test(language)) return language;
  return 'hi-IN';
}

const BCP47_TO_LANGUAGE_NAME: Record<string, SupportedLanguageName> = {
  'en-in': 'English',
  'hi-in': 'Hindi',
  'bn-in': 'Bengali',
  'ta-in': 'Tamil',
  'te-in': 'Telugu',
  'mr-in': 'Marathi',
  'gu-in': 'Gujarati',
  'kn-in': 'Kannada',
  'ml-in': 'Malayalam',
  'pa-in': 'Punjabi',
  'od-in': 'Odia',
  'or-in': 'Odia',
  'as-in': 'Assamese',
};

export function getLanguageNameForBcp47(code: string): string {
  const normalized = code.trim().toLowerCase();
  return BCP47_TO_LANGUAGE_NAME[normalized] ?? code;
}

export function isSarvamEdgeConfigured(): boolean {
  return true;
}

/**
 * Builds a warm, short reminder preview sentence in the elder's chosen language
 * so Bulbul TTS sounds natural for the family member checking the voice.
 */
export function buildReminderPreviewText(params: {
  elderName?: string;
  medicineName?: string;
  note?: string;
  language: string;
}): string {
  const elder = params.elderName?.trim() || 'Amma';
  const med = params.medicineName?.trim() || 'Vitamin D3';
  const lang = params.language;
  const mealPhrase = params.note?.trim() ? naturalizeMealNote(params.note.trim(), lang) : '';

  switch (lang) {
    case 'Hindi':
      return `नमस्ते ${elder}, आपकी ${med} की दवाई${mealPhrase ? ` ${mealPhrase}` : ''} लेने का समय हो गया है। क्या आपने दवाई ले ली?`;
    case 'Bengali':
      return `নমস্কার ${elder}, আপনার ${med} ওষুধ${mealPhrase ? ` ${mealPhrase}` : ''} খাওয়ার সময় হয়েছে। আপনি কি ওষুধ খেয়েছেন?`;
    case 'Tamil':
      return `வணக்கம் ${elder}, உங்கள் ${med} மருந்து${mealPhrase ? ` ${mealPhrase}` : ''} எடுத்துக்கொள்ளும் நேரம் ஆகிவிட்டது. எடுத்துக்கொண்டீர்களா?`;
    case 'Telugu':
      return `నమస్కారం ${elder}, మీ ${med} మందు${mealPhrase ? ` ${mealPhrase}` : ''} వేసుకునే సమయం అయింది. వేసుకున్నారా?`;
    case 'Marathi':
      return `नमस्कार ${elder}, तुमचे ${med} औषध${mealPhrase ? ` ${mealPhrase}` : ''} घेण्याची वेळ झाली आहे. तुम्ही औषध घेतले का?`;
    case 'Gujarati':
      return `નમસ્તે ${elder}, તમારી ${med} દવા${mealPhrase ? ` ${mealPhrase}` : ''} લેવાનો સમય થઈ ગયો છે. શું તમે દવા લીધી?`;
    case 'Kannada':
      return `ನಮಸ್ಕಾರ ${elder}, ನಿಮ್ಮ ${med} ಔಷಧಿ${mealPhrase ? ` ${mealPhrase}` : ''} ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯವಾಗಿದೆ. ತೆಗೆದುಕೊಂಡಿದ್ದೀರಾ?`;
    case 'Malayalam':
      return `നമസ്കാരം ${elder}, നിങ്ങളുടെ ${med} മരുന്ന്${mealPhrase ? ` ${mealPhrase}` : ''} കഴിക്കാനുള്ള സമയമായി. കഴിച്ചോ?`;
    case 'Punjabi':
      return `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${elder}, ਤੁਹਾਡੀ ${med} ਦਵਾਈ${mealPhrase ? ` ${mealPhrase}` : ''} ਲੈਣ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ। ਕੀ ਤੁਸੀਂ ਲੈ ਲਈ?`;
    case 'Odia':
      return `ନମସ୍କାର ${elder}, ଆପଣଙ୍କର ${med} ଔଷଧ${mealPhrase ? ` ${mealPhrase}` : ''} ଖାଇବାର ସମୟ ହୋଇଗଲା। ଖାଇଲେ କି?`;
    case 'Assamese':
      return `নমস্কাৰ ${elder}, আপোনাৰ ${med} দৰৱ${mealPhrase ? ` ${mealPhrase}` : ''} খোৱাৰ সময় হৈছে। খালে নেকি?`;
    default:
      return `Hello ${elder}, it is time for your ${med}${mealPhrase ? `, ${mealPhrase}` : ''}. Have you taken it?`;
  }
}

export function resolveCallTriageLevel(call: {
  triage_level?: TriageLevel | null;
  urgent?: boolean;
  problem?: string | null;
  review_status?: 'ready' | 'needs_review';
  call_status?: string;
}): TriageLevel {
  if (
    call.triage_level === 'urgent' ||
    call.triage_level === 'follow-up' ||
    call.triage_level === 'normal'
  ) {
    return call.urgent ? 'urgent' : call.triage_level;
  }
  if (call.urgent) return 'urgent';
  if (
    call.problem ||
    call.review_status === 'needs_review' ||
    call.call_status === 'no_answer' ||
    call.call_status === 'busy' ||
    call.call_status === 'failed'
  ) {
    return 'follow-up';
  }
  return 'normal';
}

export type TtsPreviewResult =
  | {
      ok: true;
      audio_base64: string;
      content_type: string;
      model: string;
      speaker: string;
    }
  | { ok: false; error: string };

export async function requestTtsPreview(params: {
  text: string;
  language: string;
  speaker?: string;
  model?: string;
  emotion?: string;
  pace?: number;
  pitch?: number;
  loudness?: number;
  temperature?: number;
  signal?: AbortSignal;
}): Promise<TtsPreviewResult> {
  try {
    const data = await apiRequestJson<{
      ok?: boolean;
      audio_base64?: string;
      content_type?: string;
      model?: string;
      speaker?: string;
    }>(
      '/api/sarvam/tts-preview',
      {
        method: 'POST',
        body: JSON.stringify({
          text: params.text,
          language: params.language,
          ...(params.speaker ? { speaker: params.speaker } : {}),
          ...(params.model ? { model: params.model } : {}),
          ...(params.emotion ? { emotion: params.emotion } : {}),
          ...(typeof params.pace === 'number' ? { pace: params.pace } : {}),
          ...(typeof params.pitch === 'number' ? { pitch: params.pitch } : {}),
          ...(typeof params.loudness === 'number' ? { loudness: params.loudness } : {}),
          ...(typeof params.temperature === 'number' ? { temperature: params.temperature } : {}),
        }),
        signal: params.signal,
      },
      'Could not reach the server for voice preview.'
    );

    if (data.ok !== true || typeof data.audio_base64 !== 'string') {
      return { ok: false, error: 'Could not generate voice preview right now.' };
    }

    return {
      ok: true,
      audio_base64: data.audio_base64,
      content_type: typeof data.content_type === 'string' ? data.content_type : 'audio/wav',
      model: typeof data.model === 'string' ? data.model : 'bulbul:v4-flash',
      speaker: typeof data.speaker === 'string' ? data.speaker : BULBUL_V4_VOICES[0].id,
    };
  } catch (err) {
    if (err instanceof ApiRequestError && err.aborted) {
      return { ok: false, error: 'Voice preview cancelled.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not generate voice preview right now.',
    };
  }
}

export type SttMedicineResult =
  | { ok: true; transcript: string; language_code: string | null }
  | { ok: false; error: string };

export async function transcribeMedicineSpeech(params: {
  blob: Blob;
  filename: string;
  language?: string;
  signal?: AbortSignal;
}): Promise<SttMedicineResult> {
  const formData = new FormData();
  formData.append('file', params.blob, params.filename);
  if (params.language) {
    formData.append('language', getBcp47ForLanguage(params.language));
  }

  try {
    const data = await apiRequestForm<{
      ok?: boolean;
      transcript?: string;
      language_code?: string | null;
    }>(
      '/api/sarvam/stt-medicine',
      formData,
      params.signal,
      'Could not reach the local server for voice input. Make sure npm run dev is running.'
    );

    if (data.ok !== true || typeof data.transcript !== 'string' || !data.transcript.trim()) {
      return {
        ok: false,
        error: 'Could not hear the medicine name clearly. Please try again or type it.',
      };
    }

    return {
      ok: true,
      transcript: data.transcript.trim(),
      language_code: typeof data.language_code === 'string' ? data.language_code : null,
    };
  } catch (err) {
    if (err instanceof ApiRequestError && err.aborted) {
      return { ok: false, error: 'Voice transcription cancelled.' };
    }
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : 'Could not hear the medicine name clearly. Please try again or type it.',
    };
  }
}

export type TranslateSummaryResult =
  | {
      ok: true;
      translated_text: string;
      source_language_code: string;
      target_language_code: string;
    }
  | { ok: false; error: string };

export async function translateCallSummary(params: {
  text: string;
  targetLanguage: SupportedLanguageName;
  sourceLanguage?: string;
  signal?: AbortSignal;
}): Promise<TranslateSummaryResult> {
  try {
    const data = await apiRequestJson<{
      ok?: boolean;
      translated_text?: string;
      source_language_code?: string;
      target_language_code?: string;
    }>(
      '/api/sarvam/translate-summary',
      {
        method: 'POST',
        body: JSON.stringify({
          text: params.text,
          source_language: params.sourceLanguage
            ? getBcp47ForLanguage(params.sourceLanguage)
            : 'auto',
          target_language: getBcp47ForLanguage(params.targetLanguage),
        }),
        signal: params.signal,
      },
      'Could not reach the local server for translation. Make sure npm run dev is running.'
    );

    if (data.ok !== true || typeof data.translated_text !== 'string') {
      return { ok: false, error: 'Could not translate this summary right now.' };
    }

    return {
      ok: true,
      translated_text: data.translated_text,
      source_language_code:
        typeof data.source_language_code === 'string' ? data.source_language_code : 'auto',
      target_language_code:
        typeof data.target_language_code === 'string'
          ? data.target_language_code
          : getBcp47ForLanguage(params.targetLanguage),
    };
  } catch (err) {
    if (err instanceof ApiRequestError && err.aborted) {
      return { ok: false, error: 'Translation cancelled.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not translate this summary right now.',
    };
  }
}

export interface DemoTurnApiResponse {
  ok: true;
  replyText: string;
  englishGloss: string;
  doseOutcome: 'taken' | 'pending' | 'unclear' | 'paused';
  triage: 'normal' | 'follow-up' | 'urgent';
  issueNote: string | null;
  shouldEndCall: boolean;
  suggestedReplies: Array<{ label: string; spokenText: string }>;
  audio_base64?: string;
  content_type?: string;
  audio_model?: string;
  source?: string;
}

export async function requestDemoTurn(params: {
  mode: 'greeting' | 'reply';
  elderName: string;
  medicineName: string;
  medicineNote: string;
  language: string;
  speaker?: string;
  history: Array<{ speaker: 'yaadse' | 'parent'; text: string }>;
  parentText?: string;
  includeAudio?: boolean;
  signal?: AbortSignal;
}): Promise<DemoTurnApiResponse | null> {
  try {
    const data = await apiRequestJson<DemoTurnApiResponse & { ok?: boolean }>(
      '/api/sarvam/demo-turn',
      {
        method: 'POST',
        body: JSON.stringify(params),
        signal: params.signal,
      },
      'Live call brain unavailable.'
    );
    if (data?.ok === true && typeof data.replyText === 'string') {
      return data;
    }
    return null;
  } catch {
    return null;
  }
}

export async function requestDemoSummary(params: {
  elderName: string;
  medicineName: string;
  language: string;
  history: Array<{ speaker: 'yaadse' | 'parent'; text: string }>;
  currentOutcome: 'taken' | 'pending' | 'unclear' | 'paused';
  currentTriage: 'normal' | 'follow-up' | 'urgent';
  signal?: AbortSignal;
}): Promise<{
  ok: true;
  doseOutcome: 'taken' | 'pending' | 'unclear' | 'paused';
  triage: 'normal' | 'follow-up' | 'urgent';
  headline: string;
  detail: string;
  actionPrompt: string;
  mood: string | null;
  food: string | null;
  problem: string | null;
} | null> {
  try {
    const data = await apiRequestJson<{
      ok?: boolean;
      doseOutcome?: 'taken' | 'pending' | 'unclear' | 'paused';
      triage?: 'normal' | 'follow-up' | 'urgent';
      headline?: string;
      detail?: string;
      actionPrompt?: string;
      mood?: string | null;
      food?: string | null;
      problem?: string | null;
    }>(
      '/api/sarvam/demo-turn',
      {
        method: 'POST',
        body: JSON.stringify({ mode: 'summary', ...params }),
        signal: params.signal,
      },
      'Summary unavailable.'
    );
    if (data?.ok === true && data.headline && data.detail) {
      return {
        ok: true,
        doseOutcome: data.doseOutcome || params.currentOutcome,
        triage: data.triage || params.currentTriage,
        headline: data.headline,
        detail: data.detail,
        actionPrompt: data.actionPrompt || '',
        mood: data.mood ?? null,
        food: data.food ?? null,
        problem: data.problem ?? null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function transcribeDemoAudio(params: {
  blob: Blob;
  filename: string;
  language?: string;
  signal?: AbortSignal;
}): Promise<SttMedicineResult> {
  const formData = new FormData();
  formData.append('file', params.blob, params.filename);
  if (params.language) {
    formData.append('language', params.language);
  }
  try {
    const data = await apiRequestForm<{
      ok?: boolean;
      transcript?: string;
      language_code?: string | null;
    }>('/api/sarvam/demo-stt', formData, params.signal, 'Could not transcribe voice reply.');
    if (data.ok !== true || typeof data.transcript !== 'string' || !data.transcript.trim()) {
      return { ok: false, error: 'Could not hear clearly. Please speak again or type below.' };
    }
    return {
      ok: true,
      transcript: data.transcript.trim(),
      language_code: typeof data.language_code === 'string' ? data.language_code : null,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not transcribe voice reply.',
    };
  }
}

