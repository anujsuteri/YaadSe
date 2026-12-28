// Conversational phone-call AI engine for YaadSe's interactive Live Demo.
// Uses Gemini (gemini-3.5-flash-lite with thinking_level: minimal for fast low-latency voice turns)
// or Sarvam 105B, and weaves medicine + meal notes naturally into spoken regional languages.

import { getGeminiClient } from '../gemini.ts';
import { getSarvamApiKey } from './config.ts';
import { sarvamCoreJson } from './client.ts';
import {
  detectStopRequestKeyword,
  detectUrgentKeyword,
  SARVAM_MODEL_ID,
  summarizeTranscriptWithSarvam105B,
} from './sarvam105b.ts';
import { DEFAULT_V4_SPEAKER, generateTtsPreview } from './tts.ts';

export type DemoDoseOutcome = 'taken' | 'pending' | 'unclear' | 'paused';
export type DemoTriage = 'normal' | 'follow-up' | 'urgent';

export interface DemoHistoryTurn {
  speaker: 'yaadse' | 'parent';
  text: string;
}

export interface DemoTurnSuggestion {
  label: string;
  spokenText: string;
}

export interface DemoTurnResult {
  ok: true;
  replyText: string;
  englishGloss: string;
  doseOutcome: DemoDoseOutcome;
  triage: DemoTriage;
  issueNote: string | null;
  shouldEndCall: boolean;
  suggestedReplies: DemoTurnSuggestion[];
  audio_base64?: string;
  content_type?: string;
  audio_model?: string;
  source: 'gemini' | 'sarvam' | 'fallback';
}

export interface DemoSummaryResult {
  ok: true;
  doseOutcome: DemoDoseOutcome;
  triage: DemoTriage;
  headline: string;
  detail: string;
  actionPrompt: string;
  mood: string | null;
  food: string | null;
  problem: string | null;
}

const SPEAKER_META: Record<string, { label: string; gender: 'female' | 'male' }> = {
  kavya_hi_conversational: { label: 'Kavya', gender: 'female' },
  ishita_hi_devotional: { label: 'Ishita', gender: 'female' },
  simran_en_customer: { label: 'Simran', gender: 'female' },
  aayan_hi_conversational: { label: 'Aayan', gender: 'male' },
  amit_hi_conversational: { label: 'Amit', gender: 'male' },
  kabir_hi_conversational: { label: 'Kabir', gender: 'male' },
  rahul_hi_conversational: { label: 'Rahul', gender: 'male' },
  sumit_hi_conversational: { label: 'Sumit', gender: 'male' },
  shubh_enhi_ads: { label: 'Shubh', gender: 'male' },
};

function getSpeakerInfo(speakerId?: string): { id: string; label: string; gender: 'female' | 'male' } {
  const id = speakerId?.trim() || DEFAULT_V4_SPEAKER;
  const known = SPEAKER_META[id];
  if (known) return { id, ...known };
  const rawName = id.split('_')[0] || 'Kavya';
  const label = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const isFemale = /^(kavya|ishita|simran|priya|neha|pooja|ananya|roopa|shreya|ritu)/i.test(id);
  return { id, label, gender: isFemale ? 'female' : 'male' };
}

const DEMO_TURN_SCHEMA = {
  type: 'object',
  properties: {
    replyText: {
      type: 'string',
      description:
        'Natural spoken response in the target language (1-2 concise warm phone-call sentences, 10-28 words).',
    },
    englishGloss: {
      type: 'string',
      description: 'Short 1-line plain English meaning of what YaadSe just said.',
    },
    doseOutcome: {
      type: 'string',
      enum: ['taken', 'pending', 'unclear', 'paused'],
    },
    triage: {
      type: 'string',
      enum: ['normal', 'follow-up', 'urgent'],
    },
    issueNote: {
      type: 'string',
      description: 'Short note in English about any health discomfort or reason if mentioned, else empty string.',
    },
    shouldEndCall: {
      type: 'boolean',
      description:
        'True ONLY when the call is naturally complete (medicine + how they feel covered, OR urgent/stop requested, OR elder said goodbye).',
    },
    suggestedReplies: {
      type: 'array',
      description: 'Exactly 3 realistic short things the elderly parent could say next in the target language.',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', description: 'Short 2-5 word chip label in target language or simple Hindi/English' },
          spokenText: { type: 'string', description: 'Natural full spoken response the parent would say' },
        },
        required: ['label', 'spokenText'],
      },
    },
  },
  required: [
    'replyText',
    'englishGloss',
    'doseOutcome',
    'triage',
    'issueNote',
    'shouldEndCall',
    'suggestedReplies',
  ],
};

function buildSystemInstruction(params: {
  elderName: string;
  medicineName: string;
  medicineNote: string;
  language: string;
  speakerLabel: string;
  gender: 'female' | 'male';
}): string {
  return `You are ${params.speakerLabel}, a warm, respectful Indian family-care caller from YaadSe on a real phone call with an elderly parent named ${params.elderName}.

CALL CONTEXT (REMEMBER EVERY DETAIL THROUGHOUT THE CALL):
- Elder's name: ${params.elderName} (address warmly, e.g. "${params.elderName} जी" in Hindi when respectful/natural)
- Caller's name & grammatical gender: ${params.speakerLabel} (${params.gender}). In Hindi/Marathi/Punjabi you MUST use ${params.gender} verb forms consistently (${params.gender === 'female' ? 'बोल रही हूँ, कर रही हूँ, बता दूँगी, भेज रही हूँ' : 'बोल रहा हूँ, कर रहा हूँ, बता दूँगा, भेज रहा हूँ'}).
- Medicine reminder: ${params.medicineName}
- Meal / dosing instruction: ${params.medicineNote || 'none specified'}
- Call language: ${params.language}

HOW REAL INDIAN CARE CALLS SOUND (FOLLOW THIS TONE STRICTLY):
- Sound like a caring younger family member or gentle personal caregiver calling from home — NEVER like an IVR bot, telemarketer, or English-to-Hindi literal translation.
- Use natural spoken pauses (commas, "—"), warm backchannels ("अच्छा अच्छा", "बहुत बढ़िया", "अरे ध्यान रखिए"), and everyday words ("दवाई" instead of blunt "गोली").
- ALWAYS weave the meal note naturally into ${params.language} grammar (NEVER say raw English like "After breakfast" inside Hindi/regional speech):
  - Good Hindi opening (when note is "After breakfast"):
    "नमस्ते ${params.elderName} जी! मैं ${params.speakerLabel} बोल ${params.gender === 'female' ? 'रही हूँ' : 'रहा हूँ'}, यादसे से। सुबह का नाश्ता हो गया आपका? नाश्ते के बाद आपकी ${params.medicineName} लेनी थी ना, तो बस याद दिलाने के लिए फ़ोन किया था।"
  - Good Hindi opening (when note is "Empty stomach"):
    "नमस्ते ${params.elderName} जी, ${params.speakerLabel} बोल ${params.gender === 'female' ? 'रही हूँ' : 'रहा हूँ'} यादसे से। सुबह खाली पेट आपकी ${params.medicineName} लेने का समय हो गया है — क्या आपने अभी ले ली?"
  - Good Hindi reply if they say "Abhi nashta nahi kiya":
    "अच्छा कोई बात नहीं ${params.elderName} जी, आराम से पहले कुछ खा लीजिए, उसके बाद ही ${params.medicineName} लीजिएगा। वैसे आज तबीयत तो ठीक है ना?"
  - Good Hindi reply if they say "Haan le li":
    "बहुत बढ़िया ${params.elderName} जी! अच्छा किया। और बताइए, आज तबीयत कैसी लग रही है — नींद ठीक आई थी?"
  - Good Hindi reply if they ask "Hello? Kaun?":
    "अरे ${params.elderName} जी, मैं ${params.speakerLabel} बोल ${params.gender === 'female' ? 'रही हूँ' : 'रहा हूँ'} यादसे से — आपकी सुबह की दवाई याद दिलाने वाली कॉल है। आवाज़ साफ़ आ रही है ना?"
- Keep replies concise and natural (1–2 short spoken sentences, 14–32 words max) so TTS sounds crisp and unhurried.
- NEVER repeat a question that the elder already answered in the transcript. Always respond directly to what they just said.
- SAFETY & TRIAGE:
  - Urgent (chest pain, breathing difficulty, fainting, fall, severe dizziness): tell them calmly to sit down and rest right away, say you are alerting their family immediately so they call right now, set triage="urgent", shouldEndCall=true.
  - Follow-up (mild headache, fatigue, poor sleep, stomach upset, missed dose they can't find): empathize warmly, set triage="follow-up", note issueNote concisely in English, let them know family will check in today, and wrap up smoothly once medicine status is addressed.
  - Stop request ("band karo", "stop calling"): apologize politely, confirm calls are paused immediately, set doseOutcome="paused", triage="follow-up", shouldEndCall=true.
- Provide 3 short, realistic spoken \`suggestedReplies\` in ${params.language} matching what the elder might naturally say next.`;
}

function parseJsonSafe<T>(raw: string): T | null {
  try {
    const trimmed = raw.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const jsonText = fenced?.[1] ? fenced[1].trim() : trimmed;
    const start = jsonText.indexOf('{');
    const end = jsonText.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    return JSON.parse(jsonText.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

export async function generateDemoTurn(params: {
  mode: 'greeting' | 'reply';
  elderName: string;
  medicineName: string;
  medicineNote: string;
  language: string;
  speaker?: string;
  history: DemoHistoryTurn[];
  parentText?: string;
  includeAudio?: boolean;
}): Promise<DemoTurnResult | null> {
  const speakerInfo = getSpeakerInfo(params.speaker);
  const elder = params.elderName.trim() || 'Amma';
  const med = params.medicineName.trim() || 'Amlodipine 5 mg';
  const note = params.medicineNote.trim();
  const language = params.language.trim() || 'Hindi';

  const systemInstruction = buildSystemInstruction({
    elderName: elder,
    medicineName: med,
    medicineNote: note,
    language,
    speakerLabel: speakerInfo.label,
    gender: speakerInfo.gender,
  });

  const transcriptLines = params.history
    .slice(-10)
    .map((h) => `${h.speaker === 'yaadse' ? speakerInfo.label : elder}: ${h.text}`)
    .join('\n');

  const prompt =
    params.mode === 'greeting'
      ? `${elder} just picked up the ringing phone. Greet ${elder} warmly in natural spoken ${language} as ${speakerInfo.label} from YaadSe. Mention ${med} with its meal timing ("${note || 'scheduled time'}") naturally in everyday conversational phrasing—if it's after a meal, ask warmly if they've eaten first rather than sounding abrupt. Keep it to 1-2 natural spoken sentences. Set shouldEndCall=false, doseOutcome="unclear", triage="normal".`
      : `Conversation so far:\n${transcriptLines || '(none)'}\n\n${elder} just said: "${(params.parentText || '').trim()}"\n\nReply warmly and naturally in ${language} as ${speakerInfo.label} on a real phone call. Never repeat a question already answered. Return JSON only.`;

  let parsed: {
    replyText?: string;
    englishGloss?: string;
    doseOutcome?: string;
    triage?: string;
    issueNote?: string;
    shouldEndCall?: boolean;
    suggestedReplies?: Array<{ label?: string; spokenText?: string }>;
  } | null = null;
  let source: 'gemini' | 'sarvam' | 'fallback' = 'fallback';

  const ai = getGeminiClient();
  if (ai) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'minimal' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DEMO_TURN_SCHEMA,
        },
        store: false,
      });
      if (interaction.output_text) {
        parsed = parseJsonSafe(interaction.output_text);
        if (parsed?.replyText) source = 'gemini';
      }
    } catch {
      parsed = null;
    }
  }

  // Secondary AI path via Sarvam 105B when Gemini is unavailable/failed and SARVAM_API_KEY exists
  if (!parsed?.replyText) {
    const sarvamKey = getSarvamApiKey();
    if (sarvamKey) {
      const res = await sarvamCoreJson<{ choices?: Array<{ message?: { content?: unknown } }> }>({
        path: '/v2/chat/completions',
        method: 'POST',
        apiKey: sarvamKey,
        timeoutMs: 12000,
        body: {
          model: SARVAM_MODEL_ID,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
          temperature: 0.35,
          max_tokens: 450,
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'yaadse_demo_turn',
              strict: true,
              schema: { ...DEMO_TURN_SCHEMA, additionalProperties: false },
            },
          },
        },
      });
      const content = res.ok ? res.data?.choices?.[0]?.message?.content : null;
      if (typeof content === 'string') {
        parsed = parseJsonSafe(content);
        if (parsed?.replyText) source = 'sarvam';
      }
    }
  }

  if (!parsed?.replyText) {
    return null;
  }

  // Enforce keyword safety guards over LLM classification
  const fullParentText = [
    ...params.history.filter((h) => h.speaker === 'parent').map((h) => h.text),
    params.parentText || '',
  ].join(' ');
  const urgentHit = detectUrgentKeyword(fullParentText);
  const stopHit = detectStopRequestKeyword(fullParentText);

  const doseOutcome: DemoDoseOutcome = stopHit
    ? 'paused'
    : parsed.doseOutcome === 'taken' ||
        parsed.doseOutcome === 'pending' ||
        parsed.doseOutcome === 'paused' ||
        parsed.doseOutcome === 'unclear'
      ? parsed.doseOutcome
      : 'unclear';

  const triage: DemoTriage = urgentHit
    ? 'urgent'
    : parsed.triage === 'urgent' || parsed.triage === 'follow-up' || parsed.triage === 'normal'
      ? parsed.triage
      : stopHit
        ? 'follow-up'
        : 'normal';

  const cleanSuggested = Array.isArray(parsed.suggestedReplies)
    ? parsed.suggestedReplies
        .filter((s) => typeof s?.label === 'string' && typeof s?.spokenText === 'string')
        .slice(0, 3)
        .map((s) => ({ label: s.label!.trim(), spokenText: s.spokenText!.trim() }))
    : [];

  const result: DemoTurnResult = {
    ok: true,
    replyText: parsed.replyText.trim(),
    englishGloss: typeof parsed.englishGloss === 'string' ? parsed.englishGloss.trim() : '',
    doseOutcome,
    triage,
    issueNote:
      typeof parsed.issueNote === 'string' && parsed.issueNote.trim()
        ? parsed.issueNote.trim()
        : urgentHit
          ? `Mentioned "${urgentHit}"`
          : null,
    shouldEndCall: Boolean(parsed.shouldEndCall || stopHit || urgentHit),
    suggestedReplies: cleanSuggested,
    source,
  };

  if (params.includeAudio) {
    const tts = await generateTtsPreview({
      text: result.replyText,
      language,
      speaker: speakerInfo.id,
    });
    if (tts.ok) {
      result.audio_base64 = tts.audio_base64;
      result.content_type = tts.content_type;
      result.audio_model = tts.model;
    }
  }

  return result;
}

export async function summarizeDemoTranscript(params: {
  elderName: string;
  medicineName: string;
  language: string;
  history: DemoHistoryTurn[];
  currentOutcome: DemoDoseOutcome;
  currentTriage: DemoTriage;
}): Promise<DemoSummaryResult | null> {
  const elder = params.elderName.trim() || 'Amma';
  const med = params.medicineName.trim() || 'Amlodipine 5 mg';
  const transcriptText = params.history
    .map((h) => `${h.speaker === 'yaadse' ? 'YaadSe' : elder}: ${h.text}`)
    .join('\n');

  if (!transcriptText.trim()) return null;

  // Prefer Sarvam 105B if configured (matches production summarization)
  if (getSarvamApiKey()) {
    const sarvamRes = await summarizeTranscriptWithSarvam105B({
      transcript: transcriptText,
      medicineName: med,
    });
    if (sarvamRes.reviewStatus === 'ready') {
      const out = sarvamRes.output;
      const doseOutcome: DemoDoseOutcome = out.stop_requested
        ? 'paused'
        : out.medicine_taken === 'yes'
          ? 'taken'
          : out.medicine_taken === 'no'
            ? 'pending'
            : params.currentOutcome;
      const triage: DemoTriage = out.urgent
        ? 'urgent'
        : out.problem || out.stop_requested
          ? 'follow-up'
          : params.currentTriage;

      return {
        ok: true,
        doseOutcome,
        triage,
        headline:
          doseOutcome === 'paused'
            ? `Reminder calls paused for ${elder}`
            : triage === 'urgent'
              ? `Call ${elder} right away`
              : triage === 'follow-up'
                ? `Call ${elder} today`
                : doseOutcome === 'taken'
                  ? `${med} taken · All good`
                  : `${med} still pending`,
        detail: out.summary || `${elder} completed the check-in call.`,
        actionPrompt:
          triage === 'urgent'
            ? `Call ${elder} immediately.`
            : triage === 'follow-up'
              ? `Give ${elder} a warm check-in call today.`
              : doseOutcome === 'taken'
                ? 'Next reminder will run on schedule.'
                : `Check in if ${med} isn't taken soon.`,
        mood: out.mood,
        food: out.food,
        problem: out.problem,
      };
    }
  }

  const ai = getGeminiClient();
  if (!ai) return null;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: `Medicine: ${med}\nElder: ${elder}\nTranscript:\n${transcriptText}`,
      system_instruction:
        'Summarize this medicine reminder phone call concisely in plain English for the elder\'s family, using ONLY facts stated in the transcript.',
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            doseOutcome: { type: 'string', enum: ['taken', 'pending', 'unclear', 'paused'] },
            triage: { type: 'string', enum: ['normal', 'follow-up', 'urgent'] },
            headline: { type: 'string' },
            detail: { type: 'string' },
            actionPrompt: { type: 'string' },
            mood: { type: 'string' },
            food: { type: 'string' },
            problem: { type: 'string' },
          },
          required: ['doseOutcome', 'triage', 'headline', 'detail', 'actionPrompt', 'mood', 'food', 'problem'],
        },
      },
      store: false,
    });
    const parsed = interaction.output_text
      ? parseJsonSafe<{
          doseOutcome?: DemoDoseOutcome;
          triage?: DemoTriage;
          headline?: string;
          detail?: string;
          actionPrompt?: string;
          mood?: string;
          food?: string;
          problem?: string;
        }>(interaction.output_text)
      : null;

    if (!parsed?.headline || !parsed?.detail) return null;
    return {
      ok: true,
      doseOutcome: parsed.doseOutcome || params.currentOutcome,
      triage: parsed.triage || params.currentTriage,
      headline: parsed.headline,
      detail: parsed.detail,
      actionPrompt: parsed.actionPrompt || 'Next reminder runs on schedule.',
      mood: parsed.mood?.trim() || null,
      food: parsed.food?.trim() || null,
      problem: parsed.problem?.trim() || null,
    };
  } catch {
    return null;
  }
}
