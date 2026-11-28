import type {
  AQICategoryMeta,
  AirQualityReading,
  HouseholdProfile,
  ImpactTotals,
  Language,
  RoutineSwap,
} from '../types/airQuality';

interface Breakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

// Official Indian CPCB National Air Quality Index (NAQI) 24-hour breakpoints
const PM25_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
  { cLow: 30, cHigh: 60, iLow: 51, iHigh: 100 },
  { cLow: 60, cHigh: 90, iLow: 101, iHigh: 200 },
  { cLow: 90, cHigh: 120, iLow: 201, iHigh: 300 },
  { cLow: 120, cHigh: 250, iLow: 301, iHigh: 400 },
  { cLow: 250, cHigh: 500, iLow: 401, iHigh: 500 },
];

const PM10_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 100, cHigh: 250, iLow: 101, iHigh: 200 },
  { cLow: 250, cHigh: 350, iLow: 201, iHigh: 300 },
  { cLow: 350, cHigh: 430, iLow: 301, iHigh: 400 },
  { cLow: 430, cHigh: 700, iLow: 401, iHigh: 500 },
];

const NO2_BREAKPOINTS: readonly Breakpoint[] = [
  { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
  { cLow: 40, cHigh: 80, iLow: 51, iHigh: 100 },
  { cLow: 80, cHigh: 180, iLow: 101, iHigh: 200 },
  { cLow: 180, cHigh: 280, iLow: 201, iHigh: 300 },
  { cLow: 280, cHigh: 400, iLow: 301, iHigh: 400 },
  { cLow: 400, cHigh: 800, iLow: 401, iHigh: 500 },
];

function clampNonNegative(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return value;
}

function computeSubIndex(concentration: number, table: readonly Breakpoint[]): number {
  const safeVal = clampNonNegative(concentration);
  if (safeVal === 0) {
    return 0;
  }
  for (const bp of table) {
    if (safeVal <= bp.cHigh) {
      const ratio = (safeVal - bp.cLow) / Math.max(1, bp.cHigh - bp.cLow);
      return Math.round(bp.iLow + ratio * (bp.iHigh - bp.iLow));
    }
  }
  return 500;
}

/**
 * Computes the Indian CPCB National AQI (0–500) from PM2.5, PM10, and NO2 (µg/m³).
 */
export function calculateIndianAQI(pm25: number, pm10: number, no2: number): number {
  const pm25Index = computeSubIndex(pm25, PM25_BREAKPOINTS);
  const pm10Index = computeSubIndex(pm10, PM10_BREAKPOINTS);
  const no2Index = computeSubIndex(no2, NO2_BREAKPOINTS);
  return Math.min(500, Math.max(pm25Index, pm10Index, no2Index));
}

/**
 * Maps an Indian AQI value (0–500) to accessible semantic category metadata.
 */
export function getAQICategory(indianAqi: number): AQICategoryMeta {
  const safeAqi = clampNonNegative(indianAqi);
  if (safeAqi <= 50) {
    return {
      severity: 'good',
      labelEn: 'Good',
      labelHi: 'अच्छा',
      textClass: 'text-emerald-800',
      borderClass: 'border-emerald-200',
      surfaceClass: 'bg-emerald-50',
      barColorHex: '#15803d',
    };
  }
  if (safeAqi <= 100) {
    return {
      severity: 'satisfactory',
      labelEn: 'Satisfactory',
      labelHi: 'संतोषजनक',
      textClass: 'text-lime-800',
      borderClass: 'border-lime-200',
      surfaceClass: 'bg-lime-50',
      barColorHex: '#4d7c0f',
    };
  }
  if (safeAqi <= 200) {
    return {
      severity: 'moderate',
      labelEn: 'Moderate',
      labelHi: 'मध्यम',
      textClass: 'text-amber-800',
      borderClass: 'border-amber-200',
      surfaceClass: 'bg-amber-50',
      barColorHex: '#a16207',
    };
  }
  if (safeAqi <= 300) {
    return {
      severity: 'poor',
      labelEn: 'Poor',
      labelHi: 'खराब',
      textClass: 'text-orange-800',
      borderClass: 'border-orange-200',
      surfaceClass: 'bg-orange-50',
      barColorHex: '#c2410c',
    };
  }
  if (safeAqi <= 400) {
    return {
      severity: 'very_poor',
      labelEn: 'Very Poor',
      labelHi: 'बहुत खराब',
      textClass: 'text-red-800',
      borderClass: 'border-red-200',
      surfaceClass: 'bg-red-50',
      barColorHex: '#b91c1c',
    };
  }
  return {
    severity: 'severe',
    labelEn: 'Severe',
    labelHi: 'गंभीर',
    textClass: 'text-rose-950',
    borderClass: 'border-rose-300',
    surfaceClass: 'bg-rose-50',
    barColorHex: '#881337',
  };
}

/**
 * Berkeley Earth PM2.5 cigarette equivalence: ~22 µg/m³ of PM2.5 for 24h ≈ 1 cigarette.
 */
export function calculateCigaretteEquivalent(pm25: number, exposureMultiplier = 1): number {
  const safePm = clampNonNegative(pm25);
  const safeMult = clampNonNegative(exposureMultiplier);
  if (safePm === 0 || safeMult === 0) {
    return 0;
  }
  return Math.round(((safePm * safeMult) / 22) * 10) / 10;
}

/**
 * Estimates indoor PM2.5 penetration and internal emission multiplier based on household profile.
 */
export function calculateIndoorExposureMultiplier(profile: HouseholdProfile): number {
  let base =
    profile.purifierStatus === 'hepa'
      ? 0.35
      : profile.purifierStatus === 'budget_diy'
        ? 0.62
        : 0.9;

  if (profile.indoorHabits.includes('agarbatti_dhoop')) {
    base += 0.14;
  }
  if (profile.indoorHabits.includes('gas_no_chimney')) {
    base += 0.12;
  }
  if (profile.indoorHabits.includes('dry_sweeping')) {
    base += 0.08;
  }
  if (profile.indoorHabits.includes('peak_ventilation')) {
    base += 0.1;
  }

  return Math.min(1.45, Math.round(base * 100) / 100);
}

/**
 * Estimates effective indoor PM2.5 concentration (µg/m³).
 */
export function calculateEffectiveIndoorPm25(
  outdoorPm25: number,
  profile: HouseholdProfile
): number {
  const safeOutdoor = clampNonNegative(outdoorPm25);
  const mult = calculateIndoorExposureMultiplier(profile);
  return Math.round(safeOutdoor * mult * 10) / 10;
}

/**
 * Deterministically computes 3 tailored low-emission routine swaps with exact
 * CO2 saved (grams/day), PM2.5 avoided (µg/m³), and monthly INR saved.
 */
export function calculateRoutineSwaps(
  profile: HouseholdProfile,
  reading: AirQualityReading,
  language: Language
): RoutineSwap[] {
  const commuteKm = clampNonNegative(profile.dailyCommuteKm);
  const effectiveKm = commuteKm > 0 ? commuteKm : 16;
  const outdoorPm = clampNonNegative(reading.pm25);
  const isHi = language === 'hi';

  // Swap 1: Commute optimization
  let swap1: RoutineSwap;
  if (profile.commuteMode === 'petrol_diesel_car') {
    // Avg Indian petrol/diesel car ~165g CO2/km vs Metro/EV ~32g CO2/km => 133g/km saved
    const co2Grams = Math.round(effectiveKm * 133);
    // Fuel + parking ~₹9.5/km vs Metro ~₹2.5/km across 22 workdays
    const moneySaved = Math.round(effectiveKm * 7 * 22);
    const pmAvoided = Math.round(Math.min(85, 18 + outdoorPm * 0.14));
    swap1 = {
      id: 'swap-commute-car',
      title: isHi ? 'सोलो कार से मेट्रो या 3-सीट कारपूल में बदलाव' : 'Shift Solo Car Commute to Metro or 3-Person Carpool',
      currentHabit: isHi
        ? `दैनिक ${effectiveKm} किमी पेट्रोल/डीज़ल कार यात्रा`
        : `Daily ${effectiveKm} km solo petrol/diesel car commute`,
      proposedSwap: isHi
        ? 'सप्ताह में 4 दिन मेट्रो + ई-रिक्शा या सोसाइटी कारपूल'
        : 'Metro + last-mile e-rickshaw or 3-person RWA carpool 4 days/week',
      co2SavedGramsPerDay: co2Grams,
      pm25AvoidedUgPerM3: pmAvoided,
      monthlyMoneySavedInr: moneySaved,
      impactNote: isHi
        ? 'ट्रैफिक जाम में टेलपाइप NO2 और अल्ट्राफाइन कणों से बचाव।'
        : 'Cuts tailpipe NO2 and avoids congested road-level ultrafine PM2.5 plumes.',
    };
  } else if (profile.commuteMode === 'two_wheeler') {
    // Two-wheeler ~68g CO2/km vs Metro ~28g/km => 40g/km saved, high direct PM2.5 inhalation
    const co2Grams = Math.round(effectiveKm * 40);
    const moneySaved = Math.round(effectiveKm * 2.2 * 22);
    const pmAvoided = Math.round(Math.min(115, 28 + outdoorPm * 0.24));
    swap1 = {
      id: 'swap-commute-bike',
      title: isHi ? 'टू-व्हीलर के बजाय मेट्रो + N95 मास्क रूट' : 'Switch Two-Wheeler Peak Ride to Metro + N95 Transit',
      currentHabit: isHi
        ? `दैनिक ${effectiveKm} किमी खुली सड़क पर बाइक/स्कूटर यात्रा`
        : `Daily ${effectiveKm} km open-air two-wheeler ride in traffic`,
      proposedSwap: isHi
        ? 'गंभीर स्मॉग दिनों में मेट्रो या क्लोज्ड AC बस + प्रमाणित N95 मास्क'
        : 'Enclosed Metro/AC electric bus on AQI > 250 days with fitted N95 mask',
      co2SavedGramsPerDay: co2Grams,
      pm25AvoidedUgPerM3: pmAvoided,
      monthlyMoneySavedInr: moneySaved,
      impactNote: isHi
        ? 'टू-व्हीलर चालकों को कार के मुकाबले 3 गुना अधिक सीधे सड़क के PM2.5 का सामना करना पड़ता है।'
        : 'Two-wheeler riders inhale up to 3x higher road-corridor PM2.5 than enclosed metro riders.',
    };
  } else {
    // Metro/EV or WFH: optimize erratic trips & delivery batching
    const co2Grams = 680;
    const moneySaved = 1150;
    const pmAvoided = Math.round(Math.min(55, 14 + outdoorPm * 0.1));
    swap1 = {
      id: 'swap-commute-batch',
      title: isHi ? 'दोपहर (1–4 बजे) में स्थानीय कामों को एक साथ निपटाएं' : 'Consolidate Local Errands Into Midday Low-Inversion Window',
      currentHabit: isHi
        ? 'सुबह 7–9 बजे या शाम 6–9 बजे के पीक स्मॉग में बाहर निकलना'
        : 'Multiple short errands during 7–9 AM or 6–9 PM inversion peaks',
      proposedSwap: isHi
        ? 'दोपहर 1–4 बजे के बीच ई-रिक्शा/वॉक से एक साथ बाज़ार का काम करें'
        : 'Batch grocery/pharmacy runs once between 1–4 PM when mixing height peaks',
      co2SavedGramsPerDay: co2Grams,
      pm25AvoidedUgPerM3: pmAvoided,
      monthlyMoneySavedInr: moneySaved,
      impactNote: isHi
        ? 'दोपहर में धूप से हवा की परत ऊपर उठती है जिससे PM2.5 स्तर 30–40% तक कम हो जाता है।'
        : 'Afternoon solar heating raises the boundary layer, dropping ground PM2.5 by 30–40%.',
    };
  }

  // Swap 2: Indoor combustion & cleaning
  let swap2: RoutineSwap;
  if (profile.indoorHabits.includes('agarbatti_dhoop')) {
    swap2 = {
      id: 'swap-indoor-incense',
      title: isHi ? 'अगरबत्ती/धूप की जगह इलेक्ट्रिक कपूर डिफ्यूज़र या ताज़े फूल' : 'Replace Agarbatti/Dhoop Smoke with Camphor Diffuser or Fresh Flowers',
      currentHabit: isHi ? 'बंद कमरे में रोज़ाना अगरबत्ती या धूप जलाना' : 'Daily indoor agarbatti or dhoop combustion in closed rooms',
      proposedSwap: isHi
        ? 'धुआँ-रहित ताज़े फूल, घी का छोटा दीया (खिड़की के पास) या इलेक्ट्रिक डिफ्यूज़र'
        : 'Zero-smoke floral offerings or brief outdoor balcony incense only',
      co2SavedGramsPerDay: 240,
      pm25AvoidedUgPerM3: 68,
      monthlyMoneySavedInr: 450,
      impactNote: isHi
        ? 'बंद कमरे में एक अगरबत्ती 15 मिनट में इनडोर PM2.5 को 250+ µg/m³ तक बढ़ा सकती है।'
        : 'One incense stick in a closed bedroom can spike indoor PM2.5 above 250 µg/m³ within 15 minutes.',
    };
  } else if (profile.indoorHabits.includes('gas_no_chimney')) {
    swap2 = {
      id: 'swap-indoor-kitchen',
      title: isHi ? 'ढक्कन बंद कर पकाएं + खिड़की एग्जॉस्ट व इंडक्शन का उपयोग' : 'Covered Cooking + Exhaust Fan & Electric Kettle/Induction Swap',
      currentHabit: isHi
        ? 'बिना चिमनी के खुली गैस पर लंबे समय तक पकाना व तड़का लगाना'
        : 'Open-flame LPG frying/boiling without chimney or active exhaust',
      proposedSwap: isHi
        ? 'तड़के के दौरान एग्जॉस्ट फैन चलाएं, प्रेशर कुकर और इलेक्ट्रिक केतली का प्रयोग करें'
        : 'Run exhaust fan during tadka, cover pots, shift tea/boiling to electric kettle',
      co2SavedGramsPerDay: 520,
      pm25AvoidedUgPerM3: 54,
      monthlyMoneySavedInr: 620,
      impactNote: isHi
        ? 'रसोई का NO2 और तेल का धुआँ तुरंत बाहर निकलने से LPG की भी 20% बचत होती है।'
        : 'Venting cooking plumes slashes indoor NO2 and cuts monthly LPG cylinder consumption by ~20%.',
    };
  } else {
    swap2 = {
      id: 'swap-indoor-wetmop',
      title: isHi ? 'सूखी झाड़ू की जगह गीला पोंछा और माइक्रोफाइबर डस्टिंग' : 'Switch Dry Broom Sweeping to Wet Mopping & Damp Microfiber Wiping',
      currentHabit: isHi ? 'रोज़ सुबह सूखी झाड़ू से फर्श साफ करना' : 'Daily dry broom sweeping that resuspends settled PM10/PM2.5',
      proposedSwap: isHi
        ? 'सुबह-शाम गीला पोंछा लगाएं और दरवाज़े पर गीला पायदान रखें'
        : 'Damp mop floors daily and place a washable dust-trap mat at the entry door',
      co2SavedGramsPerDay: 180,
      pm25AvoidedUgPerM3: 42,
      monthlyMoneySavedInr: 350,
      impactNote: isHi
        ? 'सूखी झाड़ू से जमी हुई धूल फिर से हवा में फैलती है; गीला पोंछा इसे पूरी तरह रोकता है।'
        : 'Dry sweeping re-aerosolizes heavy settled dust into breathing height; wet mopping captures it.',
    };
  }

  // Swap 3: Neighborhood energy / waste / heating
  let swap3: RoutineSwap;
  if (profile.energyWasteHabits.includes('leaf_waste_burning')) {
    swap3 = {
      id: 'swap-rwa-compost',
      title: isHi ? 'सूखे पत्तों व कचरे को जलाने के बजाय RWA कम्पोस्ट पिट में डालें' : 'Divert Society Dry Leaves from Open Burning to RWA Compost Pits',
      currentHabit: isHi
        ? 'सर्दियों में गार्ड या सफाईकर्मियों द्वारा पत्तों/कचरे का अलाव जलाना'
        : 'Night guards or sweepers burning dry leaves and plastic waste in winter',
      proposedSwap: isHi
        ? 'गार्ड के लिए इलेक्ट्रिक हीटर/गर्म जैकेट और पत्तों के लिए लीफ-कम्पोस्टिंग बिन'
        : 'Provide guards insulated jackets/electric warmers and compost dry leaves into garden mulch',
      co2SavedGramsPerDay: 1450,
      pm25AvoidedUgPerM3: 75,
      monthlyMoneySavedInr: 800,
      impactNote: isHi
        ? '1 किग्रा प्लास्टिक-मिश्रित कचरा जलाने से 15 घरों के बराबर ज़हरीला डाइऑक्सिन व PM2.5 निकलता है।'
        : 'Stopping 1 open neighborhood waste fire eliminates acute toxic dioxin and neighborhood PM2.5 plumes.',
    };
  } else if (profile.energyWasteHabits.includes('diesel_backup')) {
    swap3 = {
      id: 'swap-dg-inverter',
      title: isHi ? 'डीज़ल जनरेटर लोड कम कर लिथियम इन्वर्टर व LED उपयोग बढ़ाएं' : 'Cut Diesel Generator Runtime with Inverter Battery & Peak Load Shifting',
      currentHabit: isHi
        ? 'बिजली कटौती पर भारी उपकरणों के साथ सोसाइटी डीज़ल जनरेटर चलना'
        : 'Running high-draw appliances on society diesel generator backup',
      proposedSwap: isHi
        ? 'पावर कट के दौरान गीज़र/आयरन बंद रखें और होम इन्वर्टर + 5-स्टार LED अपनाएं'
        : 'Defer geysers/irons during outages and transition light loads to lithium-ion inverter backup',
      co2SavedGramsPerDay: 1120,
      pm25AvoidedUgPerM3: 48,
      monthlyMoneySavedInr: 950,
      impactNote: isHi
        ? 'डीज़ल जनरेटर से निकलने वाला ब्लैक कार्बन सीधे निचली मंज़िलों की खिड़कियों में प्रवेश करता है।'
        : 'Diesel generator exhaust releases carcinogenic black carbon directly at residential balcony height.',
    };
  } else {
    swap3 = {
      id: 'swap-energy-heating',
      title: isHi ? 'कॉइल हीटर की जगह थर्मोस्टेट ऑयल हीटर व डोर ड्राफ्ट सीलिंग' : 'Seal Door Drafts & Use Thermostat Heat Control Over Coil Heaters',
      currentHabit: isHi
        ? 'दरवाज़ों की दरारों से ठंडी व धुएँ वाली हवा अंदर आना और लगातार हीटर चलना'
        : 'Cold smoggy drafts leaking under doors while running unthrottled room heaters',
      proposedSwap: isHi
        ? 'दरवाज़े के नीचे ड्राफ्ट-स्टॉपर या गीला तौलिया लगाएं और 20°C टाइमर सेट करें'
        : 'Seal window/door gaps with foam strips or damp rolled towels and cap heaters at 20°C',
      co2SavedGramsPerDay: 890,
      pm25AvoidedUgPerM3: 36,
      monthlyMoneySavedInr: 1200,
      impactNote: isHi
        ? 'दरारें सील करने से बाहरी स्मॉग का प्रवेश 40% तक घटता है और बिजली का बिल कम होता है।'
        : 'Draft sealing blocks up to 40% of outdoor smog infiltration and reduces winter electricity bills.',
    };
  }

  return [swap1, swap2, swap3];
}

/**
 * Aggregates quantitative impact totals across all recommended swaps.
 */
export function calculateImpactTotals(swaps: readonly RoutineSwap[]): ImpactTotals {
  let dailyCo2SavedGrams = 0;
  let totalPm25AvoidedUgPerM3 = 0;
  let monthlyMoneySavedInr = 0;

  for (const swap of swaps) {
    dailyCo2SavedGrams += clampNonNegative(swap.co2SavedGramsPerDay);
    totalPm25AvoidedUgPerM3 += clampNonNegative(swap.pm25AvoidedUgPerM3);
    monthlyMoneySavedInr += clampNonNegative(swap.monthlyMoneySavedInr);
  }

  return {
    dailyCo2SavedGrams: Math.round(dailyCo2SavedGrams),
    monthlyCo2SavedKg: Math.round(((dailyCo2SavedGrams * 30) / 1000) * 10) / 10,
    totalPm25AvoidedUgPerM3: Math.round(totalPm25AvoidedUgPerM3),
    monthlyMoneySavedInr: Math.round(monthlyMoneySavedInr),
  };
}
