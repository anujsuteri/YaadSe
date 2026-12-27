// Exact 12 supported Sarvam Samvaad languages (11 Indian languages + English) + Prism Decisions helpers.

export const SUPPORTED_LANGUAGE_TO_BCP47 = {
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

export const ALLOWED_BCP47_CODES = new Set<string>(Object.values(SUPPORTED_LANGUAGE_TO_BCP47));

const LOWER_NAME_TO_BCP47 = new Map<string, string>(
  Object.entries(SUPPORTED_LANGUAGE_TO_BCP47).map(([name, code]) => [name.toLowerCase(), code])
);

const CODE_ALIASES = new Map<string, string>([
  ['or-in', 'od-IN'],
  ['oriya', 'od-IN'],
]);

export function normalizeSupportedLanguageCode(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (ALLOWED_BCP47_CODES.has(trimmed)) return trimmed;
  const lower = trimmed.toLowerCase();
  const byAlias = CODE_ALIASES.get(lower);
  if (byAlias) return byAlias;
  const byName = LOWER_NAME_TO_BCP47.get(lower);
  if (byName) return byName;
  const match = Array.from(ALLOWED_BCP47_CODES).find((code) => code.toLowerCase() === lower);
  return match ?? null;
}

export type TriageLevel = 'normal' | 'follow-up' | 'urgent';
export type TriageProbabilities = Record<string, number>;
export type TriageSource = 'prism' | 'keyword_backup' | 'hybrid' | 'none';

export interface PrismAnswer {
  triageLevel: TriageLevel;
  confidence: number | null;
  probabilities: TriageProbabilities | null;
}

function isTriageLevel(value: unknown): value is TriageLevel {
  return value === 'normal' || value === 'follow-up' || value === 'urgent';
}

export function parsePrismTriageResponse(payload: unknown): PrismAnswer | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const root = payload as Record<string, unknown>;
  const answers = root.answers;
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return null;

  const callTriage = (answers as Record<string, unknown>).call_triage;
  if (!callTriage || typeof callTriage !== 'object' || Array.isArray(callTriage)) return null;

  const triageObj = callTriage as Record<string, unknown>;
  // Official /v2/systemone choice response returns `choice` (+ `probabilities`); also accept `top_option`.
  const selected = isTriageLevel(triageObj.choice)
    ? triageObj.choice
    : isTriageLevel(triageObj.top_option)
      ? triageObj.top_option
      : null;
  if (!selected) return null;

  let probabilities: TriageProbabilities | null = null;
  if (
    triageObj.probabilities &&
    typeof triageObj.probabilities === 'object' &&
    !Array.isArray(triageObj.probabilities)
  ) {
    const clean: TriageProbabilities = {};
    for (const [key, val] of Object.entries(triageObj.probabilities as Record<string, unknown>)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        clean[key] = val;
      }
    }
    if (Object.keys(clean).length > 0) probabilities = clean;
  }

  const rawConfidence =
    typeof triageObj.confidence === 'number' && Number.isFinite(triageObj.confidence)
      ? triageObj.confidence
      : probabilities && typeof probabilities[selected] === 'number'
        ? probabilities[selected]
        : null;

  const confidence =
    rawConfidence !== null ? Math.max(0, Math.min(1, Number(rawConfidence.toFixed(4)))) : null;

  return {
    triageLevel: selected,
    confidence,
    probabilities,
  };
}

export function combineTriageWithKeywordBackup(params: {
  prism: PrismAnswer | null;
  urgentKeywordHit: string | null;
  modelUrgent: boolean;
  hasProblem: boolean;
  medicineTaken?: 'yes' | 'no' | 'unclear';
}): {
  triage_level: TriageLevel;
  triage_confidence: number | null;
  triage_probabilities: TriageProbabilities | null;
  triage_source: TriageSource;
  urgent: boolean;
} {
  const { prism, urgentKeywordHit, modelUrgent, hasProblem, medicineTaken } = params;
  const forcedUrgent = urgentKeywordHit !== null || modelUrgent;
  const needsAttention = hasProblem || medicineTaken === 'no' || medicineTaken === 'unclear';

  if (forcedUrgent) {
    const source: TriageSource = prism
      ? prism.triageLevel === 'urgent' && !urgentKeywordHit
        ? 'prism'
        : 'hybrid'
      : 'keyword_backup';
    return {
      triage_level: 'urgent',
      triage_confidence: prism?.confidence ?? null,
      triage_probabilities: prism?.probabilities ?? null,
      triage_source: source,
      urgent: true,
    };
  }

  if (prism) {
    if (prism.triageLevel === 'normal' && needsAttention) {
      return {
        triage_level: 'follow-up',
        triage_confidence: prism.confidence,
        triage_probabilities: prism.probabilities,
        triage_source: 'hybrid',
        urgent: false,
      };
    }
    return {
      triage_level: prism.triageLevel,
      triage_confidence: prism.confidence,
      triage_probabilities: prism.probabilities,
      triage_source: 'prism',
      urgent: prism.triageLevel === 'urgent',
    };
  }

  return {
    triage_level: needsAttention ? 'follow-up' : 'normal',
    triage_confidence: null,
    triage_probabilities: null,
    triage_source: hasProblem ? 'keyword_backup' : 'none',
    urgent: false,
  };
}
