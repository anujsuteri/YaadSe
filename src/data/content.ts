export type DoseStatus = 'taken' | 'not_taken' | 'no_answer' | 'upcoming' | 'scheduled' | 'calling';

export interface NavItem {
  label: string;
  href: string;
}

export type CallTurnEmotion =
  | 'warm'
  | 'gentle'
  | 'caring'
  | 'reassuring'
  | 'happy'
  | 'joyful'
  | 'calm';

export interface CallTurn {
  id: string;
  speaker: 'yaadse' | 'parent';
  label: string;
  text: string;
  delayMs: number;
  flipsStatus?: boolean;
  speakerId: string;
  emotion: CallTurnEmotion;
  emotionLabel: string;
  prosody: {
    pace: number;
    pitch: number;
    loudness: number;
    temperature: number;
  };
}

export interface StepItem {
  number: string;
  title: string;
  description: string;
  detailLabel: string;
  id: 'set' | 'call' | 'summary';
}

export interface FeatureItem {
  id: 'medicine' | 'wellness' | 'problem' | 'missed';
  title: string;
  description: string;
  size: 'wide' | 'narrow';
  surface: 'cream' | 'sand';
}

export interface SampleDose {
  id: string;
  medicine: string;
  schedule: string;
  time: string;
  status: 'taken' | 'not_taken' | 'no_answer';
  duration: string;
  language: string;
  feeling: string;
  summary: string;
  attempts: number;
}

export interface DayChartPoint {
  day: string;
  fullDay: string;
  taken: number;
  notTaken: number;
  noAnswer: number;
}

export interface LanguageOption {
  id: string;
  name: string;
  nativeName: string;
  greeting: string;
  transliteration: string;
  meaning: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Features', href: '#features' },
  { label: 'Demo', href: '/demo' },
  { label: 'Dashboard', href: '#dashboard' },
  { label: 'Languages', href: '#languages' },
  { label: 'FAQ', href: '#faq' },
];

export const SAMPLE_CALL_META = {
  callerName: 'YaadSe',
  recipient: 'Amma',
  phoneLabel: 'Home landline',
  time: '8:00 AM',
  medicine: 'Amlodipine 5 mg',
  note: 'After breakfast',
  language: 'English',
};

export const SAMPLE_CALL_SCRIPT: CallTurn[] = [
  {
    id: 'turn-1',
    speaker: 'yaadse',
    label: 'YaadSe · Kavya',
    text: 'Good morning, Amma ji! Calling from YaadSe — have you had breakfast yet? Just a gentle reminder for your Amlodipine after eating.',
    delayMs: 1200,
    speakerId: 'kavya_hi_conversational',
    emotion: 'warm',
    emotionLabel: 'Warm',
    prosody: { pace: 0.96, pitch: 0.05, loudness: 1.05, temperature: 0.72 },
  },
  {
    id: 'turn-2',
    speaker: 'parent',
    label: 'Amma',
    text: 'Yes beta, had poha and tea, and took it with warm water.',
    delayMs: 2600,
    flipsStatus: true,
    speakerId: 'ishita_hi_devotional',
    emotion: 'reassuring',
    emotionLabel: 'Reassuring',
    prosody: { pace: 0.9, pitch: -0.08, loudness: 1.0, temperature: 0.68 },
  },
  {
    id: 'turn-3',
    speaker: 'yaadse',
    label: 'YaadSe · Kavya',
    text: 'Wonderful, Amma ji. How are you feeling today — did you sleep well?',
    delayMs: 4000,
    speakerId: 'kavya_hi_conversational',
    emotion: 'caring',
    emotionLabel: 'Caring',
    prosody: { pace: 0.94, pitch: 0.02, loudness: 1.0, temperature: 0.72 },
  },
  {
    id: 'turn-4',
    speaker: 'parent',
    label: 'Amma',
    text: 'Slept well, knees feel much better today.',
    delayMs: 5400,
    speakerId: 'ishita_hi_devotional',
    emotion: 'happy',
    emotionLabel: 'Happy',
    prosody: { pace: 0.93, pitch: -0.04, loudness: 1.03, temperature: 0.78 },
  },
  {
    id: 'turn-5',
    speaker: 'yaadse',
    label: 'YaadSe · Kavya',
    text: 'So glad to hear that! Rest well and have a peaceful morning.',
    delayMs: 6800,
    speakerId: 'kavya_hi_conversational',
    emotion: 'joyful',
    emotionLabel: 'Warm closing',
    prosody: { pace: 0.95, pitch: 0.06, loudness: 1.05, temperature: 0.78 },
  },
];

export const HOW_IT_WORKS_STEPS: StepItem[] = [
  {
    id: 'set',
    number: '01',
    title: 'Set the time',
    description:
      'Add each medicine name, meal note, call time, and preferred language in under a minute.',
    detailLabel: 'Schedule preview',
  },
  {
    id: 'call',
    number: '02',
    title: 'We call',
    description:
      'At medicine time, YaadSe places a calm phone call to their mobile or landline and asks how they feel.',
    detailLabel: 'Phone call preview',
  },
  {
    id: 'summary',
    number: '03',
    title: 'Know when to call',
    description:
      'After each check-in, see what was taken, how they sounded, and whether to pick up the phone yourself.',
    detailLabel: 'Family update',
  },
];

export const FEATURES: FeatureItem[] = [
  {
    id: 'medicine',
    title: 'Reminders by medicine name',
    description:
      'Every call names the exact tablet and meal instruction, so morning and evening routines stay clear without guesswork.',
    size: 'wide',
    surface: 'cream',
  },
  {
    id: 'wellness',
    title: 'Wellness check-ins',
    description:
      'After asking about the dose, YaadSe gently checks how they feel — rested, tired, dizzy, or uncomfortable.',
    size: 'narrow',
    surface: 'sand',
  },
  {
    id: 'problem',
    title: 'Problem alerts',
    description:
      'If they skip a dose or mention not feeling well, YaadSe highlights the exact reason and prompts you to call them.',
    size: 'narrow',
    surface: 'sand',
  },
  {
    id: 'missed',
    title: 'Missed-call alerts',
    description:
      'No answer on the first ring? YaadSe tries again on a gentle retry window and prompts you to call directly if they still cannot be reached.',
    size: 'wide',
    surface: 'cream',
  },
];

export const SAMPLE_DOSES: SampleDose[] = [
  {
    id: 'dose-1',
    medicine: 'Amlodipine 5 mg',
    schedule: 'Morning · After breakfast',
    time: '8:00 AM',
    status: 'taken',
    duration: '0:42',
    language: 'English',
    feeling: 'Rested and comfortable',
    summary: 'Confirmed taking Amlodipine with water. Mentioned sleeping well and no discomfort.',
    attempts: 1,
  },
  {
    id: 'dose-2',
    medicine: 'Metformin 500 mg',
    schedule: 'Afternoon · With lunch',
    time: '1:30 PM',
    status: 'not_taken',
    duration: '0:58',
    language: 'Hindi',
    feeling: 'Slightly light-headed',
    summary:
      'Had not eaten lunch yet and felt a little light-headed. Suggested waiting to eat; family alerted to check in.',
    attempts: 1,
  },
  {
    id: 'dose-3',
    medicine: 'Vitamin D3 1000 IU',
    schedule: 'Evening · With tea',
    time: '5:00 PM',
    status: 'no_answer',
    duration: '0:00',
    language: 'Hindi',
    feeling: 'No response recorded',
    summary: 'No answer after 2 attempts spaced 15 minutes apart. Missed-call alert sent to family.',
    attempts: 2,
  },
  {
    id: 'dose-4',
    medicine: 'Atorvastatin 10 mg',
    schedule: 'Night · After dinner',
    time: '9:00 PM',
    status: 'taken',
    duration: '0:36',
    language: 'English',
    feeling: 'Doing fine',
    summary: 'Confirmed taking evening dose after dinner. Ready to rest for the night.',
    attempts: 1,
  },
];

export const SAMPLE_WEEKLY_CHART: DayChartPoint[] = [
  { day: 'Mon', fullDay: 'Monday', taken: 3, notTaken: 0, noAnswer: 1 },
  { day: 'Tue', fullDay: 'Tuesday', taken: 4, notTaken: 0, noAnswer: 0 },
  { day: 'Wed', fullDay: 'Wednesday', taken: 3, notTaken: 1, noAnswer: 0 },
  { day: 'Thu', fullDay: 'Thursday', taken: 4, notTaken: 0, noAnswer: 0 },
  { day: 'Fri', fullDay: 'Friday', taken: 2, notTaken: 1, noAnswer: 1 },
  { day: 'Sat', fullDay: 'Saturday', taken: 4, notTaken: 0, noAnswer: 0 },
  { day: 'Sun', fullDay: 'Sunday', taken: 2, notTaken: 1, noAnswer: 1 },
];

export const LANGUAGES: LanguageOption[] = [
  {
    id: 'en',
    name: 'English',
    nativeName: 'English',
    greeting: 'Good morning. Did you take your morning medicine after breakfast?',
    transliteration: 'Warm, clear pace tailored for older listeners.',
    meaning: 'Asks for confirmation and checks how they feel today.',
  },
  {
    id: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    greeting: 'नमस्ते जी, क्या आपने नाश्ते के बाद अपनी सुबह की दवा ले ली?',
    transliteration: 'Namaste ji, kya aapne naashte ke baad apni subah ki dawa le li?',
    meaning: 'Hello, have you taken your morning medicine after breakfast?',
  },
  {
    id: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    greeting: 'নমস্কার, আপনি কি সকালের খাবারের পর ওষুধটা খেয়েছেন?',
    transliteration: 'Nomoshkar, apni ki shokaler khabarer por oshudhta kheyechen?',
    meaning: 'Hello, have you taken your medicine after breakfast?',
  },
  {
    id: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    greeting: 'வணக்கம், காலை உணவுக்குப் பிறகு மருந்து எடுத்துக்கொண்டீர்களா?',
    transliteration: 'Vanakkam, kaalai unavukkup piragu marundhu eduthukkondeergala?',
    meaning: 'Hello, did you take your medicine after morning food?',
  },
  {
    id: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    greeting: 'నమస్కారం, ఉదయం అల్పాహారం తర్వాత మందులు వేసుకున్నారా?',
    transliteration: 'Namaskaram, udayam alpaharam tarvata mandulu vesukunnara?',
    meaning: 'Hello, did you take your medicines after breakfast?',
  },
  {
    id: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    greeting: 'नमस्कार, तुम्ही नाश्त्यानंतर सकाळची गोळी घेतली का?',
    transliteration: 'Namaskar, tumhi nashtyanantar sakalchi goli ghetli ka?',
    meaning: 'Hello, did you take your morning tablet after breakfast?',
  },
  {
    id: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    greeting: 'નમસ્તે, તમે નાસ્તા પછી સવારની દવા લીધી?',
    transliteration: 'Namaste, tame nasta pachi savarni dava lidhi?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
  },
  {
    id: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    greeting: 'ನಮಸ್ಕಾರ, ಬೆಳಗಿನ ತಿಂಡಿಯ ನಂತರ ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿರಾ?',
    transliteration: 'Namaskara, belagina thindiya nantara maatre tegedukondira?',
    meaning: 'Hello, did you take your tablet after breakfast?',
  },
  {
    id: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    greeting: 'നമസ്കാരം, പ്രഭാതഭക്ഷണത്തിന് ശേഷം രാവിലത്തെ മരുന്ന് കഴിച്ചോ?',
    transliteration: 'Namaskaram, prabhatabhakshanathinu shesham ravilathe marunnu kazhicho?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
  },
  {
    id: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    greeting: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ, ਕੀ ਤੁਸੀਂ ਨਾਸ਼ਤੇ ਤੋਂ ਬਾਅਦ ਸਵੇਰ ਦੀ ਦਵਾਈ ਲੈ ਲਈ?',
    transliteration: 'Sat Sri Akal, ki tusi naashte ton baad saver di dawai lai lai?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
  },
  {
    id: 'od',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    greeting: 'ନମସ୍କାର, ଜଳଖିଆ ପରେ ସକାଳର ଔଷଧ ଖାଇଲେ କି?',
    transliteration: 'Namaskar, jalakhia pare sakalara aushadha khaile ki?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
  },
  {
    id: 'as',
    name: 'Assamese',
    nativeName: 'অসমীয়া',
    greeting: 'নমস্কাৰ, ৰাতিপুৱাৰ জলপানৰ পিছত দৰৱ খালে নেকি?',
    transliteration: 'Nomoskar, ratipuwar jolpanor pisot dorob khale neki?',
    meaning: 'Hello, did you take your medicine after breakfast?',
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-smartphone',
    question: 'Do they need a smartphone?',
    answer: 'No, any phone that takes calls works.',
  },
  {
    id: 'faq-no-answer',
    question: 'What happens if they do not pick up the call?',
    answer:
      'YaadSe retries automatically after a short pause. If there is still no answer, the dose is marked "No answer" and your family receives a missed-call alert prompting you to call them directly.',
  },
  {
    id: 'faq-unwell',
    question: 'What if they say they feel unwell or skipped a dose?',
    answer:
      'YaadSe notes their reply in plain language, marks the dose accordingly, and surfaces a "Call" card with that exact reason so you know when and why to phone them yourself.',
  },
  {
    id: 'faq-replace-family',
    question: 'Does YaadSe replace calls from family?',
    answer:
      'No. YaadSe never replaces a child calling their parents. It handles the routine reminder and quick check-in, then tells you when your parents need to hear from you — or shares a small detail from the check-in to start a friendly call.',
  },
  {
    id: 'faq-medicine-change',
    question: 'Can I change medicine times or pause calls while traveling?',
    answer:
      'Yes. You manage the schedule from your side — add new medicines, adjust meal notes, change call languages, or pause calls whenever they are staying with you.',
  },
  {
    id: 'faq-language',
    question: 'Can each reminder use the language they are most comfortable with?',
    answer:
      'Yes. Pick their preferred language once when setting up a reminder, and every call greets them calmly and clearly in that language.',
  },
  {
    id: 'faq-medical',
    question: 'Is YaadSe a medical device or emergency service?',
    answer:
      'No. YaadSe is a gentle reminder and family check-in service. It is not a substitute for medical advice, clinical care, or emergency services.',
  },
];

export const DISCLAIMER_TEXT =
  'YaadSe is not a substitute for medical advice or emergency services.';
