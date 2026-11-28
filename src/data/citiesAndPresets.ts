import type {
  CityId,
  CityStation,
  CommuteMode,
  EnergyWasteHabit,
  IndoorHabit,
  Language,
  PurifierStatus,
  ScenarioPreset,
  VulnerableGroup,
} from '../types/airQuality';

export const INDIAN_CITIES: readonly CityStation[] = [
  {
    id: 'delhi-anand-vihar',
    nameEn: 'New Delhi — Anand Vihar',
    nameHi: 'नई दिल्ली — आनंद विहार',
    stateEn: 'Delhi NCR',
    stateHi: 'दिल्ली एनसीआर',
    latitude: 28.6469,
    longitude: 77.3164,
    fallbackPm25: 295,
    fallbackPm10: 440,
    fallbackNo2: 88,
    fallbackUsAqi: 345,
  },
  {
    id: 'delhi-rk-puram',
    nameEn: 'New Delhi — RK Puram',
    nameHi: 'नई दिल्ली — आरके पुरम',
    stateEn: 'Delhi NCR',
    stateHi: 'दिल्ली एनसीआर',
    latitude: 28.5633,
    longitude: 77.1869,
    fallbackPm25: 230,
    fallbackPm10: 365,
    fallbackNo2: 74,
    fallbackUsAqi: 280,
  },
  {
    id: 'gurugram',
    nameEn: 'Gurugram — Sector 51',
    nameHi: 'गुरुग्राम — सेक्टर 51',
    stateEn: 'Haryana (NCR)',
    stateHi: 'हरियाणा (एनसीआर)',
    latitude: 28.4316,
    longitude: 77.0672,
    fallbackPm25: 215,
    fallbackPm10: 340,
    fallbackNo2: 68,
    fallbackUsAqi: 265,
  },
  {
    id: 'noida',
    nameEn: 'Noida — Sector 62',
    nameHi: 'नोएडा — सेक्टर 62',
    stateEn: 'Uttar Pradesh (NCR)',
    stateHi: 'उत्तर प्रदेश (एनसीआर)',
    latitude: 28.6279,
    longitude: 77.3649,
    fallbackPm25: 248,
    fallbackPm10: 382,
    fallbackNo2: 79,
    fallbackUsAqi: 298,
  },
  {
    id: 'ghaziabad',
    nameEn: 'Ghaziabad — Indirapuram',
    nameHi: 'गाज़ियाबाद — इंदिरापुरम',
    stateEn: 'Uttar Pradesh (NCR)',
    stateHi: 'उत्तर प्रदेश (एनसीआर)',
    latitude: 28.6415,
    longitude: 77.3714,
    fallbackPm25: 274,
    fallbackPm10: 418,
    fallbackNo2: 84,
    fallbackUsAqi: 324,
  },
  {
    id: 'lucknow',
    nameEn: 'Lucknow — Gomti Nagar',
    nameHi: 'लखनऊ — गोमती नगर',
    stateEn: 'Uttar Pradesh',
    stateHi: 'उत्तर प्रदेश',
    latitude: 26.8467,
    longitude: 80.9462,
    fallbackPm25: 162,
    fallbackPm10: 255,
    fallbackNo2: 52,
    fallbackUsAqi: 212,
  },
  {
    id: 'mumbai',
    nameEn: 'Mumbai — Bandra Kurla',
    nameHi: 'मुंबई — बांद्रा कुर्ला',
    stateEn: 'Maharashtra',
    stateHi: 'महाराष्ट्र',
    latitude: 19.0653,
    longitude: 72.868,
    fallbackPm25: 78,
    fallbackPm10: 148,
    fallbackNo2: 46,
    fallbackUsAqi: 162,
  },
  {
    id: 'kolkata',
    nameEn: 'Kolkata — Ballygunge',
    nameHi: 'कोलकाता — बालीगंज',
    stateEn: 'West Bengal',
    stateHi: 'पश्चिम बंगाल',
    latitude: 22.528,
    longitude: 88.3659,
    fallbackPm25: 145,
    fallbackPm10: 230,
    fallbackNo2: 56,
    fallbackUsAqi: 198,
  },
  {
    id: 'patna',
    nameEn: 'Patna — Danapur',
    nameHi: 'पटना — दानापुर',
    stateEn: 'Bihar',
    stateHi: 'बिहार',
    latitude: 25.6207,
    longitude: 85.0493,
    fallbackPm25: 198,
    fallbackPm10: 312,
    fallbackNo2: 61,
    fallbackUsAqi: 248,
  },
];

export function getCityById(cityId: CityId): CityStation {
  return INDIAN_CITIES.find((c) => c.id === cityId) ?? INDIAN_CITIES[0];
}

export const SCENARIO_PRESETS: readonly ScenarioPreset[] = [
  {
    id: 'severe-delhi-family',
    shortTitleEn: 'Severe Delhi Smog',
    shortTitleHi: 'गंभीर दिल्ली स्मॉग',
    subtitleEn: 'Family with Elderly & Infant, No Air Purifier',
    subtitleHi: 'बुजुर्ग व शिशु वाला परिवार, बिना एयर प्यूरीफायर',
    targetAqiLabel: 'AQI 460',
    profile: {
      cityId: 'delhi-anand-vihar',
      vulnerableGroups: ['infants', 'elderly', 'asthma_copd'],
      purifierStatus: 'none',
      commuteMode: 'wfh',
      dailyCommuteKm: 8,
      indoorHabits: ['agarbatti_dhoop', 'gas_no_chimney', 'dry_sweeping', 'peak_ventilation'],
      energyWasteHabits: ['leaf_waste_burning'],
      societyName: 'Anand Vihar Block C RWA',
    },
    overrideReading: {
      pm25: 385,
      pm10: 540,
      no2: 112,
      usAqi: 425,
      indianAqi: 460,
    },
  },
  {
    id: 'daily-office-commuter',
    shortTitleEn: 'Daily Office Commuter',
    shortTitleHi: 'दैनिक ऑफिस यात्री',
    subtitleEn: 'Solo Car/Bike vs. Metro Switch',
    subtitleHi: 'सोलो कार/बाइक बनाम मेट्रो विकल्प',
    targetAqiLabel: 'AQI 320',
    profile: {
      cityId: 'gurugram',
      vulnerableGroups: ['asthma_copd'],
      purifierStatus: 'budget_diy',
      commuteMode: 'petrol_diesel_car',
      dailyCommuteKm: 36,
      indoorHabits: ['gas_no_chimney'],
      energyWasteHabits: ['diesel_backup'],
      societyName: 'Sector 51 Parkview Towers',
    },
    overrideReading: {
      pm25: 152,
      pm10: 278,
      no2: 86,
      usAqi: 204,
      indianAqi: 320,
    },
  },
  {
    id: 'rwa-society-lead',
    shortTitleEn: 'RWA / Housing Society Lead',
    shortTitleHi: 'RWA / हाउसिंग सोसाइटी लीड',
    subtitleEn: 'Stopping Winter Leaf & Waste Burning',
    subtitleHi: 'सर्दियों में पत्ते व कचरा जलाने पर रोक',
    targetAqiLabel: 'AQI 390',
    profile: {
      cityId: 'noida',
      vulnerableGroups: ['elderly', 'school_kids'],
      purifierStatus: 'hepa',
      commuteMode: 'metro_ev',
      dailyCommuteKm: 22,
      indoorHabits: ['dry_sweeping'],
      energyWasteHabits: ['leaf_waste_burning', 'diesel_backup', 'unsegregated_waste'],
      societyName: 'Noida Sector 62 Greenwoods RWA',
    },
    overrideReading: {
      pm25: 238,
      pm10: 388,
      no2: 92,
      usAqi: 288,
      indianAqi: 390,
    },
  },
  {
    id: 'school-kids-sports',
    shortTitleEn: 'School Kids & Outdoor Sports',
    shortTitleHi: 'स्कूली बच्चे व आउटडोर खेल',
    subtitleEn: 'Morning Smog Exposure & Safe Timing',
    subtitleHi: 'सुबह के स्मॉग से बचाव व सुरक्षित समय',
    targetAqiLabel: 'AQI 355',
    profile: {
      cityId: 'delhi-rk-puram',
      vulnerableGroups: ['school_kids', 'asthma_copd'],
      purifierStatus: 'budget_diy',
      commuteMode: 'two_wheeler',
      dailyCommuteKm: 18,
      indoorHabits: ['peak_ventilation', 'dry_sweeping'],
      energyWasteHabits: ['unsegregated_waste'],
      societyName: 'RK Puram Sector 8 Residents Welfare',
    },
    overrideReading: {
      pm25: 192,
      pm10: 318,
      no2: 78,
      usAqi: 242,
      indianAqi: 355,
    },
  },
];

export const VULNERABLE_GROUP_LABELS: Record<VulnerableGroup, { en: string; hi: string }> = {
  infants: { en: 'Infants (0–3 yrs)', hi: 'शिशु (0–3 वर्ष)' },
  elderly: { en: 'Elderly (60+ yrs)', hi: 'बुजुर्ग (60+ वर्ष)' },
  asthma_copd: { en: 'Asthma / COPD', hi: 'अस्थमा / सीओपीडी' },
  pregnant: { en: 'Pregnant Women', hi: 'गर्भवती महिलाएं' },
  school_kids: { en: 'School-Going Kids', hi: 'स्कूली बच्चे' },
};

export const PURIFIER_LABELS: Record<PurifierStatus, { en: string; hi: string }> = {
  none: { en: 'None', hi: 'कोई नहीं' },
  budget_diy: { en: 'Budget DIY', hi: 'बजट DIY' },
  hepa: { en: 'True HEPA', hi: 'HEPA प्यूरीफायर' },
};

export const COMMUTE_LABELS: Record<CommuteMode, { en: string; hi: string }> = {
  petrol_diesel_car: { en: 'Petrol / Diesel Car', hi: 'पेट्रोल / डीज़ल कार' },
  two_wheeler: { en: 'Two-Wheeler', hi: 'टू-व्हीलर (बाइक/स्कूटर)' },
  metro_ev: { en: 'Metro / EV', hi: 'मेट्रो / ईवी' },
  wfh: { en: 'Work From Home', hi: 'वर्क फ्रॉम होम' },
};

export const INDOOR_HABIT_LABELS: Record<IndoorHabit, { en: string; hi: string }> = {
  agarbatti_dhoop: { en: 'Agarbatti / Dhoop', hi: 'अगरबत्ती / धूप' },
  gas_no_chimney: { en: 'Gas Stove (No Chimney)', hi: 'बिना चिमनी गैस चूल्हा' },
  dry_sweeping: { en: 'Dry Broom Sweeping', hi: 'सूखी झाड़ू लगाना' },
  peak_ventilation: { en: 'Morning/Night Open Windows', hi: 'सुबह/रात खिड़कियां खोलना' },
};

export const ENERGY_WASTE_LABELS: Record<EnergyWasteHabit, { en: string; hi: string }> = {
  leaf_waste_burning: { en: 'Local Leaf/Waste Burning', hi: 'आसपास पत्ते/कचरा जलना' },
  diesel_backup: { en: 'Diesel Generator Backup', hi: 'डीज़ल जनरेटर बैकअप' },
  unsegregated_waste: { en: 'Unsegregated Household Waste', hi: 'बिना छँटाई कचरा' },
  composting_solar: { en: 'Composting / Solar Adopted', hi: 'कम्पोस्टिंग / सोलर उपयोग' },
};

export interface UiStrings {
  navLiveAqi: string;
  navSafeZones: string;
  navGrapFeed: string;
  navActionPlan: string;
  navRwaKit: string;
  headerCta: string;
  aesBadgeLabel: string;
  wipeEncryptedData: string;
  clearData: string;
  dataClearedNotice: string;
  presetsHeading: string;
  presetsSubtext: string;
  liveTelemetryTitle: string;
  refreshLiveAqi: string;
  fetchingLive: string;
  sourceLive: string;
  sourcePreset: string;
  sourceFallback: string;
  indianAqiLabel: string;
  usAqiSublabel: string;
  pm25Label: string;
  pm10No2Label: string;
  cigarettesLabel: string;
  cigarettesUnit: string;
  whoRatioSuffix: string;
  profilerTitle: string;
  profilerSubtitle: string;
  cityFieldLabel: string;
  vulnerableFieldLabel: string;
  purifierFieldLabel: string;
  commuteFieldLabel: string;
  distanceFieldLabel: string;
  indoorHabitsFieldLabel: string;
  energyWasteFieldLabel: string;
  societyNameFieldLabel: string;
  societyNamePlaceholder: string;
  generatePlanBtn: string;
  generatingPlanBtn: string;
  card1Title: string;
  card2Title: string;
  card3Title: string;
  card4Title: string;
  card5Title: string;
  effectiveIndoorLabel: string;
  safeWindowLabel: string;
  co2SavedCol: string;
  pm25AvoidedCol: string;
  moneySavedCol: string;
  monthlyTotalsLabel: string;
  openRwaModalBtn: string;
  copyEnglishBtn: string;
  copyHindiBtn: string;
  copiedLabel: string;
  closeModalBtn: string;
  rwaModalTitle: string;
  rwaModalSubtitle: string;
  rwaChecklistHeading: string;
  lungEffectLabel: string;
  neighborhoodEffectLabel: string;
  footerAttribution: string;
  footerDisclaimer: string;
}

export const UI_COPY: Record<Language, UiStrings> = {
  en: {
    navLiveAqi: 'Live AQI',
    navSafeZones: 'Safe Zones',
    navGrapFeed: 'GRAP Feed',
    navActionPlan: 'Action Plan',
    navRwaKit: 'RWA Kit',
    headerCta: 'Generate Plan',
    aesBadgeLabel: '256-Bit AES Encrypted Session',
    wipeEncryptedData: 'Wipe Encrypted Data',
    clearData: 'Clear My Data',
    dataClearedNotice: 'All 256-bit AES encrypted local preferences and AQI caches have been securely wiped.',
    presetsHeading: 'Real-Life Indian Smog Scenarios',
    presetsSubtext: 'Select a household scenario to load realistic winter AQI telemetry and generate tailored protection.',
    liveTelemetryTitle: 'Hyper-Local Air Quality Station',
    refreshLiveAqi: 'Fetch Live Station Data',
    fetchingLive: 'Fetching live data...',
    sourceLive: 'Open-Meteo Live',
    sourcePreset: 'Scenario Baseline',
    sourceFallback: 'Offline Baseline',
    indianAqiLabel: 'Indian NAQI',
    usAqiSublabel: 'US AQI',
    pm25Label: 'Fine Particulate (PM2.5)',
    pm10No2Label: 'Coarse PM10 & NO2',
    cigarettesLabel: 'Cigarette Equivalent',
    cigarettesUnit: 'cigs / day',
    whoRatioSuffix: 'x WHO 24h limit',
    profilerTitle: 'Household & Lifestyle Profiler',
    profilerSubtitle: 'Customize family risk factors, purifier availability, and daily routines.',
    cityFieldLabel: 'Monitoring Station / City',
    vulnerableFieldLabel: 'Vulnerable Household Members',
    purifierFieldLabel: 'Air Purifier Availability',
    commuteFieldLabel: 'Primary Daily Commute',
    distanceFieldLabel: 'Round-Trip Distance (km/day)',
    indoorHabitsFieldLabel: 'Current Indoor Habits',
    energyWasteFieldLabel: 'Neighborhood Energy & Waste Factors',
    societyNameFieldLabel: 'Housing Society / RWA Name (Optional)',
    societyNamePlaceholder: 'e.g., Sector 62 Greenwoods RWA',
    generatePlanBtn: 'Generate Personalized Plan',
    generatingPlanBtn: 'Analyzing air quality...',
    card1Title: '01. Health & Exposure Risk Alert',
    card2Title: '02. Low-Emission Daily Routine Swaps',
    card3Title: '03. Zero-Cost Indoor Air Quality Hacks',
    card4Title: '04. Why Your Choice Matters',
    card5Title: '05. Community & RWA Action Kit',
    effectiveIndoorLabel: 'Est. Indoor PM2.5',
    safeWindowLabel: 'Safest Ventilation Window',
    co2SavedCol: 'CO2 Saved',
    pm25AvoidedCol: 'PM2.5 Avoided',
    moneySavedCol: 'Monthly Savings',
    monthlyTotalsLabel: 'Combined 30-Day Household Impact',
    openRwaModalBtn: 'Open Full Bilingual Notice Kit',
    copyEnglishBtn: 'Copy English Notice',
    copyHindiBtn: 'Copy Hindi Notice',
    copiedLabel: 'Copied',
    closeModalBtn: 'Close',
    rwaModalTitle: 'RWA & Housing Society WhatsApp Action Kit',
    rwaModalSubtitle: 'Ready-to-share circular to halt open leaf/waste burning and launch winter carpooling.',
    rwaChecklistHeading: 'Immediate Society Action Checklist',
    lungEffectLabel: 'Lung & Respiratory Effect',
    neighborhoodEffectLabel: 'Neighborhood Emission Effect',
    footerAttribution: 'Air quality telemetry powered by Open-Meteo Air Quality API · CPCB NAQI methodology.',
    footerDisclaimer: 'Informational guidance only; consult a physician for acute respiratory distress.',
  },
  hi: {
    navLiveAqi: 'लाइव AQI',
    navSafeZones: 'सुरक्षित क्षेत्र',
    navGrapFeed: 'GRAP अपडेट',
    navActionPlan: 'कार्य योजना',
    navRwaKit: 'RWA किट',
    headerCta: 'योजना बनाएं',
    aesBadgeLabel: '256-Bit AES एन्क्रिप्टेड सत्र',
    wipeEncryptedData: 'एन्क्रिप्टेड डेटा मिटाएं',
    clearData: 'मेरा डेटा मिटाएं',
    dataClearedNotice: 'सभी 256-बिट AES एन्क्रिप्टेड लोकल डेटा और AQI कैश सुरक्षित रूप से मिटा दिए गए हैं।',
    presetsHeading: 'वास्तविक भारतीय स्मॉग परिदृश्य',
    presetsSubtext: 'तुरंत परीक्षण के लिए नीचे किसी भी घरेलू स्थिति को चुनें और सटीक सुरक्षा योजना प्राप्त करें।',
    liveTelemetryTitle: 'हाइपर-लोकल वायु गुणवत्ता स्टेशन',
    refreshLiveAqi: 'लाइव स्टेशन डेटा लाएं',
    fetchingLive: 'लाइव डेटा लोड हो रहा है...',
    sourceLive: 'Open-Meteo लाइव',
    sourcePreset: 'परिदृश्य आधार',
    sourceFallback: 'ऑफ़लाइन आधार',
    indianAqiLabel: 'भारतीय NAQI',
    usAqiSublabel: 'US AQI',
    pm25Label: 'सूक्ष्म कण (PM2.5)',
    pm10No2Label: 'PM10 और NO2 स्तर',
    cigarettesLabel: 'सिगरेट समतुल्य',
    cigarettesUnit: 'सिगरेट / दिन',
    whoRatioSuffix: 'x WHO सीमा से अधिक',
    profilerTitle: 'परिवार और जीवनशैली प्रोफ़ाइल',
    profilerSubtitle: 'परिवार के संवेदनशील सदस्यों, प्यूरीफायर और दैनिक आदतों का विवरण चुनें।',
    cityFieldLabel: 'शहर / मॉनिटरिंग स्टेशन',
    vulnerableFieldLabel: 'संवेदनशील सदस्य',
    purifierFieldLabel: 'एयर प्यूरीफायर की स्थिति',
    commuteFieldLabel: 'दैनिक यात्रा का माध्यम',
    distanceFieldLabel: 'दैनिक आना-जाना दूरी (किमी)',
    indoorHabitsFieldLabel: 'घर के भीतर की आदतें',
    energyWasteFieldLabel: 'ऊर्जा और कचरा प्रबंधन की स्थिति',
    societyNameFieldLabel: 'हाउसिंग सोसाइटी / RWA का नाम (वैकल्पिक)',
    societyNamePlaceholder: 'उदा., सेक्टर 62 ग्रीनवुड्स RWA',
    generatePlanBtn: 'व्यक्तिगत कार्य योजना बनाएं',
    generatingPlanBtn: 'वायु गुणवत्ता का विश्लेषण जारी...',
    card1Title: '01. स्वास्थ्य और जोखिम चेतावनी',
    card2Title: '02. कम-उत्सर्जन दैनिक विकल्प',
    card3Title: '03. शून्य-लागत इनडोर हवा सुधार उपाय',
    card4Title: '04. आपका निर्णय क्यों मायने रखता है',
    card5Title: '05. समुदाय और RWA एक्शन किट',
    effectiveIndoorLabel: 'अनुमानित इनडोर PM2.5',
    safeWindowLabel: 'वेंटिलेशन का सुरक्षित समय',
    co2SavedCol: 'CO2 बचत',
    pm25AvoidedCol: 'PM2.5 बचाव',
    moneySavedCol: 'मासिक बचत',
    monthlyTotalsLabel: 'संयुक्त 30-दिन का घरेलू प्रभाव',
    openRwaModalBtn: 'पूर्ण द्विभाषी RWA नोटिस खोलें',
    copyEnglishBtn: 'अंग्रेज़ी नोटिस कॉपी करें',
    copyHindiBtn: 'हिन्दी नोटिस कॉपी करें',
    copiedLabel: 'कॉपी किया गया',
    closeModalBtn: 'बंद करें',
    rwaModalTitle: 'RWA और हाउसिंग सोसाइटी व्हाट्सएप एक्शन किट',
    rwaModalSubtitle: 'कचरा/पत्ते जलाने पर रोक लगाने और सोसाइटी कारपूलिंग शुरू करने के लिए तैयार संदेश।',
    rwaChecklistHeading: 'तत्काल सोसाइटी कार्रवाई सूची',
    lungEffectLabel: 'फेफड़ों पर प्रभाव',
    neighborhoodEffectLabel: 'मोहल्ले के उत्सर्जन पर प्रभाव',
    footerAttribution: 'वायु गुणवत्ता डेटा Open-Meteo Air Quality API व CPCB NAQI मानकों पर आधारित।',
    footerDisclaimer: 'केवल सूचनात्मक मार्गदर्शन; गंभीर सांस की समस्या में तुरंत चिकित्सक से परामर्श लें।',
  },
};
