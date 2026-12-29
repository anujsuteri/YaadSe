// Multilingual script, natural meal-note phraser, and deterministic fallback engine
// for YaadSe's interactive phone call demo.

export type DemoCallPhase = 'setup' | 'ringing' | 'active' | 'summary';
export type DemoStage = 'medicine' | 'wellness' | 'closing';
export type DemoTriage = 'normal' | 'follow-up' | 'urgent';
export type DemoDoseOutcome = 'taken' | 'pending' | 'unclear' | 'paused';

export interface DemoTranscriptLine {
  id: string;
  speaker: 'yaadse' | 'parent';
  text: string;
  englishGloss?: string;
  timeLabel: string;
  source?: 'voice' | 'quick' | 'typed';
}

export interface DemoQuickReply {
  id: string;
  label: string;
  spokenText: string;
}

export interface DemoSummaryData {
  doseOutcome: DemoDoseOutcome;
  triage: DemoTriage;
  durationSec: number;
  language: string;
  elderName: string;
  medicineName: string;
  headline: string;
  detail: string;
  actionPrompt: string;
  mood?: string | null;
  food?: string | null;
  problem?: string | null;
}

export interface DemoReplyIntent {
  stop: boolean;
  urgent: boolean;
  followup: boolean;
  whoCalling: boolean;
  notEatenYet: boolean;
  taken: 'yes' | 'no' | 'unclear';
  issueNote: string | null;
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

/**
 * Translates common English meal instructions into natural spoken grammar in the elder's language
 * instead of reading raw English notes verbatim after the medicine name.
 */
export function naturalizeMealNote(rawNote: string, language: string): string {
  const clean = rawNote.trim();
  if (!clean) return '';
  const key = detectMealNoteKey(clean);
  if (!key) return clean;
  const table = MEAL_PHRASES[language] ?? MEAL_PHRASES.English;
  return table[key] ?? clean;
}

export function getSpeakerDisplayName(speakerId?: string): string {
  const clean = (speakerId || 'ritu_hi_customer').trim();
  const raw = clean.split('_')[0] || 'ritu';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

const HINDI_SPEAKER_MAP: Record<string, string> = {
  Ritu: 'ऋतु',
  Kavya: 'काव्या',
  Ishita: 'इशिता',
  Simran: 'सिमरन',
  Aayan: 'अयान',
  Amit: 'अमित',
  Kabir: 'कबीर',
  Rahul: 'राहुल',
  Sumit: 'सुमित',
  Shubh: 'शुभ',
};

function getHindiElder(elderName: string): string {
  const clean = elderName.trim() || 'Amma';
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
  };
  return map[clean.toLowerCase()] ?? clean;
}

const STOP_RE =
  /\b(stop calling|don'?t call|do not call|unsubscribe|band karo|mat call karo|call mat|ruk jao)\b|बंद करो|मत कॉल|कॉल मत|फ़ोन मत|फोन मत|परेशान मत/i;

const URGENT_RE =
  /\b(chest pain|chest tight|breath|breathing|shortness of breath|dizzy|faint|fell|fall|collapsed|severe pain|emergency|doctor now|ambulance|blood|unconscious|heart)\b|सीने में दर्द|सांस|चक्कर|गिर ग|बेहोश|खून|तेज दर्द|अस्पताल/i;

const FOLLOWUP_RE =
  /\b(pain|headache|fever|tired|weak|cough|cold|stomach|nausea|vomit|sleep|didn'?t sleep|not feeling well|unwell|sad|lonely|sugar|bp|giddy|chakkar|bukhar|dard|thak|neend)\b|दर्द|सिरदर्द|बुखार|थकान|खांसी|नींद|तबीयत|कमजोरी|पेट/i;

const WHO_CALLING_RE =
  /\b(hello|hi|who is this|who'?s calling|kaun|kon|koun|kisne|kya hai|what)\b|हैलो|हेलो|कौन बोल|कौन हैं|किसने/i;

const NOT_EATEN_RE =
  /\b(haven'?t eaten|not eaten|no breakfast|didn'?t eat|eating|nashta nahi|khana nahi|chai pee|tea first)\b|नाश्ता नहीं|खाना नहीं|अभी चाय|खाया नहीं/i;

const YES_MED_RE =
  /\b(yes|yeah|yep|took|taken|done|had it|already|just took|haan|han|le li|liya|kha li|khaya)\b|हाँ.*(ले ली|खा ली|दवाई)|हां.*(ले ली|खा ली|दवाई)|ले ली|खा ली|लिया/i;

const NO_RE =
  /\b(no|not yet|haven'?t|forgot|later|soon|skip|skipped|nahi|nahin|abhi nahi|bhool)\b|नहीं|अभी नहीं|भूल|बाद में|नही/i;

export function analyzeParentReply(rawText: string): DemoReplyIntent {
  const text = rawText.trim();
  if (STOP_RE.test(text)) {
    return {
      stop: true,
      urgent: false,
      followup: false,
      whoCalling: false,
      notEatenYet: false,
      taken: 'unclear',
      issueNote: 'Asked to pause future reminder calls',
    };
  }
  if (URGENT_RE.test(text)) {
    return {
      stop: false,
      urgent: true,
      followup: false,
      whoCalling: false,
      notEatenYet: false,
      taken: YES_MED_RE.test(text) ? 'yes' : NO_RE.test(text) ? 'no' : 'unclear',
      issueNote: text.slice(0, 120),
    };
  }
  if (FOLLOWUP_RE.test(text)) {
    return {
      stop: false,
      urgent: false,
      followup: true,
      whoCalling: false,
      notEatenYet: false,
      taken: YES_MED_RE.test(text) ? 'yes' : NO_RE.test(text) ? 'no' : 'unclear',
      issueNote: text.slice(0, 120),
    };
  }
  if (NOT_EATEN_RE.test(text)) {
    return {
      stop: false,
      urgent: false,
      followup: false,
      whoCalling: false,
      notEatenYet: true,
      taken: 'no',
      issueNote: null,
    };
  }
  if (WHO_CALLING_RE.test(text) && !YES_MED_RE.test(text) && !NO_RE.test(text)) {
    return {
      stop: false,
      urgent: false,
      followup: false,
      whoCalling: true,
      notEatenYet: false,
      taken: 'unclear',
      issueNote: null,
    };
  }
  if (YES_MED_RE.test(text)) {
    return {
      stop: false,
      urgent: false,
      followup: false,
      whoCalling: false,
      notEatenYet: false,
      taken: 'yes',
      issueNote: null,
    };
  }
  if (NO_RE.test(text)) {
    return {
      stop: false,
      urgent: false,
      followup: false,
      whoCalling: false,
      notEatenYet: false,
      taken: 'no',
      issueNote: null,
    };
  }
  return {
    stop: false,
    urgent: false,
    followup: false,
    whoCalling: false,
    notEatenYet: false,
    taken: 'unclear',
    issueNote: null,
  };
}

export function getGreetingLine(params: {
  elderName: string;
  medicineName: string;
  note: string;
  language: string;
  speakerName?: string;
  voiceGender?: 'female' | 'male';
}): string {
  const elder = params.elderName.trim() || 'Amma';
  const hindiElder = getHindiElder(elder);
  const med = params.medicineName.trim() || 'Amlodipine 5 mg';
  const mealPhrase = naturalizeMealNote(params.note, params.language);
  const caller = params.speakerName?.trim() || 'Ritu';
  const hindiCaller = HINDI_SPEAKER_MAP[caller] ?? caller;
  const isFemale = (params.voiceGender ?? 'female') === 'female';
  const isAfterMeal = /breakfast|lunch|dinner|food|नाश्ते|खाने|जेवण|खाओ|भोजन|உணவு/i.test(
    params.note
  );

  switch (params.language) {
    case 'Hindi': {
      if (mealPhrase && isAfterMeal) {
        return `नमस्ते ${hindiElder} जी! मैं ${hindiCaller} बोल ${isFemale ? 'रही हूँ' : 'रहा हूँ'} यादसे से। सुबह का नाश्ता हो गया आपका — ${mealPhrase} ${med} लेनी थी ना?`;
      }
      if (mealPhrase) {
        return `नमस्ते ${hindiElder} जी, मैं ${hindiCaller} बोल ${isFemale ? 'रही हूँ' : 'रहा हूँ'} यादसे से। ${mealPhrase} आपकी ${med} लेने का समय हो गया है — ले ली आपने?`;
      }
      return `नमस्ते ${hindiElder} जी, मैं ${hindiCaller} बोल ${isFemale ? 'रही हूँ' : 'रहा हूँ'} यादसे से। आपकी ${med} की दवाई का समय हो गया है — ले ली आपने?`;
    }
    case 'Marathi':
      return `नमस्कार ${elder}, मी यादसे मधून ${isFemale ? 'बोलतेय' : 'बोलतोय'}. तुमच्या ${med} या औषधाची वेळ झाली आहे${mealPhrase ? ` — हे ${mealPhrase} घ्यायचे आहे` : ''}. तुम्ही औषध घेतले का?`;
    case 'Bengali':
      return `নমস্কার ${elder}, আমি ইয়াদসে থেকে বলছি। আপনার ${med} ওষুধের সময় হয়েছে${mealPhrase ? ` — এটি ${mealPhrase} খেতে হবে` : ''}। আপনি কি ওষুধ খেয়েছেন?`;
    case 'Tamil':
      return `வணக்கம் ${elder}, நான் யாட்சே இலிருந்து பேசுகிறேன். உங்கள் ${med} மருந்து நேரம் ஆகிவிட்டது${mealPhrase ? ` — இதை ${mealPhrase} எடுத்துக்கொள்ள வேண்டும்` : ''}. எடுத்துக்கொண்டீர்களா?`;
    case 'Telugu':
      return `నమస్కారం ${elder}, నేను యాద్‌సే నుండి మాట్లాడుతున్నాను. మీ ${med} మందు సమయం అయింది${mealPhrase ? ` — ఇది ${mealPhrase} వేసుకోవాలి` : ''}. వేసుకున్నారా?`;
    case 'Gujarati':
      return `નમસ્તે ${elder}, હું યાદસે માંથી બોલું છું. તમારી ${med} દવાનો સમય થઈ ગયો છે${mealPhrase ? ` — આ ${mealPhrase} લેવાની છે` : ''}. શું તમે દવા લીધી?`;
    case 'Kannada':
      return `ನಮಸ್ಕಾರ ${elder}, ನಾನು ಯಾದ್‌ಸೇ ಇಂದ ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ. ನಿಮ್ಮ ${med} ಔಷಧಿ ಸಮಯವಾಗಿದೆ${mealPhrase ? ` — ಇದನ್ನು ${mealPhrase} ತೆಗೆದುಕೊಳ್ಳಬೇಕು` : ''}. ತೆಗೆದುಕೊಂಡಿದ್ದೀರಾ?`;
    case 'Malayalam':
      return `നമസ്കാരം ${elder}, ഞാൻ യാദ്‌സേയിൽ നിന്നാണ് വിളിക്കുന്നത്. നിങ്ങളുടെ ${med} മരുന്ന് കഴിക്കാനുള്ള സമയമായി${mealPhrase ? ` — ഇത് ${mealPhrase} കഴിക്കേണ്ടതാണ്` : ''}. കഴിച്ചോ?`;
    case 'Punjabi':
      return `ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${elder}, ਮੈਂ ਯਾਦਸੇ ਤੋਂ ${isFemale ? 'ਬੋਲ ਰਹੀ ਹਾਂ' : 'ਬੋਲ ਰਿਹਾ ਹਾਂ'}। ਤੁਹਾਡੀ ${med} ਦਵਾਈ ਦਾ ਸਮਾਂ ਹੋ ਗਿਆ ਹੈ${mealPhrase ? ` — ਇਹ ${mealPhrase} ਲੈਣੀ ਹੈ` : ''}। ਕੀ ਤੁਸੀਂ ਲੈ ਲਈ?`;
    case 'Odia':
      return `ନମସ୍କାର ${elder}, ମୁଁ ଯାଦସେ ରୁ କହୁଛି। ଆପଣଙ୍କ ${med} ଔଷଧ ସମୟ ହେଲା${mealPhrase ? ` — ଏହା ${mealPhrase} ଖାଇବାକୁ ହେବ` : ''}। ଖାଇଲେ କି?`;
    case 'Assamese':
      return `নমস্কাৰ ${elder}, মই ইয়াদছেৰ পৰা কৈছোঁ। আপোনাৰ ${med} দৰৱৰ সময় হৈছে${mealPhrase ? ` — এইটো ${mealPhrase} খাব লাগে` : ''}। খালে নেকি?`;
    default:
      return `Good morning, ${elder}! This is ${caller} calling from YaadSe. Have you eaten yet? Just gently checking in about your ${med}${mealPhrase ? ` ${mealPhrase}` : ''}.`;
  }
}

export function getWellnessFollowupLine(params: {
  elderName: string;
  taken: 'yes' | 'no' | 'unclear';
  notEatenYet?: boolean;
  whoCalling?: boolean;
  medicineName: string;
  note?: string;
  language: string;
  voiceGender?: 'female' | 'male';
}): string {
  const elder = params.elderName.trim() || 'Amma';
  const hindiElder = getHindiElder(elder);
  const isHindi = params.language === 'Hindi';
  const isFemale = (params.voiceGender ?? 'female') === 'female';
  const mealPhrase = naturalizeMealNote(params.note || '', params.language);

  if (params.whoCalling) {
    return isHindi
      ? `अरे ${hindiElder} जी, मैं यादसे से बोल ${isFemale ? 'रही हूँ' : 'रहा हूँ'} — आपकी ${params.medicineName} दवाई याद दिलाने के लिए फ़ोन किया था। आवाज़ साफ़ आ रही है ना?`
      : `Hi ${elder}, this is YaadSe calling to gently remind you about your ${params.medicineName}${mealPhrase ? ` (${mealPhrase})` : ''}. Can you hear me clearly?`;
  }

  if (params.notEatenYet) {
    return isHindi
      ? `अच्छा कोई बात नहीं ${hindiElder} जी, आराम से पहले कुछ खा लीजिए — उसके बाद ही ${params.medicineName} लीजिएगा। आज तबीयत तो ठीक है ना?`
      : `No rush at all, ${elder}. Please eat something first and then take your ${params.medicineName}${mealPhrase ? ` ${mealPhrase}` : ''}. How are you feeling today?`;
  }

  if (params.taken === 'yes') {
    return isHindi
      ? `बहुत बढ़िया ${hindiElder} जी! अच्छा किया। और बताइए, आज तबीयत कैसी है — रात को नींद ठीक आई थी?`
      : `Wonderful, ${elder}! Glad to hear that. How are you feeling today, and did you sleep well?`;
  }
  if (params.taken === 'no') {
    return isHindi
      ? `कोई बात नहीं ${hindiElder} जी${mealPhrase ? `, ${mealPhrase}` : ''}, आराम से ${params.medicineName} ले लीजिएगा। वैसे आज आप कैसा महसूस कर रहे हैं?`
      : `No worries, ${elder}. Please take ${params.medicineName}${mealPhrase ? ` ${mealPhrase}` : ''} when you can. How are you feeling today?`;
  }
  return isHindi
    ? `जी ${hindiElder} जी, आज तबीयत ठीक है ना आपकी? और ${params.medicineName}${mealPhrase ? ` ${mealPhrase}` : ''} याद से ले लीजिएगा।`
    : `Got it, ${elder}. Are you feeling alright today, and will you be able to take ${params.medicineName}${mealPhrase ? ` ${mealPhrase}` : ''}?`;
}

export function getClosingLine(params: {
  elderName: string;
  language: string;
  kind: 'normal' | 'followup' | 'urgent' | 'stop';
  voiceGender?: 'female' | 'male';
}): string {
  const elder = params.elderName.trim() || 'Amma';
  const hindiElder = getHindiElder(elder);
  const isHindi = params.language === 'Hindi';
  const isFemale = (params.voiceGender ?? 'female') === 'female';

  if (params.kind === 'stop') {
    return isHindi
      ? `जी ${hindiElder} जी, माफ़ कीजिएगा — मैं अभी से ये कॉल ${isFemale ? 'रोक रही हूँ' : 'रोक रहा हूँ'}। अपना ध्यान रखिए, नमस्ते।`
      : `Understood, ${elder}. I'll pause all reminder calls right away. Take good care.`;
  }
  if (params.kind === 'urgent') {
    return isHindi
      ? `अरे ${hindiElder} जी, चिंता मत कीजिए, अभी आराम से बैठ जाइए। मैं तुरंत आपके परिवार को बता ${isFemale ? 'रही हूँ' : 'रहा हूँ'} ताकि वे अभी फ़ोन करें।`
      : `${elder}, please sit down and rest right away. I'm alerting your family immediately so they can call you now.`;
  }
  if (params.kind === 'followup') {
    return isHindi
      ? `बताने के लिए शुक्रिया ${hindiElder} जी। मैं आपके परिवार को ${isFemale ? 'बता दूँगी' : 'बता दूँगा'} कि वे आज आपसे बात कर लें। आराम कीजिए, नमस्ते।`
      : `Thank you for telling me, ${elder}. I'll let your family know so they can call you today. Take care.`;
  }
  return isHindi
    ? `सुनकर बहुत अच्छा लगा ${hindiElder} जी! अपना ध्यान रखिए और समय पर पानी पीते रहिएगा। नमस्ते!`
    : `So glad to hear that, ${elder}! Take good care and have a peaceful rest of your day.`;
}

export function getQuickRepliesForStage(
  stage: DemoStage,
  language: string
): DemoQuickReply[] {
  const isHindi = language === 'Hindi';
  if (stage === 'medicine') {
    return [
      {
        id: 'med-yes',
        label: isHindi ? 'हाँ, ले ली' : 'Yes, took it',
        spokenText: isHindi ? 'हाँ बेटा, नाश्ता कर लिया और दवाई भी ले ली।' : 'Yes, I had breakfast and took it just now.',
      },
      {
        id: 'med-eat-later',
        label: isHindi ? 'अभी नाश्ता बाकी है' : 'Eating soon',
        spokenText: isHindi ? 'अभी सिर्फ़ चाय पी है, नाश्ता करके दवाई लूँगी।' : 'I only had tea so far, I will eat breakfast and take it.',
      },
      {
        id: 'med-who',
        label: isHindi ? 'कौन बोल रहा है?' : 'Who is this?',
        spokenText: isHindi ? 'हैलो? कौन बोल रहा है जी?' : 'Hello? Who is calling please?',
      },
    ];
  }
  return [
    {
      id: 'well-fine',
      label: isHindi ? 'सब ठीक है' : 'Feeling good',
      spokenText: isHindi ? 'सब ठीक है बेटा, नींद भी अच्छी आई थी।' : 'Everything is good, and I slept well last night.',
    },
    {
      id: 'well-pain',
      label: isHindi ? 'घुटनों में दर्द है' : 'Mild knee pain',
      spokenText: isHindi ? 'आज थोड़ा घुटनों में दर्द और थकान लग रही है।' : 'My knees feel a little stiff and tired today.',
    },
    {
      id: 'well-urgent',
      label: isHindi ? 'चक्कर आ रहा है' : 'Feeling dizzy',
      spokenText: isHindi ? 'सुबह से थोड़ा चक्कर आ रहा है।' : 'I have been feeling a bit dizzy.',
    },
  ];
}

export function buildDemoSummary(params: {
  elderName: string;
  medicineName: string;
  language: string;
  durationSec: number;
  doseOutcome: DemoDoseOutcome;
  triage: DemoTriage;
  issueNote: string | null;
}): DemoSummaryData {
  const elder = params.elderName.trim() || 'Amma';
  if (params.doseOutcome === 'paused') {
    return {
      ...params,
      headline: `Reminder calls paused for ${elder}`,
      detail: `${elder} asked to stop reminder calls. YaadSe ended the call politely and locked future dialing until you resume.`,
      actionPrompt: `Confirm with ${elder} before resuming calls.`,
    };
  }
  if (params.triage === 'urgent') {
    return {
      ...params,
      headline: `Call ${elder} right away`,
      detail: params.issueNote
        ? `Urgent wellness signal detected: “${params.issueNote}”. Instant alert prepared for family.`
        : `${elder} mentioned an urgent symptom during the call.`,
      actionPrompt: `Check on ${elder} immediately by phone.`,
    };
  }
  if (params.triage === 'follow-up') {
    return {
      ...params,
      headline: `Call ${elder} today`,
      detail: params.issueNote
        ? `Follow-up note logged: “${params.issueNote}”. ${params.doseOutcome === 'taken' ? `${params.medicineName} was confirmed taken.` : `${params.medicineName} is still pending.`}`
        : `${elder} mentioned discomfort during the check-in.`,
      actionPrompt: `Give ${elder} a warm check-in call later today.`,
    };
  }
  if (params.doseOutcome === 'taken') {
    return {
      ...params,
      headline: `${params.medicineName} taken · All good`,
      detail: `${elder} confirmed taking ${params.medicineName} and reported feeling well. No follow-up call needed right now.`,
      actionPrompt: 'Next reminder will run as scheduled.',
    };
  }
  return {
    ...params,
    headline: `${params.medicineName} not taken yet`,
    detail: `${elder} hasn't taken ${params.medicineName} yet. YaadSe gave a gentle meal-timed reminder and logged the check-in.`,
    actionPrompt: 'Check in later if the dose stays pending.',
  };
}

export function formatCallTimer(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const rem = totalSec % 60;
  return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}
