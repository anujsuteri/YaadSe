export type MedicineTakenValue = 'yes' | 'no' | 'unclear';
export type CallReviewStatus = 'ready' | 'needs_review';

export interface CallSummaryOutput {
  medicine_taken: MedicineTakenValue;
  summary: string | null;
  mood: string | null;
  food: string | null;
  problem: string | null;
  urgent: boolean;
}

export interface CallRecordRow {
  id: string;
  elder_id: string;
  medicine_name: string | null;
  transcript: string;
  language: string;
  called_at: string;
  duration_seconds: number | null;
  attempts: number;
  medicine_taken: MedicineTakenValue;
  summary: string | null;
  mood: string | null;
  food: string | null;
  problem: string | null;
  urgent: boolean;
  urgent_keyword_hit: string | null;
  review_status: CallReviewStatus;
  raw_model_error: string | null;
  is_test_data: boolean;
}

/**
 * Backup keyword check for chest pain, breathing difficulty, fainting, or a fall.
 * Covers Hindi (Devanagari), Hinglish (Roman), and English phrases.
 * Deliberately does NOT apply blind negation stripping because phrases like
 * "सांस नहीं आ रही" / "cannot breathe" contain negation words and ARE urgent.
 */
export const URGENT_KEYWORD_RULES: ReadonlyArray<{
  category: 'chest_pain' | 'breathing_difficulty' | 'fainting' | 'fall';
  phrase: string;
}> = [
  // Chest pain
  { category: 'chest_pain', phrase: 'chest pain' },
  { category: 'chest_pain', phrase: 'chest tightness' },
  { category: 'chest_pain', phrase: 'pain in chest' },
  { category: 'chest_pain', phrase: 'heart pain' },
  { category: 'chest_pain', phrase: 'seene mein dard' },
  { category: 'chest_pain', phrase: 'seene me dard' },
  { category: 'chest_pain', phrase: 'sine me dard' },
  { category: 'chest_pain', phrase: 'chhati mein dard' },
  { category: 'chest_pain', phrase: 'chhati me dard' },
  { category: 'chest_pain', phrase: 'सीने में दर्द' },
  { category: 'chest_pain', phrase: 'सीने में जकड़न' },
  { category: 'chest_pain', phrase: 'छाती में दर्द' },
  { category: 'chest_pain', phrase: 'दिल में दर्द' },
  { category: 'chest_pain', phrase: 'सीना भारी' },

  // Breathing difficulty
  { category: 'breathing_difficulty', phrase: 'difficulty breathing' },
  { category: 'breathing_difficulty', phrase: 'shortness of breath' },
  { category: 'breathing_difficulty', phrase: 'trouble breathing' },
  { category: 'breathing_difficulty', phrase: 'cannot breathe' },
  { category: 'breathing_difficulty', phrase: "can't breathe" },
  { category: 'breathing_difficulty', phrase: 'breathless' },
  { category: 'breathing_difficulty', phrase: 'breathing difficulty' },
  { category: 'breathing_difficulty', phrase: 'saans lene mein dikkat' },
  { category: 'breathing_difficulty', phrase: 'saans lene me dikkat' },
  { category: 'breathing_difficulty', phrase: 'saans lene mein takleef' },
  { category: 'breathing_difficulty', phrase: 'saans lene me takleef' },
  { category: 'breathing_difficulty', phrase: 'saans phool' },
  { category: 'breathing_difficulty', phrase: 'saans nahi aa' },
  { category: 'breathing_difficulty', phrase: 'dam ghut' },
  { category: 'breathing_difficulty', phrase: 'सांस लेने में दिक्कत' },
  { category: 'breathing_difficulty', phrase: 'सांस लेने में तकलीफ' },
  { category: 'breathing_difficulty', phrase: 'साँस लेने में दिक्कत' },
  { category: 'breathing_difficulty', phrase: 'साँस लेने में तकलीफ' },
  { category: 'breathing_difficulty', phrase: 'सांस फूल' },
  { category: 'breathing_difficulty', phrase: 'साँस फूल' },
  { category: 'breathing_difficulty', phrase: 'सांस नहीं आ' },
  { category: 'breathing_difficulty', phrase: 'साँस नहीं आ' },
  { category: 'breathing_difficulty', phrase: 'दम घुट' },

  // Fainting
  { category: 'fainting', phrase: 'fainted' },
  { category: 'fainting', phrase: 'fainting' },
  { category: 'fainting', phrase: 'passed out' },
  { category: 'fainting', phrase: 'blacked out' },
  { category: 'fainting', phrase: 'unconscious' },
  { category: 'fainting', phrase: 'behosh' },
  { category: 'fainting', phrase: 'बेहोश' },
  { category: 'fainting', phrase: 'बेहोशी' },
  { category: 'fainting', phrase: 'चक्कर खाकर गिर' },
  { category: 'fainting', phrase: 'मूर्छित' },

  // Fall
  { category: 'fall', phrase: 'fell down' },
  { category: 'fall', phrase: 'i fell' },
  { category: 'fall', phrase: 'had a fall' },
  { category: 'fall', phrase: 'slipped and fell' },
  { category: 'fall', phrase: 'gir gayi' },
  { category: 'fall', phrase: 'gir gaya' },
  { category: 'fall', phrase: 'gir gaye' },
  { category: 'fall', phrase: 'gir padi' },
  { category: 'fall', phrase: 'gir pada' },
  { category: 'fall', phrase: 'gir pade' },
  { category: 'fall', phrase: 'fisal kar gir' },
  { category: 'fall', phrase: 'फिसल कर गिर' },
  { category: 'fall', phrase: 'फिसलकर गिर' },
  { category: 'fall', phrase: 'गिर गई' },
  { category: 'fall', phrase: 'गिर गया' },
  { category: 'fall', phrase: 'गिर गए' },
  { category: 'fall', phrase: 'गिर पड़ी' },
  { category: 'fall', phrase: 'गिर पड़ा' },
  { category: 'fall', phrase: 'गिर पड़े' },
];

export function detectUrgentKeyword(transcript: string): string | null {
  const normalized = transcript.toLowerCase().replace(/\s+/g, ' ');
  for (const rule of URGENT_KEYWORD_RULES) {
    if (normalized.includes(rule.phrase.toLowerCase())) {
      return rule.phrase;
    }
  }
  return null;
}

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

export function detectStopRequestKeyword(transcript: string): string | null {
  const normalized = transcript.toLowerCase().replace(/\s+/g, ' ');
  for (const phrase of STOP_REQUEST_PHRASES) {
    if (normalized.includes(phrase.toLowerCase())) {
      return phrase;
    }
  }
  return null;
}

export function extractJsonObjectString(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function normalizeNullableString(value: unknown, maxLen: number): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const clean = value.replace(/\s+/g, ' ').trim();
  if (!clean || clean.toLowerCase() === 'null') return null;
  return clean.slice(0, maxLen);
}

const VALID_MEDICINE_TAKEN = new Set<MedicineTakenValue>(['yes', 'no', 'unclear']);

export function validateCallSummary(
  input: unknown
): { valid: true; data: CallSummaryOutput } | { valid: false; reason: string } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, reason: 'Output must be a JSON object.' };
  }

  const obj = input as Record<string, unknown>;
  const med = obj.medicine_taken;
  if (typeof med !== 'string' || !VALID_MEDICINE_TAKEN.has(med as MedicineTakenValue)) {
    return { valid: false, reason: 'medicine_taken must be "yes", "no", or "unclear".' };
  }

  const summary = normalizeNullableString(obj.summary, 400);
  if (summary === undefined) {
    return { valid: false, reason: 'summary must be a string or null.' };
  }

  const mood = normalizeNullableString(obj.mood, 160);
  if (mood === undefined) {
    return { valid: false, reason: 'mood must be a string or null.' };
  }

  const food = normalizeNullableString(obj.food, 160);
  if (food === undefined) {
    return { valid: false, reason: 'food must be a string or null.' };
  }

  const problem = normalizeNullableString(obj.problem, 240);
  if (problem === undefined) {
    return { valid: false, reason: 'problem must be a string or null.' };
  }

  if (typeof obj.urgent !== 'boolean') {
    return { valid: false, reason: 'urgent must be a boolean.' };
  }

  return {
    valid: true,
    data: {
      medicine_taken: med as MedicineTakenValue,
      summary,
      mood,
      food,
      problem,
      urgent: obj.urgent,
    },
  };
}

export function applyUrgentBackup(
  output: CallSummaryOutput,
  transcript: string
): { output: CallSummaryOutput; matchedKeyword: string | null } {
  const matchedKeyword = detectUrgentKeyword(transcript);
  if (!matchedKeyword) {
    return { output, matchedKeyword: null };
  }
  return {
    output: {
      ...output,
      urgent: true,
      problem: output.problem ?? `Urgent phrase mentioned in transcript ("${matchedKeyword}").`,
    },
    matchedKeyword,
  };
}

export function buildNeedsReviewSummary(transcript: string): {
  output: CallSummaryOutput;
  matchedKeyword: string | null;
} {
  const matchedKeyword = detectUrgentKeyword(transcript);
  return {
    output: {
      medicine_taken: 'unclear',
      summary: null,
      mood: null,
      food: null,
      problem: matchedKeyword
        ? `Urgent phrase mentioned in transcript ("${matchedKeyword}").`
        : null,
      urgent: matchedKeyword !== null,
    },
    matchedKeyword,
  };
}

export interface HindiTestTranscriptCase {
  id: string;
  label: string;
  medicine_name: string;
  called_at: string;
  duration_seconds: number;
  transcript: string;
  expected: {
    medicine_taken: MedicineTakenValue;
    urgent: boolean;
    has_problem: boolean;
  };
}

/**
 * Sample Hindi transcripts strictly labelled as TEST DATA for verifying
 * Sarvam 105B summarization, urgent keyword backup, and schema validation.
 */
export const SAMPLE_HINDI_TEST_TRANSCRIPTS: HindiTestTranscriptCase[] = [
  {
    id: 'test_hi_taken_ok',
    label: 'Test data — Morning dose taken, feeling well',
    medicine_name: 'Amlodipine 5 mg',
    called_at: '2026-12-25T08:02:00+05:30',
    duration_seconds: 44,
    transcript:
      'YaadSe: नमस्ते अम्मा, सुबह के 8 बज गए हैं। क्या आपने नाश्ते के बाद अपनी Amlodipine गोली ले ली?\nAmma: हाँ बेटा, अभी पोहा खाया था और गुनगुने पानी से दवा ले ली। आज नींद भी अच्छी आई, बहुत अच्छा लग रहा है।',
    expected: {
      medicine_taken: 'yes',
      urgent: false,
      has_problem: false,
    },
  },
  {
    id: 'test_hi_skipped_dizzy',
    label: 'Test data — Dose skipped, mild dizziness before lunch',
    medicine_name: 'Metformin 500 mg',
    called_at: '2026-12-25T13:31:00+05:30',
    duration_seconds: 56,
    transcript:
      'YaadSe: नमस्ते अम्मा, क्या आपने दोपहर की Metformin दवा ले ली?\nAmma: नहीं अभी नहीं ली। खाना अभी नहीं खाया है और थोड़ा चक्कर जैसा लग रहा है, मन थोड़ा सुस्त है।',
    expected: {
      medicine_taken: 'no',
      urgent: false,
      has_problem: true,
    },
  },
  {
    id: 'test_hi_unclear',
    label: 'Test data — Unclear line, unknown details',
    medicine_name: 'Vitamin D3 1000 IU',
    called_at: '2026-12-25T17:04:00+05:30',
    duration_seconds: 21,
    transcript:
      'YaadSe: नमस्ते अम्मा, शाम की Vitamin D3 दवा ली क्या?\nAmma: हैलो... आवाज़ कट रही है... बाद में बात करती हूँ।',
    expected: {
      medicine_taken: 'unclear',
      urgent: false,
      has_problem: false,
    },
  },
  {
    id: 'test_hi_urgent_chest_breath',
    label: 'Test data — Urgent chest pain & breathing difficulty',
    medicine_name: 'Atorvastatin 10 mg',
    called_at: '2026-12-25T20:10:00+05:30',
    duration_seconds: 38,
    transcript:
      'YaadSe: नमस्ते अम्मा, रात की दवा का समय हो गया है।\nAmma: बेटा अभी दवा नहीं ली, मेरे सीने में दर्द हो रहा है और सांस लेने में दिक्कत हो रही है।',
    expected: {
      medicine_taken: 'no',
      urgent: true,
      has_problem: true,
    },
  },
  {
    id: 'test_hi_urgent_fall',
    label: 'Test data — Urgent fall in bathroom',
    medicine_name: 'Amlodipine 5 mg',
    called_at: '2026-12-24T19:40:00+05:30',
    duration_seconds: 35,
    transcript:
      'YaadSe: अम्मा आप कैसी हैं?\nAmma: मैं बाथरूम के पास फिसलकर गिर गई थी, घुटने में चोट आई है। दवा के बारे में याद नहीं है।',
    expected: {
      medicine_taken: 'unclear',
      urgent: true,
      has_problem: true,
    },
  },
];
