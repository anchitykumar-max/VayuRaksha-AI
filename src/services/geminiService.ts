import { getCityById } from '../data/citiesAndPresets';
import type {
  AirQualityReading,
  HouseholdProfile,
  ImpactExplainer,
  IndoorAirHack,
  Language,
  RoutineSwap,
  RwaActionKit,
  VayuAdviceResponse,
} from '../types/airQuality';
import {
  calculateCigaretteEquivalent,
  calculateEffectiveIndoorPm25,
  calculateRoutineSwaps,
  getAQICategory,
} from '../utils/impactCalculator';
import { RateLimiter, sanitizeText, validateHouseholdProfile } from '../utils/security';

const adviceRateLimiter = new RateLimiter(8, 60_000);
const API_TIMEOUT_MS = 18_000;

function buildPrecautions(
  profile: HouseholdProfile,
  reading: AirQualityReading,
  language: Language
): string[] {
  const isHi = language === 'hi';
  const list: string[] = [];

  if (reading.indianAqi >= 301) {
    list.push(
      isHi
        ? 'सुबह 5:30 से 10:30 और शाम 6:00 के बाद सभी बाहरी व्यायाम व मॉर्निंग वॉक तुरंत बंद करें।'
        : 'Halt all outdoor walks and strenuous exercise between 5:30–10:30 AM and after 6:00 PM when ground inversion traps smog.'
    );
  } else {
    list.push(
      isHi
        ? 'बाहर निकलते समय NIOSH/BIS प्रमाणित N95 या FFP2 मास्क पहनें; कपड़े या सर्जिकल मास्क PM2.5 नहीं रोकते।'
        : 'Wear a snug BIS/NIOSH-certified N95 or FFP2 mask outdoors; cloth and surgical masks fail to filter PM2.5.'
    );
  }

  if (profile.vulnerableGroups.includes('infants')) {
    list.push(
      isHi
        ? 'शिशुओं (0–3 वर्ष) को पूरी तरह घर के भीतर सबसे कम वेंटिलेटेड कमरे में रखें; छोटे बच्चों को मास्क न पहनाएं।'
        : 'Keep infants (0–3 yrs) strictly inside the best-sealed room; never place tight N95 masks on toddlers under 2 years.'
    );
  }

  if (profile.vulnerableGroups.includes('elderly')) {
    list.push(
      isHi
        ? 'बुजुर्ग सदस्यों का रक्तचाप व SpO2 (ऑक्सीजन स्तर) नियमित जांचें; हल्की सीने की जकड़न पर डॉक्टर से संपर्क करें।'
        : 'Monitor blood pressure and SpO2 daily for elderly members; PM2.5 spikes increase cardiac and hypertensive strain.'
    );
  }

  if (profile.vulnerableGroups.includes('asthma_copd')) {
    list.push(
      isHi
        ? 'अस्थमा/COPD मरीजों के लिए रिलीवर इन्हेलर (Salbutamol) और स्पेसर हमेशा हाथ में रखें; गुनगुने पानी से भाप लें।'
        : 'Keep rescue reliever inhalers and spacers immediately accessible; follow your pulmonologist action plan at AQI > 250.'
    );
  }

  if (profile.vulnerableGroups.includes('pregnant')) {
    list.push(
      isHi
        ? 'गर्भवती महिलाएं भारी ट्रैफिक वाले चौराहों व रसोई के धुएँ से दूर रहें और पर्याप्त पानी व एंटीऑक्सीडेंट युक्त आहार लें।'
        : 'Pregnant women should avoid road corridors and kitchen smoke; stay hydrated and prioritize Vitamin C/E rich meals.'
    );
  }

  if (profile.vulnerableGroups.includes('school_kids')) {
    list.push(
      isHi
        ? 'स्कूल जाने वाले बच्चों की सुबह की आउटडोर स्पोर्ट्स/असेंबली को इनडोर हॉल में शिफ्ट करने का अनुरोध करें।'
        : 'Request schools to shift early morning assemblies and outdoor sports indoors whenever local AQI exceeds 250.'
    );
  }

  if (list.length < 3) {
    list.push(
      isHi
        ? 'बाहर से आने के बाद चेहरे और नाक को गुनगुने सलाइन जल से धोएं ताकि जमा PM2.5 कण हट सकें।'
        : 'Rinse face and nasal passages with gentle saline water after outdoor commutes to clear trapped particulate matter.'
    );
  }

  return list.slice(0, 4);
}

function buildIndoorHacks(profile: HouseholdProfile, language: Language): IndoorAirHack[] {
  const isHi = language === 'hi';
  const hacks: IndoorAirHack[] = [];

  if (profile.purifierStatus === 'none') {
    hacks.push({
      id: 'hack-wet-seal',
      title: isHi ? 'गीले तौलिये से दरवाज़े की सीलिंग व क्रॉस-ड्राफ्ट रोकथाम' : 'Damp Towel Door Sealing & Zero-Cost Draft Blocking',
      actionSteps: isHi
        ? 'मुख्य दरवाज़े और बालकनी स्लाइडर के निचले हिस्से में हल्का गीला तौलिया या फोम स्ट्रिप लगाएं। एक कमरे को "क्लीन रूम" बनाएं।'
        : 'Press rolled damp cotton towels or ₹150 EVA foam tape along main door and balcony gaps to create one sealed sleeping room.',
      costEstimate: isHi ? '₹0 – ₹150' : '₹0 – ₹150',
      whyItWorks: isHi
        ? 'प्यूरीफायर न होने पर बाहरी स्मॉग का 60% हिस्सा दरवाज़ों की दरारों से आता है; सीलिंग से इनडोर PM2.5 35% तक घटता है।'
        : 'Without a HEPA unit, up to 60% of indoor smog enters via frame leaks; sealing cuts infiltration by up to 35%.',
    });

    hacks.push({
      id: 'hack-diy-cr-box',
      title: isHi ? 'कम खर्च वाला DIY फैन + HEPA/MERV-13 फ़िल्टर बॉक्स' : 'Budget DIY Table Fan + Replacement HEPA Filter',
      actionSteps: isHi
        ? '₹1,200 के रिप्लेसमेंट HEPA कार्ट्रिज को साधारण टेबल/बॉक्स फैन के पिछले हिस्से में टेप से फिट कर रात में बेडरूम में चलाएं।'
        : 'Tape a standard ₹1,200 replacement HEPA cartridge onto the intake side of an existing box/table fan for bedroom filtration.',
      costEstimate: isHi ? '₹1,200 एकमुश्त' : '₹1,200 one-time',
      whyItWorks: isHi
        ? 'महंगे प्यूरीफायर का 80% काम केवल फ़िल्टर और पंखे से होता है, जो 1 घंटे में कमरे का PM2.5 आधा कर देता है।'
        : 'Delivers CADR comparable to mid-range purifiers at a fifth of the price, halving bedroom PM2.5 within 60 minutes.',
    });
  } else if (profile.purifierStatus === 'budget_diy') {
    hacks.push({
      id: 'hack-diy-placement',
      title: isHi ? 'DIY प्यूरीफायर की सही स्थिति और फ़िल्टर रखरखाव' : 'Optimize DIY Purifier Placement & Pre-Filter Cleaning',
      actionSteps: isHi
        ? 'फ़िल्टर को बिस्तर के स्तर पर दीवार से 1 फुट दूर रखें, खिड़की बंद रखें और हर 7 दिन में बाहरी जाली को वैक्यूम या ब्रश से साफ करें।'
        : 'Place the unit 30 cm off walls at bed height with doors shut, and lightly vacuum the outer pre-filter mesh every 7 days.',
      costEstimate: isHi ? '₹0' : '₹0',
      whyItWorks: isHi
        ? 'बंद कमरे में सही एयरफ़्लो से DIY फ़िल्टर की दक्षता 45% तक बढ़ जाती है और फ़िल्टर लंबा चलता है।'
        : 'Unobstructed airflow in a sealed room boosts DIY particulate capture efficiency by up to 45%.',
    });
  } else {
    hacks.push({
      id: 'hack-hepa-schedule',
      title: isHi ? 'HEPA प्यूरीफायर का 24x7 लो-स्पीड + तड़के के समय टर्बो मोड' : 'Continuous Low-Speed HEPA Mode + Cooking Turbo Boost',
      actionSteps: isHi
        ? 'प्यूरीफायर को बार-बार बंद न करें; सोते समय स्लीप/मीडियम मोड चलाएं और रसोई में तड़का लगाते समय 20 मिनट टर्बो मोड पर रखें।'
        : 'Keep HEPA running continuously on medium/sleep mode instead of cycling off; trigger Turbo for 20 minutes during cooking.',
      costEstimate: isHi ? '₹0 अतिरिक्त' : '₹0 extra',
      whyItWorks: isHi
        ? 'HEPA फ़िल्टर लगातार चलने से PM2.5 35 µg/m³ से नीचे स्थिर रहता है और बिजली खपत केवल 25–35W होती है।'
        : 'Continuous low-wattage filtration prevents baseline PM2.5 creep while drawing only ~25–35W.',
    });
  }

  hacks.push({
    id: 'hack-wet-mop-exhaust',
    title: isHi ? 'गीला पोंछा + रसोई एग्जॉस्ट टाइमिंग नियम' : 'Wet Mopping & Strategic Kitchen Exhaust Timing',
    actionSteps: isHi
      ? 'सूखी झाड़ू पूरी तरह बंद करें; सुबह-शाम गीला पोंछा लगाएं। गैस जलाने से 2 मिनट पहले एग्जॉस्ट चलाएं और खाना पकने के 10 मिनट बाद बंद करें।'
      : 'Replace dry brooms with damp mopping twice daily. Switch on kitchen exhaust 2 minutes before lighting the stove and keep it on 10 minutes after.',
    costEstimate: isHi ? '₹0' : '₹0',
    whyItWorks: isHi
      ? 'फर्श की धूल दोबारा हवा में नहीं उड़ती और रसोई में बनने वाली NO2 गैस लिविंग रूम तक नहीं फैलती।'
      : 'Prevents dust resuspension and evacuates combustion NO2 and cooking aerosols before they drift into bedrooms.',
  });

  hacks.push({
    id: 'hack-nasa-plants',
    title: isHi ? 'NASA अनुशंसित इनडोर पौधे + दोपहर 1–4 बजे वेंटिलेशन' : 'NASA-Recommended Indoor Plants + 1–4 PM Ventilation Rule',
    actionSteps: isHi
      ? 'लिविंग रूम में एरेका पाम (Areca Palm) और बेडरूम में स्नेक प्लांट (Snake Plant) रखें। खिड़कियां केवल दोपहर 1:30 से 3:30 बजे के बीच 20 मिनट खोलें।'
      : 'Keep Areca Palm in living spaces and Snake Plant (Sansevieria) in bedrooms for VOC support; open windows strictly 1:30–3:30 PM for 20 minutes.',
    costEstimate: isHi ? '₹250 – ₹500 (एक बार)' : '₹250 – ₹500 (one-time)',
    whyItWorks: isHi
      ? 'दोपहर में सूर्य की गर्मी से स्मॉग परत ऊपर उठती है, जिससे CO2 बाहर निकलती है और पौधे कमरे की नमी व VOC संतुलित करते हैं।'
      : 'Midday thermal mixing clears trapped indoor CO2 with the lowest outdoor PM2.5 penalty while plants buffer indoor VOCs and humidity.',
  });

  return hacks.slice(0, 4);
}

function buildImpactExplainers(
  profile: HouseholdProfile,
  swaps: readonly RoutineSwap[],
  language: Language
): ImpactExplainer[] {
  const isHi = language === 'hi';
  return [
    {
      id: 'exp-1',
      choiceTitle: swaps[0]?.title ?? (isHi ? 'स्वच्छ दैनिक आवागमन' : 'Cleaner Daily Commute'),
      lungHealthEffect: isHi
        ? 'ट्रैफिक कॉरिडोर से हटने पर NO2 और ब्लैक कार्बन का श्वास में जाना घटता है, जिससे श्वासनली की सूजन व अस्थमा ट्रिगर कम होते हैं।'
        : 'Avoiding dense traffic corridors lowers inhaled NO2 and black carbon, directly reducing airway oxidative stress and bronchial hyper-responsiveness.',
      neighborhoodEmissionEffect: isHi
        ? 'सोलो वाहन कम होने से सुबह के थर्मल इनवर्जन के दौरान सड़क स्तर पर टेलपाइप PM2.5 और ग्राउंड-लेवल ओज़ोन का निर्माण रुकता है।'
        : 'Removing solo tailpipe emissions during morning winter inversions prevents localized street-canyon accumulation of ultrafine particles.',
    },
    {
      id: 'exp-2',
      choiceTitle: swaps[1]?.title ?? (isHi ? 'धुआँ-मुक्त घरेलू वातावरण' : 'Zero-Smoke Indoor Routine'),
      lungHealthEffect: isHi
        ? 'अगरबत्ती, तेल के धुएँ और सूखी धूल को खत्म करने से 2.5 माइक्रोन से छोटे कण फेफड़ों के एल्वियोली व रक्तप्रवाह में नहीं पहुंचते।'
        : 'Eliminating indoor incense, cooking plumes, and resuspended dust stops sub-2.5 µm particulates from penetrating deep lung alveoli and entering the bloodstream.',
      neighborhoodEmissionEffect: isHi
        ? 'स्वच्छ इलेक्ट्रिक उपकरणों व कम LPG उपयोग से आवासीय कॉलोनियों के भीतर जमा होने वाला घरेलू धुआँ व कार्बन फुटप्रिंट घटता है।'
        : 'Lower residential combustion reduces cross-apartment smoke drift and cuts household greenhouse gas emissions.',
    },
    {
      id: 'exp-3',
      choiceTitle:
        profile.energyWasteHabits.includes('leaf_waste_burning')
          ? isHi
            ? 'खुले में पत्ते व कचरा जलाने पर पूर्ण रोक'
            : 'Halting Open Leaf & Waste Burning'
          : swaps[2]?.title ?? (isHi ? 'समुदाय ऊर्जा व सीलिंग उपाय' : 'Community Energy & Draft Controls'),
      lungHealthEffect: isHi
        ? 'बायोमास व प्लास्टिक के धुएँ में पॉलीसाइक्लिक एरोमैटिक हाइड्रोकार्बन (PAHs) होते हैं; इसे रोकने से बच्चों व बुजुर्गों में खांसी व घरघराहट तुरंत घटती है।'
        : 'Biomass and plastic smoke carries carcinogenic PAHs and dioxins; eliminating night bonfires prevents acute nighttime wheezing in children and seniors.',
      neighborhoodEmissionEffect: isHi
        ? 'एक भी सोसाइटी में खुले अलाव बंद होने से 500 मीटर के दायरे में रात के समय PM2.5 स्पाइक 30–50% तक कम हो सकता है।'
        : 'Stopping open night fires across a single housing society can cut hyper-local nighttime PM2.5 spikes by 30–50% within a 500-meter radius.',
    },
  ];
}

function buildRwaActionKit(
  profile: HouseholdProfile,
  reading: AirQualityReading
): RwaActionKit {
  const station = getCityById(profile.cityId);
  const society = sanitizeText(profile.societyName, 80) || `${station.nameEn} Residents Welfare Association`;
  const societyHi = sanitizeText(profile.societyName, 80) || `${station.nameHi} आरडब्ल्यूए (RWA)`;

  const whatsappNoticeEn = `*URGENT CLEAN AIR ADVISORY — ${society}*

Dear Residents,
Local air quality has reached *AQI ${reading.indianAqi} (PM2.5: ${reading.pm25} µg/m³)*. To protect our children and senior citizens during winter smog, the RWA requests immediate support on 3 steps starting tonight:

1. *Zero Leaf / Garbage Burning:* Security guards and housekeeping staff must strictly stop burning dry leaves or waste at night. The RWA is providing electric room warmers and insulated jackets at guard posts, and dry leaves will be moved to the society compost pit.
2. *Office & School Carpooling:* Please share your daily route on the Society Carpool thread (Metro feeder & Cyber Hub / Noida / Central Delhi corridors) to cut solo car trips by 50%.
3. *No Dry Sweeping & Covered Construction:* Housekeeping will shift to damp sweeping/water sprinkling in common areas, and any repair material must remain covered.

Please report any open waste burning immediately to the Society Maintenance Desk or CPCB Sameer App / Green Delhi Helpline.

Together for breathable air,
Management Committee, ${society}`;

  const whatsappNoticeHi = `*आवश्यक स्वच्छ वायु सूचना — ${societyHi}*

प्रिय निवासियों,
हमारे क्षेत्र में वायु गुणवत्ता *AQI ${reading.indianAqi} (PM2.5: ${reading.pm25} µg/m³)* तक पहुँच गई है। सर्दियों के स्मॉग में बच्चों व बुजुर्गों की सुरक्षा के लिए RWA आज रात से इन 3 कदमों में आपका सहयोग चाहता है:

1. *सूखे पत्ते व कचरा जलाने पर पूर्ण रोक:* सुरक्षा गार्ड और सफाई कर्मचारी रात में किसी भी प्रकार के पत्ते या कचरे का अलाव नहीं जलाएंगे। गार्ड पोस्ट पर इलेक्ट्रिक हीटर और गर्म जैकेट उपलब्ध कराए जा रहे हैं, तथा सूखे पत्ते कम्पोस्ट पिट में डाले जाएंगे।
2. *ऑफिस व स्कूल कारपूलिंग:* कृपया अपने दैनिक रूट की जानकारी सोसाइटी कारपूल ग्रुप में साझा करें ताकि सोलो कार यात्राएं आधी हो सकें और मेट्रो फीडर का उपयोग बढ़े।
3. *सूखी झाड़ू पर रोक व पानी का छिड़काव:* कॉमन एरिया में सूखी झाड़ू के बजाय गीली सफाई की जाएगी और निर्माण सामग्री को ढककर रखा जाएगा।

कहीं भी कचरा जलता दिखे तो तुरंत मेंटेनेंस ऑफिस या CPCB समीर ऐप (Sameer App) पर सूचित करें।

स्वच्छ हवा के लिए एकजुट,
प्रबंधन समिति, ${societyHi}`;

  return {
    societyHeading: society,
    whatsappNoticeEn,
    whatsappNoticeHi,
    actionChecklist: [
      'Provide electric warmers & woollen gear to night security guards so biomass bonfires stop immediately.',
      'Convert one corner of the society park into a wire-mesh dry leaf composting bin.',
      'Launch a pinned WhatsApp Carpool & Metro-Shuttle thread for morning office/school commutes.',
      'Switch society housekeeping from dry sweeping to water-misted sweeping between 12 PM – 3 PM.',
    ],
  };
}

/**
 * Deterministic rule-based smart recommendation engine that guarantees full
 * functionality offline, during tests, or when the AI endpoint is rate-limited.
 */
export function buildDeterministicAdvice(
  rawProfile: HouseholdProfile,
  reading: AirQualityReading,
  language: Language
): VayuAdviceResponse {
  const profile = validateHouseholdProfile(rawProfile);
  const category = getAQICategory(reading.indianAqi);
  const effectiveIndoorPm25 = calculateEffectiveIndoorPm25(reading.pm25, profile);
  const cigarettesEquivalent = calculateCigaretteEquivalent(reading.pm25, 1);
  const routineSwaps = calculateRoutineSwaps(profile, reading, language);
  const indoorHacks = buildIndoorHacks(profile, language);
  const impactExplainers = buildImpactExplainers(profile, routineSwaps, language);
  const rwaActionKit = buildRwaActionKit(profile, reading);

  const isHi = language === 'hi';
  const cityLabel = isHi ? reading.cityNameHi : reading.cityNameEn;

  const headline = isHi
    ? `${cityLabel} में AQI ${reading.indianAqi} (${category.labelHi}) — बाहरी हवा में सांस लेना रोज़ाना ~${cigarettesEquivalent} सिगरेट के बराबर है।`
    : `${cityLabel} is at AQI ${reading.indianAqi} (${category.labelEn}) — ambient PM2.5 exposure equals ~${cigarettesEquivalent} cigarettes/day.`;

  const safeWindowAdvice = isHi
    ? reading.indianAqi >= 350
      ? 'आज गंभीर स्तर है: खिड़कियां बंद रखें; केवल दोपहर 2:00–3:00 बजे के बीच 10–15 मिनट हल्का क्रॉस-वेंटिलेशन करें।'
      : 'दोपहर 1:30 से 3:30 बजे के बीच हवा सबसे कम प्रदूषित रहती है — जरूरी बाहर के काम और संक्षिप्त वेंटिलेशन इसी समय करें।'
    : reading.indianAqi >= 350
      ? 'Severe inversion alert: keep windows sealed; limit brief cross-ventilation to 10–15 minutes around 2:00–3:00 PM only.'
      : 'Midday 1:30–3:30 PM offers the highest atmospheric mixing height—schedule essential errands and brief airing then.';

  return {
    healthAlert: {
      riskLevelLabel: isHi ? category.labelHi : category.labelEn,
      headline,
      urgentPrecautions: buildPrecautions(profile, reading, language),
      safeWindowAdvice,
      cigarettesEquivalent,
      effectiveIndoorPm25,
    },
    routineSwaps,
    indoorHacks,
    impactExplainers,
    rwaActionKit,
    generatedBy: 'deterministic',
    language,
    generatedAt: new Date().toISOString(),
  };
}

function isValidAdvicePayload(data: unknown): data is Omit<VayuAdviceResponse, 'generatedBy' | 'language' | 'generatedAt'> {
  if (!data || typeof data !== 'object') {
    return false;
  }
  const obj = data as Partial<VayuAdviceResponse>;
  return (
    Boolean(obj.healthAlert && Array.isArray(obj.healthAlert.urgentPrecautions)) &&
    Array.isArray(obj.routineSwaps) &&
    obj.routineSwaps.length > 0 &&
    Array.isArray(obj.indoorHacks) &&
    obj.indoorHacks.length > 0 &&
    Array.isArray(obj.impactExplainers) &&
    obj.impactExplainers.length > 0 &&
    Boolean(obj.rwaActionKit && typeof obj.rwaActionKit.whatsappNoticeEn === 'string')
  );
}

/**
 * Requests structured personalized guidance from the server-side Gemini 2.5 Flash
 * route (/api/advice), seamlessly falling back to the deterministic engine if
 * unavailable, offline, or rate-limited.
 */
export async function generateVayuAdvice(
  rawProfile: HouseholdProfile,
  reading: AirQualityReading,
  language: Language
): Promise<VayuAdviceResponse> {
  const cleanProfile = validateHouseholdProfile(rawProfile);
  const deterministicBaseline = buildDeterministicAdvice(cleanProfile, reading, language);

  if (!adviceRateLimiter.recordCall()) {
    return deterministicBaseline;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const response = await fetch('/api/advice', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        profile: cleanProfile,
        reading,
        language,
        baselineMetrics: {
          cigarettesEquivalent: deterministicBaseline.healthAlert.cigarettesEquivalent,
          effectiveIndoorPm25: deterministicBaseline.healthAlert.effectiveIndoorPm25,
          swaps: deterministicBaseline.routineSwaps,
        },
      }),
    });

    if (!response.ok) {
      return deterministicBaseline;
    }

    const payload = (await response.json()) as { advice?: unknown };
    if (!isValidAdvicePayload(payload.advice)) {
      return deterministicBaseline;
    }

    return {
      healthAlert: {
        riskLevelLabel: sanitizeText(payload.advice.healthAlert.riskLevelLabel, 40) || deterministicBaseline.healthAlert.riskLevelLabel,
        headline: sanitizeText(payload.advice.healthAlert.headline, 240) || deterministicBaseline.healthAlert.headline,
        urgentPrecautions: payload.advice.healthAlert.urgentPrecautions
          .map((item) => sanitizeText(item, 240))
          .filter(Boolean)
          .slice(0, 4),
        safeWindowAdvice: sanitizeText(payload.advice.healthAlert.safeWindowAdvice, 240) || deterministicBaseline.healthAlert.safeWindowAdvice,
        cigarettesEquivalent: deterministicBaseline.healthAlert.cigarettesEquivalent,
        effectiveIndoorPm25: deterministicBaseline.healthAlert.effectiveIndoorPm25,
      },
      routineSwaps: payload.advice.routineSwaps.slice(0, 3).map((swap, idx) => {
        const base = deterministicBaseline.routineSwaps[idx] ?? deterministicBaseline.routineSwaps[0];
        return {
          id: `ai-swap-${idx + 1}`,
          title: sanitizeText(swap.title, 120) || base.title,
          currentHabit: sanitizeText(swap.currentHabit, 160) || base.currentHabit,
          proposedSwap: sanitizeText(swap.proposedSwap, 180) || base.proposedSwap,
          co2SavedGramsPerDay: Number.isFinite(swap.co2SavedGramsPerDay) && swap.co2SavedGramsPerDay > 0
            ? Math.round(swap.co2SavedGramsPerDay)
            : base.co2SavedGramsPerDay,
          pm25AvoidedUgPerM3: Number.isFinite(swap.pm25AvoidedUgPerM3) && swap.pm25AvoidedUgPerM3 > 0
            ? Math.round(swap.pm25AvoidedUgPerM3)
            : base.pm25AvoidedUgPerM3,
          monthlyMoneySavedInr: Number.isFinite(swap.monthlyMoneySavedInr) && swap.monthlyMoneySavedInr >= 0
            ? Math.round(swap.monthlyMoneySavedInr)
            : base.monthlyMoneySavedInr,
          impactNote: sanitizeText(swap.impactNote, 200) || base.impactNote,
        };
      }),
      indoorHacks: payload.advice.indoorHacks.slice(0, 4).map((hack, idx) => ({
        id: `ai-hack-${idx + 1}`,
        title: sanitizeText(hack.title, 120),
        actionSteps: sanitizeText(hack.actionSteps, 280),
        costEstimate: sanitizeText(hack.costEstimate, 40) || '₹0',
        whyItWorks: sanitizeText(hack.whyItWorks, 240),
      })),
      impactExplainers: payload.advice.impactExplainers.slice(0, 3).map((exp, idx) => ({
        id: `ai-exp-${idx + 1}`,
        choiceTitle: sanitizeText(exp.choiceTitle, 120),
        lungHealthEffect: sanitizeText(exp.lungHealthEffect, 280),
        neighborhoodEmissionEffect: sanitizeText(exp.neighborhoodEmissionEffect, 280),
      })),
      rwaActionKit: {
        societyHeading: sanitizeText(payload.advice.rwaActionKit.societyHeading, 100) || deterministicBaseline.rwaActionKit.societyHeading,
        whatsappNoticeEn: payload.advice.rwaActionKit.whatsappNoticeEn
          ? payload.advice.rwaActionKit.whatsappNoticeEn.replace(/<[^>]*>/g, '').slice(0, 1800)
          : deterministicBaseline.rwaActionKit.whatsappNoticeEn,
        whatsappNoticeHi: payload.advice.rwaActionKit.whatsappNoticeHi
          ? payload.advice.rwaActionKit.whatsappNoticeHi.replace(/<[^>]*>/g, '').slice(0, 1800)
          : deterministicBaseline.rwaActionKit.whatsappNoticeHi,
        actionChecklist: Array.isArray(payload.advice.rwaActionKit.actionChecklist) && payload.advice.rwaActionKit.actionChecklist.length > 0
          ? payload.advice.rwaActionKit.actionChecklist.map((c) => sanitizeText(c, 180)).filter(Boolean).slice(0, 5)
          : deterministicBaseline.rwaActionKit.actionChecklist,
      },
      generatedBy: 'gemini',
      language,
      generatedAt: new Date().toISOString(),
    };
  } catch {
    return deterministicBaseline;
  } finally {
    clearTimeout(timeoutId);
  }
}
