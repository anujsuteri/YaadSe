export type LanguageRegionGroup = 'All' | 'North & West' | 'South' | 'East & Northeast' | 'Pan-India';

export interface CallPhaseSample {
  id: 'greeting' | 'medicine' | 'wellness';
  step: string;
  label: string;
  native: string;
  transliteration: string;
  english: string;
}

export interface IndianLanguageProfile {
  id: string;
  name: string;
  nativeName: string;
  scriptName: string;
  sampleGlyph: string;
  bcp47: string;
  regionGroup: Exclude<LanguageRegionGroup, 'All'>;
  regionLabel: string;
  honorifics: string;
  mealCue: string;
  culturalTouch: string;
  accentColor: string;
  greeting: string;
  transliteration: string;
  meaning: string;
  callPhases: CallPhaseSample[];
}

export const REGION_FILTERS: LanguageRegionGroup[] = [
  'All',
  'North & West',
  'South',
  'East & Northeast',
  'Pan-India',
];

export const CULTURAL_PILLARS: {
  number: string;
  title: string;
  subtitle: string;
  description: string;
  accent: string;
}[] = [
  {
    number: '01',
    title: 'Respectful elder addressing',
    subtitle: 'Adab, Samman & Maryada',
    description:
      'Every call speaks with unhurried warmth — using natural honorifics like ji, avargal, garu, and aapni so elders feel spoken to with family respect, never a cold machine.',
    accent: '#D94E2A',
  },
  {
    number: '02',
    title: 'Anchored to Indian home meals',
    subtitle: 'Chai, Nashta, Dopahar & Raat',
    description:
      'Medicine cues follow how Indian households actually eat: after morning chai and breakfast, with afternoon dal-chawal, evening tea, or before resting at night.',
    accent: '#2669AE',
  },
  {
    number: '03',
    title: 'Twelve living scripts & voices',
    subtitle: 'Brahmic roots to modern India',
    description:
      'From Devanagari and Gurmukhi in the north to rounded Eastern and Dravidian scripts across the coast and south, parents hear the exact dialect spoken at home.',
    accent: '#736405',
  },
  {
    number: '04',
    title: 'Works on every household phone',
    subtitle: 'Landlines, keypad phones & smartphones',
    description:
      'No apps to download, no English menus to tap, and no smartphone required. If their phone rings on +91, YaadSe reaches them clearly.',
    accent: '#B83E69',
  },
];

export const INDIAN_LANGUAGE_PROFILES: IndianLanguageProfile[] = [
  {
    id: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    scriptName: 'Devanagari',
    sampleGlyph: 'अ',
    bcp47: 'hi-IN',
    regionGroup: 'North & West',
    regionLabel: 'Uttar Pradesh, Rajasthan, Madhya Pradesh, Bihar, Delhi & Uttarakhand',
    honorifics: 'Maa · Babu ji · Dadi · Nani',
    mealCue: 'Subah ki chai & naashta',
    culturalTouch:
      'Opens with a polite "Namaste ji" and uses respectful "aap" phrasing paced gently for older ears.',
    accentColor: '#D94E2A',
    greeting: 'नमस्ते जी, क्या आपने नाश्ते के बाद अपनी सुबह की दवा ले ली?',
    transliteration: 'Namaste ji, kya aapne naashte ke baad apni subah ki dawa le li?',
    meaning: 'Hello, have you taken your morning medicine after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'नमस्ते जी, सुबह के आठ बज गए हैं। आशा है आपकी सुबह अच्छी रही।',
        transliteration: 'Namaste ji, subah ke aath baj gaye hain. Aasha hai aapki subah achhi rahi.',
        english: 'Hello, it is eight in the morning. Hope your morning has been peaceful.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'क्या आपने नाश्ते के बाद अपनी सुबह की दवा पानी के साथ ले ली?',
        transliteration: 'Kya aapne naashte ke baad apni subah ki dawa paani ke saath le li?',
        english: 'Have you taken your morning medicine with water after breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'आज तबीयत कैसी लग रही है? मैं परिवार को बता दूँगा। ध्यान रखिए।',
        transliteration: 'Aaj tabiyat kaisi lag rahi hai? Main parivaar ko bata doonga. Dhyaan rakhiye.',
        english: 'How are you feeling today? I will let the family know. Take care.',
      },
    ],
  },
  {
    id: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    scriptName: 'Eastern Nagari',
    sampleGlyph: 'অ',
    bcp47: 'bn-IN',
    regionGroup: 'East & Northeast',
    regionLabel: 'West Bengal, Tripura & Barak Valley',
    honorifics: 'Maa · Baba · Thakuma · Dadu',
    mealCue: 'Shokaler cha & jol-khabar',
    culturalTouch:
      'Uses warm "Nomoshkar" etiquette with gentle "apni" honorifics suited to morning tea routines.',
    accentColor: '#2669AE',
    greeting: 'নমস্কার, আপনি কি সকালের খাবারের পর ওষুধটা খেয়েছেন?',
    transliteration: 'Nomoshkar, apni ki shokaler khabarer por oshudhta kheyechen?',
    meaning: 'Hello, have you taken your medicine after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'নমস্কার, সকাল আটটা বাজে। আশা করি আপনার সকালটা ভালো কাটছে।',
        transliteration: 'Nomoshkar, shokal aat-ta baaje. Aasha kori apnar shokalta bhalo katche.',
        english: 'Hello, it is eight in the morning. Hope your morning is going gently.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'আপনি কি সকালের খাবারের পর জলের সাথে ওষুধটা খেয়ে নিয়েছেন?',
        transliteration: 'Apni ki shokaler khabarer por joler shathe oshudhta kheye niyechen?',
        english: 'Have you taken your medicine with water after morning food?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'আজ শরীরটা কেমন লাগছে? আমি বাড়ির সবাইকে জানিয়ে দেব। ভালো থাকবেন।',
        transliteration: 'Aaj shorirta kemon lagche? Ami barir shobaike janiye debo. Bhalo thakben.',
        english: 'How is your health feeling today? I will inform everyone at home. Stay well.',
      },
    ],
  },
  {
    id: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    scriptName: 'Tamil',
    sampleGlyph: 'அ',
    bcp47: 'ta-IN',
    regionGroup: 'South',
    regionLabel: 'Tamil Nadu & Puducherry',
    honorifics: 'Amma · Appa · Paati · Thatha',
    mealCue: 'Kaalai tiffin & filter kaapi',
    culturalTouch:
      'Greets softly with "Vanakkam" and respectful plural endings ("eduthukkondeergala") cherished in Tamil homes.',
    accentColor: '#B83E69',
    greeting: 'வணக்கம், காலை உணவுக்குப் பிறகு மருந்து எடுத்துக்கொண்டீர்களா?',
    transliteration: 'Vanakkam, kaalai unavukkup piragu marundhu eduthukkondeergala?',
    meaning: 'Hello, did you take your medicine after morning food?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'வணக்கம், காலை மணி எட்டு ஆகிறது. நலமாக இருக்கிறீர்களா?',
        transliteration: 'Vanakkam, kaalai mani ettu aagiradhu. Nalamaga irukkireergala?',
        english: 'Vanakkam, it is eight in the morning. Are you keeping well?',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'காலை உணவுக்குப் பிறகு உங்கள் மாத்திரையைத் தண்ணீருடன் எடுத்துக்கொண்டீர்களா?',
        transliteration: 'Kaalai unavukkup piragu ungal maathiraiyai thanneerudan eduthukkondeergala?',
        english: 'Did you take your tablet with water after morning tiffin?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'இன்று உடல் நலம் எப்படி உள்ளது? குடும்பத்தினருக்குத் தகவல் தெரிவிக்கிறேன்.',
        transliteration: 'Indru udal nalam eppadi ulladhu? Kudumbathinarukku thagaval therivikkiren.',
        english: 'How are you feeling today? I will pass the update on to your family.',
      },
    ],
  },
  {
    id: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    scriptName: 'Telugu',
    sampleGlyph: 'అ',
    bcp47: 'te-IN',
    regionGroup: 'South',
    regionLabel: 'Andhra Pradesh & Telangana',
    honorifics: 'Amma · Nanna · Avva · Tata',
    mealCue: 'Udayam tiffin & filter coffee',
    culturalTouch:
      'Speaks with melodic vowel endings and polite "Namaskaram" courtesy common across Telugu households.',
    accentColor: '#736405',
    greeting: 'నమస్కారం, ఉదయం అల్పాహారం తర్వాత మందులు వేసుకున్నారా?',
    transliteration: 'Namaskaram, udayam alpaharam tarvata mandulu vesukunnara?',
    meaning: 'Hello, did you take your medicines after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'నమస్కారం, ఉదయం ఎనిమిది గంటలు అయింది. మీరు బాగున్నారా?',
        transliteration: 'Namaskaram, udayam enimidhi gantalu ayindi. Meeru baagunnara?',
        english: 'Namaskaram, it is eight in the morning. Are you doing well?',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'ఉదయం అల్పాహారం తర్వాత మీ మందులు నీళ్లతో వేసుకున్నారా?',
        transliteration: 'Udayam alpaharam tarvata mee mandulu neellatho vesukunnara?',
        english: 'Did you take your medicines with water after morning breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'ఈరోజు ఆరోగ్యం ఎలా ఉంది? నేను కుటుంబ సభ్యులకు తెలియజేస్తాను.',
        transliteration: 'Eeroju arogyam ela undi? Nenu kutumba sabhyulaku teliyajestanu.',
        english: 'How is your health today? I will share this update with your family.',
      },
    ],
  },
  {
    id: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    scriptName: 'Devanagari (Balbodh)',
    sampleGlyph: 'म',
    bcp47: 'mr-IN',
    regionGroup: 'North & West',
    regionLabel: 'Maharashtra & Goa',
    honorifics: 'Aai · Baba · Aaji · Ajoba',
    mealCue: 'Sakalcha chaha & poha',
    culturalTouch:
      'Uses warm "Namaskar" and respectful "tumhi" phrasing suited to morning tea and breakfast routines.',
    accentColor: '#A95308',
    greeting: 'नमस्कार, तुम्ही नाश्त्यानंतर सकाळची गोळी घेतली का?',
    transliteration: 'Namaskar, tumhi nashtyanantar sakalchi goli ghetli ka?',
    meaning: 'Hello, did you take your morning tablet after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'नमस्कार, सकाळचे आठ वाजले आहेत. तुमची सकाळ आनंदात चालली आहे ना?',
        transliteration: 'Namaskar, sakalche aath vajle aahet. Tumchi sakal aanandat chaalli aahe na?',
        english: 'Namaskar, it is eight in the morning. Hope your morning is going peacefully.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'तुम्ही नाश्त्यानंतर सकाळची गोळी पाण्यासोबत घेतली का?',
        transliteration: 'Tumhi nashtyanantar sakalchi goli panyasobat ghetli ka?',
        english: 'Did you take your morning tablet with water after breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'आज तुम्हाला कसे वाटत आहे? मी घरच्यांना कळवतो. काळजी घ्या.',
        transliteration: 'Aaj tumhala kase vaatat aahe? Mi gharchyanna kalavto. Kaalji ghya.',
        english: 'How are you feeling today? I will inform the family at home. Take care.',
      },
    ],
  },
  {
    id: 'gu',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    scriptName: 'Gujarati',
    sampleGlyph: 'ગ',
    bcp47: 'gu-IN',
    regionGroup: 'North & West',
    regionLabel: 'Gujarat, Daman & Diu, and Dadra & Nagar Haveli',
    honorifics: 'Baa · Dada · Mummy · Pappa',
    mealCue: 'Savarno chaa & nasto',
    culturalTouch:
      'Brings gentle Gujarati hospitality with unhurried cadence and affectionate "tame" phrasing.',
    accentColor: '#D94E2A',
    greeting: 'નમસ્તે, તમે નાસ્તા પછી સવારની દવા લીધી?',
    transliteration: 'Namaste, tame nasta pachi savarni dava lidhi?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'નમસ્તે, સવારના આઠ વાગ્યા છે. આશા છે તમારી સવાર સરસ હશે.',
        transliteration: 'Namaste, savarna aath vagya chhe. Aasha chhe tamari savar saras hashe.',
        english: 'Namaste, it is eight in the morning. Hope your morning is going well.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'તમે નાસ્તા પછી પાણી સાથે સવારની દવા લીધી છે ને?',
        transliteration: 'Tame nasta pachi paani sathe savarni dava lidhi chhe ne?',
        english: 'Have you taken your morning medicine with water after breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'આજે તબિયત કેવી લાગે છે? હું પરિવારને જણાવી દઈશ. સાચવજો.',
        transliteration: 'Aaje tabiyat kevi lage chhe? Hu parivarne janavi daish. Sachavjo.',
        english: 'How does your health feel today? I will let the family know. Take care.',
      },
    ],
  },
  {
    id: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    scriptName: 'Kannada',
    sampleGlyph: 'ಕ',
    bcp47: 'kn-IN',
    regionGroup: 'South',
    regionLabel: 'Karnataka',
    honorifics: 'Amma · Appa · Ajji · Thatha',
    mealCue: 'Belagina thindi & kaapi',
    culturalTouch:
      'Uses warm "Namaskara" greeting and clear, gentle syllable pacing for comfortable listening.',
    accentColor: '#2669AE',
    greeting: 'ನಮಸ್ಕಾರ, ಬೆಳಗಿನ ತಿಂಡಿಯ ನಂತರ ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿರಾ?',
    transliteration: 'Namaskara, belagina thindiya nantara maatre tegedukondira?',
    meaning: 'Hello, did you take your tablet after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'ನಮಸ್ಕಾರ, ಬೆಳಗ್ಗೆ ಎಂಟು ಗಂಟೆಯಾಗಿದೆ. ನೀವು ಆರಾಮಾಗಿದ್ದೀರಾ?',
        transliteration: 'Namaskara, belagge entu ganteyagide. Neevu aaramagiddira?',
        english: 'Namaskara, it is eight in the morning. Are you feeling comfortable?',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'ಬೆಳಗಿನ ತಿಂಡಿಯ ನಂತರ ನೀರಿನ ಜೊತೆ ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿರಾ?',
        transliteration: 'Belagina thindiya nantara neerina jothe maatre tegedukondira?',
        english: 'Did you take your tablet with water after morning breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'ಇಂದು ಆರೋಗ್ಯ ಹೇಗಿದೆ? ಮನೆಯವರಿಗೆ ವಿಷಯ ತಿಳಿಸುತ್ತೇನೆ.',
        transliteration: 'Indu arogya hegide? Maneyavarige vishaya tilisuttene.',
        english: 'How is your health today? I will inform everyone at home.',
      },
    ],
  },
  {
    id: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    scriptName: 'Malayalam',
    sampleGlyph: 'മ',
    bcp47: 'ml-IN',
    regionGroup: 'South',
    regionLabel: 'Kerala & Lakshadweep',
    honorifics: 'Amma · Acha · Ammachi · Muthachan',
    mealCue: 'Prabhatha bhakshanam & chaya',
    culturalTouch:
      'Welcomes elders gently with "Namaskaram" and natural conversational Malayalam inflection.',
    accentColor: '#736405',
    greeting: 'നമസ്കാരം, പ്രഭാതഭക്ഷണത്തിന് ശേഷം രാവിലത്തെ മരുന്ന് കഴിച്ചോ?',
    transliteration: 'Namaskaram, prabhatabhakshanathinu shesham ravilathe marunnu kazhicho?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'നമസ്കാരം, രാവിലെ എട്ട് മണിയായി. സുഖമായിരിക്കുന്നുവല്ലോ അല്ലേ?',
        transliteration: 'Namaskaram, ravile ettu maniyayi. Sukhamayirikkunnuvallo alle?',
        english: 'Namaskaram, it is eight in the morning. Hope you are keeping well.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'രാവിലത്തെ ഭക്ഷണത്തിന് ശേഷം വെള്ളത്തോടൊപ്പം മരുന്ന് കഴിച്ചോ?',
        transliteration: 'Ravilathe bhakshanathinu shesham vellathodoppam marunnu kazhicho?',
        english: 'Did you take your medicine with water after morning breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'ഇന്ന് ആരോഗ്യം എങ്ങനെയുണ്ട്? വീട്ടുകാരെ വിവരം അറിയിക്കാം.',
        transliteration: 'Innu arogyam enganeyundu? Veettukare vivaram ariyikkam.',
        english: 'How are you feeling today? I will pass this update to your family.',
      },
    ],
  },
  {
    id: 'pa',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    scriptName: 'Gurmukhi',
    sampleGlyph: 'ਪ',
    bcp47: 'pa-IN',
    regionGroup: 'North & West',
    regionLabel: 'Punjab, Chandigarh & Northern Homes',
    honorifics: 'Beeji · Papa ji · Dadi · Nana',
    mealCue: 'Saver da naashta & cha',
    culturalTouch:
      'Opens warmly with "Sat Sri Akal" and loving "tusi" respect rooted in Punjabi family hospitality.',
    accentColor: '#A95308',
    greeting: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ, ਕੀ ਤੁਸੀਂ ਨਾਸ਼ਤੇ ਤੋਂ ਬਾਅਦ ਸਵੇਰ ਦੀ ਦਵਾਈ ਲੈ ਲਈ?',
    transliteration: 'Sat Sri Akal, ki tusi naashte ton baad saver di dawai lai lai?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਜੀ, ਸਵੇਰ ਦੇ ਅੱਠ ਵੱਜ ਗਏ ਹਨ। ਉਮੀਦ ਹੈ ਤੁਸੀਂ ਠੀਕ-ਠਾਕ ਹੋ।',
        transliteration: 'Sat Sri Akal ji, saver de aath vajj gaye han. Umeed hai tusi theek-thaak ho.',
        english: 'Sat Sri Akal ji, it is eight in the morning. Hope you are doing well.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'ਕੀ ਤੁਸੀਂ ਨਾਸ਼ਤੇ ਤੋਂ ਬਾਅਦ ਪਾਣੀ ਨਾਲ ਸਵੇਰ ਦੀ ਦਵਾਈ ਲੈ ਲਈ ਹੈ?',
        transliteration: 'Ki tusi naashte ton baad paani naal saver di dawai lai lai hai?',
        english: 'Have you taken your morning medicine with water after breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'ਅੱਜ ਤਬੀਅਤ ਕਿਵੇਂ ਲੱਗ ਰਹੀ ਹੈ? ਮੈਂ ਘਰ ਵਾਲਿਆਂ ਨੂੰ ਦੱਸ ਦੇਵਾਂਗਾ।',
        transliteration: 'Ajj tabiyat kiven lag rahi hai? Main ghar waleyan nu dass devanga.',
        english: 'How is your health feeling today? I will update everyone at home.',
      },
    ],
  },
  {
    id: 'od',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    scriptName: 'Odia',
    sampleGlyph: 'ଓ',
    bcp47: 'or-IN',
    regionGroup: 'East & Northeast',
    regionLabel: 'Odisha',
    honorifics: 'Bou · Bapa · Jejemaa · Jeje',
    mealCue: 'Sakala jalakhia & chaa',
    culturalTouch:
      'Preserves Odisha’s gentle "Namaskar" cadence and curved coastal script for calm voice check-ins.',
    accentColor: '#141413',
    greeting: 'ନମସ୍କାର, ଜଳଖିଆ ପରେ ସକାଳର ଔଷଧ ଖାଇଲେ କି?',
    transliteration: 'Namaskar, jalakhia pare sakalara aushadha khaile ki?',
    meaning: 'Hello, did you take your morning medicine after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'ନମସ୍କାର, ସକାଳ ଆଠଟା ବାଜିଲାଣି। ଆଶା କରେ ଆପଣ ଭଲରେ ଅଛନ୍ତି।',
        transliteration: 'Namaskar, sakala aathata bajilani. Aasha kare apana bhalare achhanti.',
        english: 'Namaskar, it is eight in the morning. Hope you are keeping well.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'ଜଳଖିଆ ପରେ ପାଣି ସହିତ ସକାଳର ଔଷଧ ଖାଇଲେ କି?',
        transliteration: 'Jalakhia pare paani sahita sakalara aushadha khaile ki?',
        english: 'Did you take your morning medicine with water after breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'ଆଜି ଦେହ କେମିତି ଲାଗୁଛି? ମୁଁ ପରିବାର ଲୋକଙ୍କୁ ଜଣାଇ ଦେବି।',
        transliteration: 'Aaji deha kemiti laguchhi? Mun paribara lokanku janai debi.',
        english: 'How are you feeling today? I will pass this along to your family.',
      },
    ],
  },
  {
    id: 'as',
    name: 'Assamese',
    nativeName: 'অসমীয়া',
    scriptName: 'Assamese (Eastern Nagari)',
    sampleGlyph: 'অ',
    bcp47: 'as-IN',
    regionGroup: 'East & Northeast',
    regionLabel: 'Assam & Brahmaputra Valley',
    honorifics: 'Aai · Deuta · Aita · Koka',
    mealCue: 'Ratipuwar jolpan & sah',
    culturalTouch:
      'Greets with courteous Assamese warmth ("Nomoskar") paired with morning tea and jalpan cues.',
    accentColor: '#B83E69',
    greeting: 'নমস্কাৰ, ৰাতিপুৱাৰ জলপানৰ পিছত দৰৱ খালে নেকি?',
    transliteration: 'Nomoskar, ratipuwar jolpanor pisot dorob khale neki?',
    meaning: 'Hello, did you take your medicine after breakfast?',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'নমস্কাৰ, ৰাতিপুৱা আঠ বাজিল। আশা কৰোঁ আপুনি কুশলে আছে।',
        transliteration: 'Nomoskar, ratipuwa aath bajil. Aasha koru apuni kuxole aase.',
        english: 'Nomoskar, it is eight in the morning. Hope you are keeping well.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'ৰাতিপুৱাৰ জলপানৰ পিছত পানীৰ লগত দৰৱ খালে নেকি?',
        transliteration: 'Ratipuwar jolpanor pisot panir logot dorob khale neki?',
        english: 'Did you take your medicine with water after morning breakfast?',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'আজি আপোনাৰ স্বাস্থ্য কেনেকুৱা লাগিছে? মই পৰিয়ালক জনাম।',
        transliteration: 'Aaji apunar swasthya kenekuwa lagise? Moi poriyalok jonam.',
        english: 'How is your health feeling today? I will update your family.',
      },
    ],
  },
  {
    id: 'en',
    name: 'English (India)',
    nativeName: 'English',
    scriptName: 'Latin · Indian cadence',
    sampleGlyph: 'Aa',
    bcp47: 'en-IN',
    regionGroup: 'Pan-India',
    regionLabel: 'All Indian states & bilingual homes',
    honorifics: 'Amma · Appa · Mom · Dad',
    mealCue: 'Morning tea & breakfast',
    culturalTouch:
      'Clear, unhurried Indian-English pacing using familiar family terms and simple meal timings.',
    accentColor: '#141413',
    greeting: 'Good morning. Did you take your morning medicine after breakfast?',
    transliteration: 'Warm, clear Indian-English pace tailored for older listeners.',
    meaning: 'Asks for confirmation and checks how they feel today.',
    callPhases: [
      {
        id: 'greeting',
        step: '01',
        label: 'Warm greeting',
        native: 'Good morning, Amma. It is 8:00 AM. Hope you slept peacefully last night.',
        transliteration: 'Slow, warm cadence with brief natural pauses.',
        english: 'Friendly opening so there is never an abrupt robotic start.',
      },
      {
        id: 'medicine',
        step: '02',
        label: 'Medicine & meal cue',
        native: 'Did you get a chance to take your morning tablet with water after breakfast?',
        transliteration: 'Names the exact tablet and meal timing from the schedule.',
        english: 'Records Taken or Not taken without requiring keypad menus.',
      },
      {
        id: 'wellness',
        step: '03',
        label: 'Wellness & family note',
        native: 'How are you feeling today? I will let the family know. Have a peaceful day.',
        transliteration: 'Captures plain-language comfort or fatigue notes for relatives.',
        english: 'Keeps family informed on when a personal phone call helps.',
      },
    ],
  },
];
