// Flash-fast conversational phone-call AI engine for YaadSe's interactive Live Demo.
// Greeting turns are built deterministically in <1ms + TTS (~0.8s, prefetched while ringing).
// Reply turns use compact plain-tagged output (no slow JSON schema grammar) for <1.8s total turns.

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

const SPEAKER_META: Record<string, { label: string; hindiLabel: string; gender: 'female' | 'male' }> = {
  kavya_hi_conversational: { label: 'Kavya', hindiLabel: 'काव्या', gender: 'female' },
  ishita_hi_devotional: { label: 'Ishita', hindiLabel: 'इशिता', gender: 'female' },
  simran_en_customer: { label: 'Simran', hindiLabel: 'सिमरन', gender: 'female' },
  aayan_hi_conversational: { label: 'Aayan', hindiLabel: 'अयान', gender: 'male' },
  amit_hi_conversational: { label: 'Amit', hindiLabel: 'अमित', gender: 'male' },
  kabir_hi_conversational: { label: 'Kabir', hindiLabel: 'कबीर', gender: 'male' },
  rahul_hi_conversational: { label: 'Rahul', hindiLabel: 'राहुल', gender: 'male' },
  sumit_hi_conversational: { label: 'Sumit', hindiLabel: 'सुमित', gender: 'male' },
  shubh_enhi_ads: { label: 'Shubh', hindiLabel: 'शुभ', gender: 'male' },
};

function getSpeakerInfo(speakerId?: string): {
  id: string;
  label: string;
  hindiLabel: string;
  gender: 'female' | 'male';
} {
  const id = speakerId?.trim() || DEFAULT_V4_SPEAKER;
  const known = SPEAKER_META[id];
  if (known) return { id, ...known };
  const rawName = id.split('_')[0] || 'Kavya';
  const label = rawName.charAt(0).toUpperCase() + rawName.slice(1);
  const isFemale = /^(kavya|ishita|simran|priya|neha|pooja|ananya|roopa|shreya|ritu)/i.test(id);
  return { id, label, hindiLabel: label, gender: isFemale ? 'female' : 'male' };
}

function getHindiElderForm(elderName: string): string {
  const clean = elderName.trim();
  const map: Record<string, string> = {
    amma: 'अम्मा',
    maa: 'माँ',
    ma: 'माँ',
    mom: 'मम्मी',
    mummy: 'मम्मी',
    papa: 'पापा',
    dad: 'पापा',
    baba: 'बाबा',
    dadi: 'दादी',
    dada: 'दादा',
    nani: 'नानी',
    nana: 'नाना',
    baa: 'बा',
    ba: 'बा',
    aai: 'आई',
    appaji: 'अप्पाजी',
  };
  return map[clean.toLowerCase()] ?? clean;
}

type MealNoteKey =
  | 'after_breakfast'
  | 'before_breakfast'
  | 'empty_stomach'
  | 'after_lunch'
  | 'before_lunch'
  | 'after_dinner'
  | 'before_dinner'
  | 'after_food'
  | 'before_food'
  | 'with_food'
  | 'with_warm_water'
  | 'with_water'
  | 'with_milk'
  | 'at_bedtime';

const MEAL_PHRASES: Record<string, Record<MealNoteKey, string>> = {
  Hindi: {
    after_breakfast: 'नाश्ते के बाद',
    before_breakfast: 'नाश्ते से पहले',
    empty_stomach: 'सुबह खाली पेट',
    after_lunch: 'दोपहर के खाने के बाद',
    before_lunch: 'दोपहर के खाने से पहले',
    after_dinner: 'रात के खाने के बाद',
    before_dinner: 'रात के खाने से पहले',
    after_food: 'खाने के बाद',
    before_food: 'खाने से पहले',
    with_food: 'खाने के साथ',
    with_warm_water: 'गुनगुने पानी के साथ',
    with_water: 'पानी के साथ',
    with_milk: 'दूध के साथ',
    at_bedtime: 'रात को सोने से पहले',
  },
  Marathi: {
    after_breakfast: 'नाश्त्यानंतर',
    before_breakfast: 'नाश्त्यापूर्वी',
    empty_stomach: 'सकाळी रिकाम्या पोटी',
    after_lunch: 'दुपारच्या जेवणानंतर',
    before_lunch: 'दुपारच्या जेवणापूर्वी',
    after_dinner: 'रात्रीच्या जेवणानंतर',
    before_dinner: 'रात्रीच्या जेवणापूर्वी',
    after_food: 'जेवणानंतर',
    before_food: 'जेवणापूर्वी',
    with_food: 'जेवणासोबत',
    with_warm_water: 'कोमट पाण्यासोबत',
    with_water: 'पाण्यासोबत',
    with_milk: 'दुधासोबत',
    at_bedtime: 'रात्री झोपण्यापूर्वी',
  },
  Bengali: {
    after_breakfast: 'সকালের নাস্তার পর',
    before_breakfast: 'নাস্তার আগে',
    empty_stomach: 'সকালে খালি পেটে',
    after_lunch: 'দুপুরের খাওয়ার পর',
    before_lunch: 'দুপুরের খাওয়ার আগে',
    after_dinner: 'রাতের খাওয়ার পর',
    before_dinner: 'রাতের খাওয়ার আগে',
    after_food: 'খাওয়ার পর',
    before_food: 'খাওয়ার আগে',
    with_food: 'খাবারের সাথে',
    with_warm_water: 'হালকা গরম জল দিয়ে',
    with_water: 'জল দিয়ে',
    with_milk: 'দুধের সাথে',
    at_bedtime: 'রাতে ঘুমানোর আগে',
  },
  Tamil: {
    after_breakfast: 'காலை உணவுக்குப் பிறகு',
    before_breakfast: 'காலை உணவுக்கு முன்',
    empty_stomach: 'காலையில் வெறும் வயிற்றில்',
    after_lunch: 'மதிய உணவுக்குப் பிறகு',
    before_lunch: 'மதிய உணவுக்கு முன்',
    after_dinner: 'இரவு உணவுக்குப் பிறகு',
    before_dinner: 'இரவு உணவுக்கு முன்',
    after_food: 'சாப்பிட்ட பிறகு',
    before_food: 'சாப்பிடுவதற்கு முன்',
    with_food: 'உணவுடன்',
    with_warm_water: 'வெதுவெதுப்பான நீருடன்',
    with_water: 'தண்ணீருடன்',
    with_milk: 'பாலுடன்',
    at_bedtime: 'இரவு தூங்குவதற்கு முன்',
  },
  Telugu: {
    after_breakfast: 'టిఫిన్ చేసిన తర్వాత',
    before_breakfast: 'టిఫిన్ ముందు',
    empty_stomach: 'ఉదయం ఖాళీ కడుపుతో',
    after_lunch: 'మధ్యాహ్నం భోజనం తర్వాత',
    before_lunch: 'భోజనానికి ముందు',
    after_dinner: 'రాత్రి భోజనం తర్వాత',
    before_dinner: 'రాత్రి భోజనానికి ముందు',
    after_food: 'భోజనం తర్వాత',
    before_food: 'భోజనానికి ముందు',
    with_food: 'భోజనంతో పాటు',
    with_warm_water: 'గోరువెచ్చని నీళ్లతో',
    with_water: 'నీళ్లతో',
    with_milk: 'పాలతో',
    at_bedtime: 'రాత్రి పడుకునే ముందు',
  },
  Gujarati: {
    after_breakfast: 'નાસ્તા પછી',
    before_breakfast: 'નાસ્તા પહેલાં',
    empty_stomach: 'સવારે ખાલી પેટે',
    after_lunch: 'બપોરના જમ્યા પછી',
    before_lunch: 'જમતા પહેલાં',
    after_dinner: 'રાત્રે જમ્યા પછી',
    before_dinner: 'રાત્રે જમતા પહેલાં',
    after_food: 'જમ્યા પછી',
    before_food: 'જમતા પહેલાં',
    with_food: 'જમવા સાથે',
    with_warm_water: 'હૂંફાળા પાણી સાથે',
    with_water: 'પાણી સાથે',
    with_milk: 'દૂધ સાથે',
    at_bedtime: 'રાત્રે સૂતા પહેલાં',
  },
  Kannada: {
    after_breakfast: 'ಬೆಳಗಿನ ತಿಂಡಿಯ ನಂತರ',
    before_breakfast: 'ತಿಂಡಿಗೆ ಮುನ್ನ',
    empty_stomach: 'ಬೆಳಗ್ಗೆ ಖಾಲಿ ಹೊಟ್ಟೆಯಲ್ಲಿ',
    after_lunch: 'ಮಧ್ಯಾಹ್ನದ ಊಟದ ನಂತರ',
    before_lunch: 'ಊಟಕ್ಕೆ ಮುನ್ನ',
    after_dinner: 'ರಾತ್ರಿಯ ಊಟದ ನಂತರ',
    before_dinner: 'ರಾತ್ರಿಯ ಊಟಕ್ಕೆ ಮುನ್ನ',
    after_food: 'ಊಟದ ನಂತರ',
    before_food: 'ಊಟಕ್ಕೆ ಮುನ್ನ',
    with_food: 'ಊಟದ ಜೊತೆ',
    with_warm_water: 'ಉಗುರುಬೆಚ್ಚಗಿನ ನೀರಿನೊಂದಿಗೆ',
    with_water: 'ನೀರಿನೊಂದಿಗೆ',
    with_milk: 'ಹಾಲಿನೊಂದಿಗೆ',
    at_bedtime: 'ರಾತ್ರಿ ಮಲಗುವ ಮುನ್ನ',
  },
  Malayalam: {
    after_breakfast: 'പ്രഭാതഭക്ഷണത്തിന് ശേഷം',
    before_breakfast: 'പ്രഭാതഭക്ഷണത്തിന് മുമ്പ്',
    empty_stomach: 'രാവിലെ വെറും വയറ്റിൽ',
    after_lunch: 'ഉച്ചഭക്ഷണത്തിന് ശേഷം',
    before_lunch: 'ഉച്ചഭക്ഷണത്തിന് മുമ്പ്',
    after_dinner: 'രാത്രി ഭക്ഷണത്തിന് ശേഷം',
    before_dinner: 'രാത്രി ഭക്ഷണത്തിന് മുമ്പ്',
    after_food: 'ഭക്ഷണത്തിന് ശേഷം',
    before_food: 'ഭക്ഷണത്തിന് മുമ്പ്',
    with_food: 'ഭക്ഷണത്തോടൊപ്പം',
    with_warm_water: 'ചെറുചൂടുള്ള വെള്ളത്തോടൊപ്പം',
    with_water: 'വെള്ളത്തോടൊപ്പം',
    with_milk: 'പാലിനൊപ്പം',
    at_bedtime: 'രാത്രി ഉറങ്ങുന്നതിന് മുമ്പ്',
  },
  Punjabi: {
    after_breakfast: 'ਨਾਸ਼ਤੇ ਤੋਂ ਬਾਅਦ',
    before_breakfast: 'ਨਾਸ਼ਤੇ ਤੋਂ ਪਹਿਲਾਂ',
    empty_stomach: 'ਸਵੇਰੇ ਖਾਲੀ ਪੇਟ',
    after_lunch: 'ਦੁਪਹਿਰ ਦੇ ਖਾਣੇ ਤੋਂ ਬਾਅਦ',
    before_lunch: 'ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ',
    after_dinner: 'ਰਾਤ ਦੇ ਖਾਣੇ ਤੋਂ ਬਾਅਦ',
    before_dinner: 'ਰਾਤ ਦੇ ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ',
    after_food: 'ਖਾਣੇ ਤੋਂ ਬਾਅਦ',
    before_food: 'ਖਾਣੇ ਤੋਂ ਪਹਿਲਾਂ',
    with_food: 'ਖਾਣੇ ਦੇ ਨਾਲ',
    with_warm_water: 'ਕੋਸੇ ਪਾਣੀ ਨਾਲ',
    with_water: 'ਪਾਣੀ ਨਾਲ',
    with_milk: 'ਦੁੱਧ ਨਾਲ',
    at_bedtime: 'ਰਾਤ ਨੂੰ ਸੌਣ ਤੋਂ ਪਹਿਲਾਂ',
  },
  Odia: {
    after_breakfast: 'ସକାଳ ଜଳଖିଆ ପରେ',
    before_breakfast: 'ଜଳଖିଆ ଆଗରୁ',
    empty_stomach: 'ସକାଳେ ଖାଲି ପେଟରେ',
    after_lunch: 'ମଧ୍ୟାହ୍ନ ଭୋଜନ ପରେ',
    before_lunch: 'ମଧ୍ୟାହ୍ନ ଭୋଜନ ଆଗରୁ',
    after_dinner: 'ରାତ୍ରି ଭୋଜନ ପରେ',
    before_dinner: 'ରାତ୍ରି ଭୋଜନ ଆଗରୁ',
    after_food: 'ଖାଇବା ପରେ',
    before_food: 'ଖାଇବା ଆଗରୁ',
    with_food: 'ଖାଦ୍ୟ ସହିତ',
    with_warm_water: 'ଉଷୁମ ପାଣି ସହିତ',
    with_water: 'ପାଣି ସହିତ',
    with_milk: 'କ୍ଷୀର ସହିତ',
    at_bedtime: 'ରାତିରେ ଶୋଇବା ଆଗରୁ',
  },
  Assamese: {
    after_breakfast: 'ৰাতিপুৱাৰ জলপানৰ পিছত',
    before_breakfast: 'জলপানৰ আগত',
    empty_stomach: 'ৰাতিপুৱা খালী পেটত',
    after_lunch: 'দুপৰীয়াৰ ভাত খোৱাৰ পিছত',
    before_lunch: 'ভাত খোৱাৰ আগত',
    after_dinner: 'ৰাতিৰ আহাৰ খোৱাৰ পিছত',
    before_dinner: 'ৰাতিৰ আহাৰৰ আগত',
    after_food: 'খোৱাৰ পিছত',
    before_food: 'খোৱাৰ আগত',
    with_food: 'আহাৰৰ লগত',
    with_warm_water: 'কুহুমীয়া পানীৰ লগত',
    with_water: 'পানীৰ লগত',
    with_milk: 'গাখীৰৰ লগত',
    at_bedtime: 'ৰাতি শোৱাৰ আগত',
  },
  English: {
    after_breakfast: 'after breakfast',
    before_breakfast: 'before breakfast',
    empty_stomach: 'on an empty stomach',
    after_lunch: 'after lunch',
    before_lunch: 'before lunch',
    after_dinner: 'after dinner',
    before_dinner: 'before dinner',
    after_food: 'after food',
    before_food: 'before food',
    with_food: 'with food',
    with_warm_water: 'with warm water',
    with_water: 'with water',
    with_milk: 'with milk',
    at_bedtime: 'before bedtime',
  },
};

function detectMealNoteKey(rawNote: string): MealNoteKey | null {
  const n = rawNote.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!n) return null;
  if (/empty stomach|khali pet|खाली पेट|रिकाम्या पोटी/.test(n)) return 'empty_stomach';
  if (/after breakfast|post breakfast|nashte ke baad|नाश्ते के बाद/.test(n)) return 'after_breakfast';
  if (/before breakfast|pre breakfast|nashte se pehle|नाश्ते से पहले/.test(n)) return 'before_breakfast';
  if (/after lunch|post lunch|dopahar.*baad/.test(n)) return 'after_lunch';
  if (/before lunch|pre lunch/.test(n)) return 'before_lunch';
  if (/after dinner|post dinner|rat.*khane.*baad/.test(n)) return 'after_dinner';
  if (/before dinner|pre dinner/.test(n)) return 'before_dinner';
  if (/bedtime|before sleep|before bed|sone se pehle|सोने से पहले/.test(n)) return 'at_bedtime';
  if (/warm water|lukewarm|gungune|गुनगुने पानी/.test(n)) return 'with_warm_water';
  if (/with milk|doodh ke saath|दूध के साथ/.test(n)) return 'with_milk';
  if (/with water|pani ke saath|पानी के साथ/.test(n)) return 'with_water';
  if (/with food|with meal|khane ke saath|खाने के साथ/.test(n)) return 'with_food';
  if (/after food|after meal|after eating|khane ke baad|खाने के बाद/.test(n)) return 'after_food';
  if (/before food|before meal|before eating|khane se pehle|खाने से पहले/.test(n)) return 'before_food';
  return null;
}

function naturalizeMealNote(rawNote: string, language: string): string {
  const clean = rawNote.trim();
  if (!clean) return '';
  const key = detectMealNoteKey(clean);
  if (!key) return clean;
  const table = MEAL_PHRASES[language] ?? MEAL_PHRASES.English;
  return table[key] ?? clean;
}

/**
 * Prepares spoken text for regional TTS so mixed English units/names don't trigger robotic switches.
 */
function prepareTextForTts(text: string, language: string): string {
  if (language !== 'Hindi' && language !== 'Marathi') {
    return text;
  }
  return text
    .replace(/\b(\d+)\s*mg\b/gi, '$1 एमजी')
    .replace(/\b(\d+)\s*mcg\b/gi, '$1 माइक्रोग्राम')
    .replace(/\b(\d+)\s*ml\b/gi, '$1 एमएल')
    .replace(/\bAmma\b/gi, 'अम्मा')
    .replace(/\bKavya\b/gi, 'काव्या')
    .replace(/\bIshita\b/gi, 'इशिता')
    .replace(/\bSimran\b/gi, 'सिमरन')
    .replace(/\bAayan\b/gi, 'अयान')
    .replace(/\bAmit\b/gi, 'अमित')
    .replace(/\bKabir\b/gi, 'कबीर')
    .replace(/\bRahul\b/gi, 'राहुल')
    .replace(/\bSumit\b/gi, 'सुमित')
    .replace(/\bShubh\b/gi, 'शुभ');
}

function buildInstantGreeting(params: {
  elder: string;
  hindiElder: string;
  med: string;
  note: string;
  language: string;
  speakerLabel: string;
  hindiSpeaker: string;
  gender: 'female' | 'male';
}): { replyText: string; englishGloss: string } {
  const isFemale = params.gender === 'female';
  const mealPhrase = naturalizeMealNote(params.note, params.language);
  const englishMeal = naturalizeMealNote(params.note, 'English');
  const isAfterMeal = /breakfast|lunch|dinner|food|नाश्ते|खाने|जेवण|खाओ|भोजन|உணவு/i.test(
    params.note
  );

  let replyText = '';
  switch (params.language) {
    case 'Hindi':
      if (mealPhrase && isAfterMeal) {
        replyText = `नमस्ते ${params.hindiElder} जी! मैं ${params.hindiSpeaker} बोल ${isFemale ? 'रही हूँ' : 'रहा हूँ'} यादसे से। सुबह का नाश्ता हो गया आपका — ${mealPhrase} ${params.med} लेनी थी ना?`;
      } else if (mealPhrase) {
        replyText = `नमस्ते ${params.hindiElder} जी, मैं ${params.hindiSpeaker} बोल ${isFemale ? 'रही हूँ' : 'रहा हूँ'} यादसे से। ${mealPhrase} आपकी ${params.med} लेने का समय हो गया है — ले ली आपने?`;
      } else {
        replyText = `नमस्ते ${params.hindiElder} जी, मैं ${params.hindiSpeaker} बोल ${isFemale ? 'रही हूँ' : 'रहा हूँ'} यादसे से। आपकी ${params.med} की दवाई का समय हो गया है — ले ली आपने?`;
      }
      break;
    case 'Marathi':
      replyText = `नमस्कार ${params.elder}, मी ${params.speakerLabel} यादसे मधून ${isFemale ? 'बोलतेय' : 'बोलतोय'}. तुमच्या ${params.med} या औषधाची वेळ झाली आहे${mealPhrase ? ` — हे ${mealPhrase} घ्यायचे आहे` : ''}. तुम्ही औषध घेतले का?`;
      break;
    case 'Bengali':
      replyText = `নমস্কার ${params.elder}, আমি ${params.speakerLabel} ইয়াদসে থেকে বলছি। আপনার ${params.med} ওষুধের সময় হয়েছে${mealPhrase ? ` — এটি ${mealPhrase} খেতে হবে` : ''}। আপনি কি ওষুধ খেয়েছেন?`;
      break;
    case 'Tamil':
      replyText = `வணக்கம் ${params.elder}, நான் ${params.speakerLabel} யாட்சே இலிருந்து பேசுகிறேன். உங்கள் ${params.med} மருந்து நேரம் ஆகிவிட்டது${mealPhrase ? ` — இதை ${mealPhrase} எடுத்துக்கொள்ள வேண்டும்` : ''}. எடுத்துக்கொண்டீர்களா?`;
      break;
    case 'Telugu':
      replyText = `నమస్కారం ${params.elder}, నేను ${params.speakerLabel} యాద్‌సే నుండి మాట్లాడుతున్నాను. మీ ${params.med} మందు సమయం అయింది${mealPhrase ? ` — ఇది ${mealPhrase} వేసుకోవాలి` : ''}. వేసుకున్నారా?`;
      break;
    case 'Gujarati':
      replyText = `નમસ્તે ${params.elder}, હું ${params.speakerLabel} યાદસે માંથી બોલું છું. તમારી ${params.med} દવાનો સમય થઈ ગયો છે${mealPhrase ? ` — આ ${mealPhrase} લેવાની છે` : ''}. શું તમે દવા લીધી?`;
      break;
    case 'Kannada':
      replyText = `ನಮಸ್ಕಾರ ${params.elder}, ನಾನು ${params.speakerLabel} ಯಾದ್‌ಸೇ ಇಂದ ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ. ನಿಮ್ಮ ${params.med} ಔಷಧಿ ಸಮಯವಾಗಿದೆ${mealPhrase ? ` — ಇದನ್ನು ${mealPhrase} ತೆಗೆದುಕೊಳ್ಳಬೇಕು` : ''}. ತೆಗೆದುಕೊಂಡಿದ್ದೀರಾ?`;
      break;
    case 'Malayalam':
      replyText = `നമസ്കാരം ${params.elder}, ഞാൻ ${params.speakerLabel} യാദ്‌സേയിൽ നിന്നാണ് വിളിക്കുന്നത്. നിങ്ങളുടെ ${params.med} മരുന്ന് കഴിക്കാനുള്ള സമയമായി${mealPhrase ? ` — ഇത് ${mealPhrase} കഴിക്കേണ്ടതാണ്` : ''}. കഴിച്ചോ?`;
      break;
    case 'Punjabi':
      replyText = `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${params.elder}, ਮੈਂ ${params.speakerLabel} ਯਾਦਸੇ ਤੋਂ ${isFemale ? 'ਬੋਲ ਰਹੀ ਹਾਂ' : 'ਬੋਲ ਰਿਹਾ ਹਾਂ'}। ਤੁਹਾਡੀ ${params.med} ਦਵਾਈ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ${mealPhrase ? ` — ਇਹ ${mealPhrase} ਲੈਣੀ ਹੈ` : ''}। ਕੀ ਤੁਸੀਂ ਲੈ ਲਈ?`;
      break;
    case 'Odia':
      replyText = `ନମସ୍କାର ${params.elder}, ମୁଁ ${params.speakerLabel} ଯାଦସେ ରୁ କହୁଛି। ଆପଣଙ୍କ ${params.med} ଔଷଧ ସମୟ ହେଲା${mealPhrase ? ` — ଏହା ${mealPhrase} ଖାଇବାକୁ ହେବ` : ''}। ଖାଇଲେ କି?`;
      break;
    case 'Assamese':
      replyText = `নমস্কাৰ ${params.elder}, মই ${params.speakerLabel} ইয়াদছেৰ পৰা কৈছোঁ। আপোনাৰ ${params.med} দৰৱৰ সময় হৈছে${mealPhrase ? ` — এইটো ${mealPhrase} খাব লাগে` : ''}। খালে নেকি?`;
      break;
    default:
      replyText = `Good morning ${params.elder}! This is ${params.speakerLabel} from YaadSe. Have you eaten yet? Just checking on your ${params.med}${englishMeal ? ` ${englishMeal}` : ''}.`;
  }

  const englishGloss =
    params.language === 'English'
      ? ''
      : isAfterMeal && englishMeal
        ? `Namaste ${params.elder}, this is ${params.speakerLabel} from YaadSe. Have you had food yet — time for ${params.med} ${englishMeal}?`
        : `Namaste ${params.elder}, this is ${params.speakerLabel} from YaadSe calling about your ${params.med}${englishMeal ? ` (${englishMeal})` : ''}.`;

  return { replyText, englishGloss };
}

function getContextualSuggestions(params: {
  language: string;
  doseOutcome: DemoDoseOutcome;
  shouldEndCall: boolean;
  turnCount: number;
}): DemoTurnSuggestion[] {
  if (params.shouldEndCall) return [];
  const isHindi = params.language === 'Hindi';
  if (params.doseOutcome === 'taken' || params.turnCount >= 2) {
    return [
      {
        label: isHindi ? 'सब ठीक है' : 'Feeling fine',
        spokenText: isHindi ? 'सब ठीक है बेटा, नींद भी अच्छी आई थी।' : 'Everything is good, slept well last night.',
      },
      {
        label: isHindi ? 'घुटनों में दर्द है' : 'Mild knee ache',
        spokenText: isHindi ? 'आज थोड़ा घुटनों में दर्द और थकान लग रही है।' : 'My knees feel a little stiff and tired today.',
      },
      {
        label: isHindi ? 'चक्कर आ रहा है' : 'Feeling dizzy',
        spokenText: isHindi ? 'सुबह से थोड़ा चक्कर आ रहा है।' : 'I have been feeling a bit dizzy since morning.',
      },
    ];
  }
  return [
    {
      label: isHindi ? 'हाँ, ले ली' : 'Yes, took it',
      spokenText: isHindi ? 'हाँ बेटा, नाश्ता कर लिया और दवाई भी ले ली।' : 'Yes, I had breakfast and took my medicine.',
    },
    {
      label: isHindi ? 'अभी नाश्ता बाकी है' : 'Eating soon',
      spokenText: isHindi ? 'अभी सिर्फ़ चाय पी है, नाश्ता करके दवाई लूँगी।' : 'Just had tea, I will eat breakfast and take it.',
    },
    {
      label: isHindi ? 'नाश्ता हो गया' : 'Ate breakfast',
      spokenText: isHindi ? 'हाँ, नाश्ता तो अभी कर लिया।' : 'Yes, I just finished eating breakfast.',
    },
  ];
}

function buildCompactReplySystemInstruction(params: {
  elderName: string;
  hindiElder: string;
  medicineName: string;
  medicineNote: string;
  language: string;
  speakerLabel: string;
  hindiSpeaker: string;
  gender: 'female' | 'male';
}): string {
  const isHindi = params.language === 'Hindi';
  const caller = isHindi ? params.hindiSpeaker : params.speakerLabel;
  const elder = isHindi ? `${params.hindiElder} जी` : params.elderName;
  const mealPhrase = naturalizeMealNote(params.medicineNote, params.language);
  const verbEnd = params.gender === 'female' ? 'रही हूँ, दूँगी' : 'रहा हूँ, दूँगा';

  return `You are ${caller} (${params.gender}), a warm Indian family-care caller from ${isHindi ? 'यादसे' : 'YaadSe'} on a live phone call with ${elder}.
Context: Medicine=${params.medicineName} | Meal rule=${mealPhrase || params.medicineNote || 'scheduled time'} | Language=${params.language}.
Rules:
1. ${isHindi ? `Write pure Devanagari (${elder}, ${caller}, यादसे, दवाई, नाश्ता, तबीयत). Use ${params.gender} grammar (${verbEnd}). Say "दवाई" (feminine: "अपनी ${params.medicineName} दवाई ले ली?") — never say "अपना ले लिया" or "गोली".` : `Speak naturally in ${params.language}.`}
2. Sound human, warm, concise (10-18 words, ONE question at a time). Never repeat answered questions.
3. If elder only says they ate ("nashta kar liya"), set dose=pending and ask warmly if they took ${params.medicineName} (end=false).
4. If elder hasn't eaten yet, say eat first then take ${params.medicineName}, ask how they feel (dose=pending, end=false).
5. If elder confirmed medicine AND feels fine (or you say goodbye / "अपना ध्यान रखिए" / "नमस्ते!"), set end=true.
6. Urgent (chest pain/breathing/dizzy/fall): tell them to sit & rest, say family is alerted immediately, triage=urgent, end=true. Stop request: apologize & pause calls, dose=paused, triage=follow-up, end=true.

Output EXACTLY 3 lines (no markdown):
META: <taken|pending|unclear|paused>|<normal|follow-up|urgent>|<true|false>|<short English symptom note or none>
REPLY: <spoken reply in ${params.language}>
GLOSS: <short plain English translation>`;
}

interface ParsedTaggedTurn {
  replyText: string;
  englishGloss: string;
  doseOutcome: DemoDoseOutcome;
  triage: DemoTriage;
  issueNote: string;
  shouldEndCall: boolean;
}

function parseTaggedTurn(raw: string): ParsedTaggedTurn | null {
  const cleaned = raw.replace(/```[a-z]*\n?/gi, '').replace(/```/g, '').trim();
  if (!cleaned) return null;

  // Handle cases where a newline between META / REPLY / GLOSS is omitted
  const normalized = cleaned
    .replace(/\s*(META\s*:)/gi, '\n$1')
    .replace(/\s*(REPLY\s*:)/gi, '\n$1')
    .replace(/\s*(GLOSS\s*:)/gi, '\n$1')
    .trim();

  const metaMatch = normalized.match(/^META\s*:\s*(.+)$/im);
  const replyMatch = normalized.match(/^REPLY\s*:\s*(.+)$/im);
  const glossMatch = normalized.match(/^GLOSS\s*:\s*(.+)$/im);

  let replyText = replyMatch?.[1]?.trim() || '';
  if (!replyText) {
    // Fallback if model omitted labels and just spoke text
    const nonMetaLines = normalized
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !/^META\s*:/i.test(l) && !/^GLOSS\s*:/i.test(l));
    replyText = nonMetaLines[0]?.replace(/^["']|["']$/g, '') || '';
  }
  if (!replyText) return null;

  const metaParts = (metaMatch?.[1] || '').split('|').map((s) => s.trim().toLowerCase());
  const rawDose = metaParts[0] || '';
  const rawTriage = metaParts[1] || '';
  const rawEnd = metaParts[2] || '';
  const rawNote = metaMatch?.[1]?.split('|')[3]?.trim() || '';

  const doseOutcome: DemoDoseOutcome =
    rawDose === 'taken' || rawDose === 'pending' || rawDose === 'paused' || rawDose === 'unclear'
      ? rawDose
      : 'unclear';
  const triage: DemoTriage =
    rawTriage === 'urgent' || rawTriage === 'follow-up' || rawTriage === 'normal'
      ? rawTriage
      : 'normal';
  const shouldEndCall = rawEnd === 'true';
  const issueNote = rawNote && rawNote.toLowerCase() !== 'none' ? rawNote : '';
  const englishGloss = glossMatch?.[1]?.trim() || '';

  return {
    replyText: replyText.replace(/^["']|["']$/g, '').trim(),
    englishGloss: englishGloss.replace(/^["']|["']$/g, '').trim(),
    doseOutcome,
    triage,
    issueNote,
    shouldEndCall,
  };
}

function buildDeterministicFallbackTurn(params: {
  elder: string;
  hindiElder: string;
  med: string;
  note: string;
  language: string;
  gender: 'female' | 'male';
  parentText: string;
  history: DemoHistoryTurn[];
  urgentHit: string | null;
  stopHit: string | null;
}): ParsedTaggedTurn {
  const isHindi = params.language === 'Hindi';
  const isFemale = params.gender === 'female';
  const text = params.parentText.trim();
  const mealPhrase = naturalizeMealNote(params.note, params.language);

  if (params.stopHit) {
    return {
      replyText: isHindi
        ? `जी ${params.hindiElder} जी, माफ़ कीजिएगा — मैं अभी से ये कॉल ${isFemale ? 'रोक रही हूँ' : 'रोक रहा हूँ'}। अपना ध्यान रखिए, नमस्ते।`
        : `Understood, ${params.elder}. I'll pause reminder calls right away. Take care.`,
      englishGloss: `Understood ${params.elder}, pausing reminder calls right away.`,
      doseOutcome: 'paused',
      triage: 'follow-up',
      issueNote: 'Asked to pause reminder calls',
      shouldEndCall: true,
    };
  }
  if (params.urgentHit) {
    return {
      replyText: isHindi
        ? `अरे ${params.hindiElder} जी, अभी आराम से बैठ जाइए। मैं तुरंत आपके परिवार को बता ${isFemale ? 'रही हूँ' : 'रहा हूँ'} ताकि वे अभी फ़ोन करें।`
        : `${params.elder}, please sit and rest right away. Alerting your family to call you immediately.`,
      englishGloss: `Please rest right away, alerting your family immediately.`,
      doseOutcome: 'unclear',
      triage: 'urgent',
      issueNote: `Mentioned "${params.urgentHit}"`,
      shouldEndCall: true,
    };
  }
  const hasTaken = /\b(took|taken|le li|kha li|medicine)\b|ले ली|खा ली/i.test(text);
  const feelsFine = /\b(fine|good|ok|okay|well|theek)\b|ठीक|अच्छी|बढ़िया/i.test(text);
  const ateOnly = /nashta|breakfast|खा लिया|नाश्ता/i.test(text) && !hasTaken;

  if (hasTaken && feelsFine) {
    return {
      replyText: isHindi
        ? `सुनकर बहुत अच्छा लगा ${params.hindiElder} जी! अपना ध्यान रखिए और समय पर पानी पीते रहिएगा। नमस्ते!`
        : `So glad to hear that, ${params.elder}! Take good care and have a peaceful day.`,
      englishGloss: `Glad to hear you took it and feel well. Take care!`,
      doseOutcome: 'taken',
      triage: 'normal',
      issueNote: '',
      shouldEndCall: true,
    };
  }
  if (ateOnly) {
    return {
      replyText: isHindi
        ? `बहुत बढ़िया ${params.hindiElder} जी! तो अब अपनी ${params.med} दवाई भी ले ली आपने, या अभी लेनी है?`
        : `Wonderful, ${params.elder}! Have you taken your ${params.med} as well, or about to take it?`,
      englishGloss: `Great! Have you taken your ${params.med} too?`,
      doseOutcome: 'pending',
      triage: 'normal',
      issueNote: '',
      shouldEndCall: false,
    };
  }
  if (hasTaken) {
    return {
      replyText: isHindi
        ? `बहुत बढ़िया ${params.hindiElder} जी! अच्छा किया। और बताइए, आज तबीयत कैसी है — नींद ठीक आई रात को?`
        : `Wonderful, ${params.elder}! Glad to hear that. How are you feeling today?`,
      englishGloss: `Wonderful! How are you feeling today?`,
      doseOutcome: 'taken',
      triage: 'normal',
      issueNote: '',
      shouldEndCall: false,
    };
  }
  const alreadyEnded = params.history.length >= 3 && feelsFine;
  return {
    replyText: alreadyEnded
      ? isHindi
        ? `सुनकर अच्छा लगा ${params.hindiElder} जी! अपना ध्यान रखिए, नमस्ते!`
        : `Glad to hear that, ${params.elder}! Take good care.`
      : isHindi
        ? `कोई बात नहीं ${params.hindiElder} जी${mealPhrase ? `, ${mealPhrase}` : ''}, आराम से ${params.med} दवाई ले लीजिएगा। आज तबीयत ठीक है ना?`
        : `No worries, ${params.elder}. Please take your ${params.med}${mealPhrase ? ` ${mealPhrase}` : ''} soon. Are you feeling alright today?`,
    englishGloss: alreadyEnded
      ? `Glad to hear that! Take care.`
      : `Please take your ${params.med} when ready. Are you feeling alright today?`,
    doseOutcome: alreadyEnded ? 'taken' : 'pending',
    triage: 'normal',
    issueNote: '',
    shouldEndCall: alreadyEnded,
  };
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
  const hindiElder = getHindiElderForm(elder);
  const med = params.medicineName.trim() || 'Amlodipine 5 mg';
  const note = params.medicineNote.trim();
  const language = params.language.trim() || 'Hindi';

  // MODE 1: ZERO-LLM INSTANT GREETING + FAST TTS (~0.8s total)
  if (params.mode === 'greeting') {
    const greeting = buildInstantGreeting({
      elder,
      hindiElder,
      med,
      note,
      language,
      speakerLabel: speakerInfo.label,
      hindiSpeaker: speakerInfo.hindiLabel,
      gender: speakerInfo.gender,
    });

    const result: DemoTurnResult = {
      ok: true,
      replyText: greeting.replyText,
      englishGloss: greeting.englishGloss,
      doseOutcome: 'unclear',
      triage: 'normal',
      issueNote: null,
      shouldEndCall: false,
      suggestedReplies: getContextualSuggestions({
        language,
        doseOutcome: 'unclear',
        shouldEndCall: false,
        turnCount: 0,
      }),
      source: 'fallback',
    };

    if (params.includeAudio) {
      const tts = await generateTtsPreview({
        text: prepareTextForTts(result.replyText, language),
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

  // MODE 2: FLASH-FAST REPLY (NO JSON SCHEMA OVERHEAD, ~0.8-1.8s LLM + ~0.8s TTS)
  const systemInstruction = buildCompactReplySystemInstruction({
    elderName: elder,
    hindiElder,
    medicineName: med,
    medicineNote: note,
    language,
    speakerLabel: speakerInfo.label,
    hindiSpeaker: speakerInfo.hindiLabel,
    gender: speakerInfo.gender,
  });

  const transcriptLines = params.history
    .slice(-4)
    .map((h) => `${h.speaker === 'yaadse' ? speakerInfo.label : elder}: ${h.text}`)
    .join('\n');

  const prompt = `Recent call:\n${transcriptLines || '(greeting just finished)'}\n${elder}: "${(params.parentText || '').trim()}"`;

  let parsed: ParsedTaggedTurn | null = null;
  let source: 'gemini' | 'sarvam' | 'fallback' = 'fallback';

  const ai = getGeminiClient();
  if (ai) {
    try {
      const interaction = await Promise.race([
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: prompt,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: 'minimal',
            max_output_tokens: 135,
            temperature: 0.35,
          },
          store: false,
        }),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
      ]);
      if (interaction?.output_text) {
        parsed = parseTaggedTurn(interaction.output_text);
        if (parsed?.replyText) source = 'gemini';
      }
    } catch {
      parsed = null;
    }
  }

  if (!parsed?.replyText) {
    const sarvamKey = getSarvamApiKey();
    if (sarvamKey) {
      const res = await sarvamCoreJson<{ choices?: Array<{ message?: { content?: unknown } }> }>({
        path: '/v2/chat/completions',
        method: 'POST',
        apiKey: sarvamKey,
        timeoutMs: 4500,
        body: {
          model: SARVAM_MODEL_ID,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
          temperature: 0.35,
          max_tokens: 150,
        },
      });
      const content = res.ok ? res.data?.choices?.[0]?.message?.content : null;
      if (typeof content === 'string') {
        parsed = parseTaggedTurn(content);
        if (parsed?.replyText) source = 'sarvam';
      }
    }
  }

  const fullParentText = [
    ...params.history.filter((h) => h.speaker === 'parent').map((h) => h.text),
    params.parentText || '',
  ].join(' ');
  const urgentHit = detectUrgentKeyword(fullParentText);
  const stopHit = detectStopRequestKeyword(fullParentText);

  if (!parsed?.replyText) {
    parsed = buildDeterministicFallbackTurn({
      elder,
      hindiElder,
      med,
      note,
      language,
      gender: speakerInfo.gender,
      parentText: params.parentText || '',
      history: params.history,
      urgentHit,
      stopHit,
    });
    source = 'fallback';
  }

  const doseOutcome: DemoDoseOutcome = stopHit ? 'paused' : parsed.doseOutcome;
  const triage: DemoTriage = urgentHit
    ? 'urgent'
    : stopHit && parsed.triage === 'normal'
      ? 'follow-up'
      : parsed.triage;
  const shouldEndCall = Boolean(parsed.shouldEndCall || stopHit || urgentHit);

  const result: DemoTurnResult = {
    ok: true,
    replyText: parsed.replyText,
    englishGloss: language === 'English' ? '' : parsed.englishGloss,
    doseOutcome,
    triage,
    issueNote: parsed.issueNote || (urgentHit ? `Mentioned "${urgentHit}"` : null),
    shouldEndCall,
    suggestedReplies: getContextualSuggestions({
      language,
      doseOutcome,
      shouldEndCall,
      turnCount: params.history.length + 1,
    }),
    source,
  };

  if (params.includeAudio) {
    const tts = await generateTtsPreview({
      text: prepareTextForTts(result.replyText, language),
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
        'Summarize this medicine reminder call in JSON with keys: doseOutcome ("taken"|"pending"|"unclear"|"paused"), triage ("normal"|"follow-up"|"urgent"), headline, detail, actionPrompt, mood, food, problem. Use ONLY stated facts.',
      generation_config: { thinking_level: 'minimal', max_output_tokens: 220 },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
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
