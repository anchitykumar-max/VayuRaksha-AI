import { getCityById } from '../data/citiesAndPresets';
import type {
  AirQualityReading,
  ChatMessage,
  CityId,
  GrapAdvisoryItem,
  GrapAdvisoryResult,
  GroundedPlace,
  GroundedSourceLink,
  HouseholdProfile,
  Language,
  SafeZoneExplorerResult,
} from '../types/airQuality';
import { calculateCigaretteEquivalent } from '../utils/impactCalculator';
import {
  RateLimiter,
  isSafeExternalUrl,
  sanitizeText,
  validateHouseholdProfile,
} from '../utils/security';

const groundingLimiter = new RateLimiter(12, 60_000);
const chatLimiter = new RateLimiter(14, 60_000);
const GROUNDING_TIMEOUT_MS = 18_000;

interface CuratedSafeZone {
  titleEn: string;
  titleHi: string;
  category: 'park' | 'metro' | 'shelter';
  noteEn: string;
  noteHi: string;
  mapsQuery: string;
}

const CURATED_SAFE_ZONES: Record<string, readonly CuratedSafeZone[]> = {
  'delhi-anand-vihar': [
    {
      titleEn: 'Yamuna Biodiversity Park',
      titleHi: 'यमुना जैव विविधता पार्क',
      category: 'park',
      noteEn: 'Dense native canopy; visit only during 1:30–3:30 PM midday low-inversion window.',
      noteHi: 'घना हरित क्षेत्र; केवल दोपहर 1:30–3:30 के बीच संक्षिप्त भ्रमण के लिए उपयुक्त।',
      mapsQuery: 'Yamuna Biodiversity Park New Delhi',
    },
    {
      titleEn: 'Lodhi Gardens',
      titleHi: 'लोधी गार्डन',
      category: 'park',
      noteEn: '90-acre heritage green lung with lower localized dust than arterial roads.',
      noteHi: '90 एकड़ हरित क्षेत्र जहाँ मुख्य सड़कों की तुलना में धूल कम रहती है।',
      mapsQuery: 'Lodhi Gardens New Delhi',
    },
    {
      titleEn: 'Anand Vihar Metro Station (Blue & Pink Line)',
      titleHi: 'आनंद विहार मेट्रो स्टेशन (ब्लू व पिंक लाइन)',
      category: 'metro',
      noteEn: 'Enclosed air-conditioned transit replacing high-exposure NH-24 road commutes.',
      noteHi: 'बंद एसी मेट्रो यात्रा जो सड़क के धुएँ से सीधे बचाव करती है।',
      mapsQuery: 'Anand Vihar Metro Station Delhi',
    },
    {
      titleEn: 'Karkarduma Metro Interchange',
      titleHi: 'कड़कड़डूमा मेट्रो इंटरचेंज',
      category: 'metro',
      noteEn: 'Direct low-emission link across East, Central, and South Delhi corridors.',
      noteHi: 'पूर्वी, मध्य और दक्षिणी दिल्ली के लिए कम-उत्सर्जन सीधा संपर्क।',
      mapsQuery: 'Karkarduma Metro Station Delhi',
    },
    {
      titleEn: 'Max Super Speciality Hospital, Patparganj (Respiratory Clinic)',
      titleHi: 'मैक्स सुपर स्पेशियलिटी अस्पताल, पटपड़गंज (श्वसन क्लिनिक)',
      category: 'shelter',
      noteEn: 'HEPA-filtered indoor facility & 24x7 emergency nebulization/pulmonology care.',
      noteHi: 'HEPA फ़िल्टर्ड इनडोर परिसर और 24x7 आपातकालीन नेबुलाइज़ेशन सुविधा।',
      mapsQuery: 'Max Super Speciality Hospital Patparganj Delhi',
    },
    {
      titleEn: 'India Habitat Centre — Air-Filtered Reading Lounge',
      titleHi: 'इंडिया हैबिटेट सेंटर — एसी इनडोर लाउंज',
      category: 'shelter',
      noteEn: 'Central HVAC-filtered public cultural & library space for midday refuge.',
      noteHi: 'सेंट्रल एसी फ़िल्टर्ड सार्वजनिक पुस्तकालय और इनडोर स्थान।',
      mapsQuery: 'India Habitat Centre New Delhi',
    },
  ],
  gurugram: [
    {
      titleEn: 'Aravalli Biodiversity Park, Gurugram',
      titleHi: 'अरावली जैव विविधता पार्क, गुरुग्राम',
      category: 'park',
      noteEn: '380-acre ecological buffer; ideal for afternoon visits when AQI drops.',
      noteHi: '380 एकड़ का प्राकृतिक हरित बफ़र; दोपहर के सुरक्षित समय में उपयुक्त।',
      mapsQuery: 'Aravalli Biodiversity Park Gurugram',
    },
    {
      titleEn: 'Tau Devi Lal Bio Diversity Park (Sector 52A)',
      titleHi: 'ताऊ देवी लाल जैव विविधता पार्क (सेक्टर 52A)',
      category: 'park',
      noteEn: 'Neighborhood botanical park adjacent to Sector 51 residential belt.',
      noteHi: 'सेक्टर 51 के पास स्थित हरित पार्क।',
      mapsQuery: 'Tau Devi Lal Bio Diversity Park Gurugram',
    },
    {
      titleEn: 'Millennium City Centre Metro Station (Yellow Line)',
      titleHi: 'मिलेनियम सिटी सेंटर मेट्रो स्टेशन (येलो लाइन)',
      category: 'metro',
      noteEn: 'Primary low-emission link between Gurugram and Central/South Delhi.',
      noteHi: 'गुरुग्राम और दिल्ली के बीच प्रमुख कम-उत्सर्जन मेट्रो लिंक।',
      mapsQuery: 'Millennium City Centre Gurugram Metro Station',
    },
    {
      titleEn: 'Sector 55–56 Rapid Metro Station',
      titleHi: 'सेक्टर 55–56 रैपिड मेट्रो स्टेशन',
      category: 'metro',
      noteEn: 'Cuts Golf Course Road solo car trips to Cyber City by 80% CO2.',
      noteHi: 'गोल्फ कोर्स रोड से साइबर सिटी यात्रा में 80% CO2 की बचत।',
      mapsQuery: 'Sector 55 56 Rapid Metro Station Gurugram',
    },
    {
      titleEn: 'Artemis Hospital Sector 51 — Pulmonology & Clean-Air Atrium',
      titleHi: 'आर्टेमिस अस्पताल सेक्टर 51 — पल्मोनोलॉजी व क्लीन-एयर परिसर',
      category: 'shelter',
      noteEn: 'Medical-grade HVAC indoor facility near Sector 51 for asthma/elderly emergencies.',
      noteHi: 'सेक्टर 51 के पास अस्थमा व बुजुर्गों के लिए मेडिकल-ग्रेड इनडोर सुविधा।',
      mapsQuery: 'Artemis Hospital Sector 51 Gurugram',
    },
  ],
  noida: [
    {
      titleEn: 'Okhla Bird Sanctuary',
      titleHi: 'ओखला पक्षी अभयारण्य',
      category: 'park',
      noteEn: 'Wetland microclimate buffers localized dust during midday hours.',
      noteHi: 'आर्द्रभूमि क्षेत्र जहाँ दोपहर के समय धूल अपेक्षाकृत कम रहती है।',
      mapsQuery: 'Okhla Bird Sanctuary Noida',
    },
    {
      titleEn: 'Noida Shaheed Bhagat Singh Park (Sector 150)',
      titleHi: 'शहीद भगत सिंह पार्क, नोएडा सेक्टर 150',
      category: 'park',
      noteEn: '40-acre dense green canopy buffered from arterial highway exhaust.',
      noteHi: '40 एकड़ हरित क्षेत्र जो मुख्य राजमार्ग के धुएँ से दूर है।',
      mapsQuery: 'Shaheed Bhagat Singh Park Sector 150 Noida',
    },
    {
      titleEn: 'Noida Electronic City Metro Station (Blue Line)',
      titleHi: 'नोएडा इलेक्ट्रॉनिक सिटी मेट्रो स्टेशन (ब्लू लाइन)',
      category: 'metro',
      noteEn: 'Direct enclosed AC transit serving Sector 62 IT corridor.',
      noteHi: 'सेक्टर 62 आईटी कॉरिडोर के लिए सीधा एसी मेट्रो विकल्प।',
      mapsQuery: 'Noida Electronic City Metro Station',
    },
    {
      titleEn: 'Sector 52 / Aqua Line Interchange Metro',
      titleHi: 'सेक्टर 52 / एक्वा लाइन इंटरचेंज मेट्रो',
      category: 'metro',
      noteEn: 'Connects Greater Noida and Delhi NCR without road-level tailpipe exposure.',
      noteHi: 'ग्रेटर नोएडा व दिल्ली एनसीआर को जोड़ने वाला स्वच्छ मेट्रो रूट।',
      mapsQuery: 'Noida Sector 52 Metro Station',
    },
    {
      titleEn: 'Fortis Hospital Sector 62 — Respiratory Relief & Clean Lounge',
      titleHi: 'फोर्टिस अस्पताल सेक्टर 62 — श्वसन देखभाल व इनडोर परिसर',
      category: 'shelter',
      noteEn: 'HEPA-filtered clinical care immediately next to Sector 62 residential zones.',
      noteHi: 'सेक्टर 62 के पास HEPA-फ़िल्टर्ड आपातकालीन श्वसन केंद्र।',
      mapsQuery: 'Fortis Hospital Sector 62 Noida',
    },
  ],
  lucknow: [
    {
      titleEn: 'Janeshwar Mishra Park, Gomti Nagar',
      titleHi: 'जनेश्वर मिश्र पार्क, गोमती नगर',
      category: 'park',
      noteEn: '376-acre urban green lung with lakes aiding localized particulate settling.',
      noteHi: '376 एकड़ विशाल हरित पार्क जहाँ झीलों के कारण हवा अपेक्षाकृत स्वच्छ रहती है।',
      mapsQuery: 'Janeshwar Mishra Park Lucknow',
    },
    {
      titleEn: 'Kukrail Forest Reserve',
      titleHi: 'कुकरैल वन अभयारण्य',
      category: 'park',
      noteEn: 'Dense tree canopy north-east of Gomti Nagar for afternoon low-smog walks.',
      noteHi: 'गोमती नगर के पास घना वन क्षेत्र।',
      mapsQuery: 'Kukrail Forest Reserve Lucknow',
    },
    {
      titleEn: 'Indira Nagar Metro Station (Lucknow Metro)',
      titleHi: 'इंदिरा नगर मेट्रो स्टेशन (लखनऊ मेट्रो)',
      category: 'metro',
      noteEn: 'Clean electric rapid transit bypassing congested Faizabad Road traffic.',
      noteHi: 'फैजाबाद रोड के ट्रैफिक व धुएँ से बचाने वाला स्वच्छ मेट्रो विकल्प।',
      mapsQuery: 'Indira Nagar Metro Station Lucknow',
    },
    {
      titleEn: 'Medanta Hospital / SGPGI Clean-Air Respiratory Wing',
      titleHi: 'मेदांता अस्पताल / SGPGI श्वसन देखभाल विंग',
      category: 'shelter',
      noteEn: 'Filtered indoor clinical shelter and nebulization support during winter haze.',
      noteHi: 'सर्दियों की धुंध में फ़िल्टर्ड इनडोर व श्वसन देखभाल सुविधा।',
      mapsQuery: 'Medanta Hospital Lucknow',
    },
  ],
  mumbai: [
    {
      titleEn: 'Sanjay Gandhi National Park',
      titleHi: 'संजय गांधी राष्ट्रीय उद्यान',
      category: 'park',
      noteEn: 'Mumbai primary forest lung delivering substantially lower PM2.5 than BKC corridors.',
      noteHi: 'मुंबई का प्रमुख वन क्षेत्र जहाँ PM2.5 शहर के मुकाबले काफी कम रहता है।',
      mapsQuery: 'Sanjay Gandhi National Park Mumbai',
    },
    {
      titleEn: 'Maharashtra Nature Park, Mahim/BKC',
      titleHi: 'महाराष्ट्र नेचर पार्क, माहिम/BKC',
      category: 'park',
      noteEn: '37-acre urban forest directly bordering Bandra Kurla Complex.',
      noteHi: 'बांद्रा कुर्ला कॉम्प्लेक्स के पास 37 एकड़ का शहरी वन।',
      mapsQuery: 'Maharashtra Nature Park Mumbai',
    },
    {
      titleEn: 'BKC Metro Station (Aqua Line 3)',
      titleHi: 'BKC मेट्रो स्टेशन (एक्वा लाइन 3)',
      category: 'metro',
      noteEn: 'Underground air-conditioned electric corridor cutting Western Express Highway emissions.',
      noteHi: 'भूमिगत एसी मेट्रो जो हाईवे के धुएँ से बचाव करती है।',
      mapsQuery: 'BKC Metro Station Mumbai',
    },
    {
      titleEn: 'Jio World Centre / Asiatic Library Air-Filtered Indoor Spaces',
      titleHi: 'जियो वर्ल्ड सेंटर / एशियाटिक लाइब्रेरी एसी इनडोर परिसर',
      category: 'shelter',
      noteEn: 'Central HVAC public indoor refuge during coastal dust and construction haze.',
      noteHi: 'तटीय धूल व निर्माण स्मॉग के दौरान एसी इनडोर आश्रय।',
      mapsQuery: 'Jio World Centre BKC Mumbai',
    },
  ],
};

function buildGoogleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildFallbackSafeZones(
  cityId: CityId,
  reading: AirQualityReading,
  language: Language
): SafeZoneExplorerResult {
  const station = getCityById(cityId);
  const cityLabel = language === 'hi' ? station.nameHi : station.nameEn;
  const curated =
    CURATED_SAFE_ZONES[cityId] ??
    CURATED_SAFE_ZONES['delhi-anand-vihar'];

  const places: GroundedPlace[] = curated.map((item, idx) => ({
    id: `curated-${cityId}-${idx + 1}`,
    title: language === 'hi' ? item.titleHi : item.titleEn,
    uri: buildGoogleMapsSearchUrl(item.mapsQuery),
    category: item.category,
    note: language === 'hi' ? item.noteHi : item.noteEn,
    reviewSnippets: [],
  }));

  const summaryText =
    language === 'hi'
      ? `${cityLabel} (वर्तमान AQI ${reading.indianAqi}) के लिए सत्यापित हरित पार्क, कम-उत्सर्जन मेट्रो स्टेशन और इनडोर क्लीन-एयर शेल्टर। सुबह 6–10 बजे बाहरी पार्क जाने से बचें और दोपहर 1:30–3:30 बजे का सुरक्षित समय चुनें।`
      : `Verified green lungs, enclosed AC Metro hubs, and indoor clean-air shelters around ${cityLabel} (AQI ${reading.indianAqi}). Prefer enclosed Metro transit during peak hours and limit park visits to the 1:30–3:30 PM midday dispersion window.`;

  return {
    cityId,
    cityLabel,
    summaryText,
    places,
    source: 'verified_directory',
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches nearby clean-air parks, metro stations, and public shelters via
 * server-side Gemini Google Maps Grounding (/api/maps-safe-zones).
 */
export async function fetchSafeZonesWithMapsGrounding(
  cityId: CityId,
  reading: AirQualityReading,
  language: Language,
  userCoords?: { latitude: number; longitude: number } | null
): Promise<SafeZoneExplorerResult> {
  const fallback = buildFallbackSafeZones(cityId, reading, language);
  if (!groundingLimiter.recordCall()) {
    return fallback;
  }

  const station = getCityById(cityId);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GROUNDING_TIMEOUT_MS);

  try {
    const response = await fetch('/api/maps-safe-zones', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        cityName: language === 'hi' ? station.nameHi : station.nameEn,
        latitude: userCoords?.latitude ?? station.latitude,
        longitude: userCoords?.longitude ?? station.longitude,
        indianAqi: reading.indianAqi,
        language,
      }),
    });

    if (!response.ok) {
      return fallback;
    }

    const payload = (await response.json()) as {
      summaryText?: unknown;
      places?: unknown;
      fetchedAt?: unknown;
    };

    const summaryText = sanitizeText(payload.summaryText, 1200) || fallback.summaryText;
    const rawPlaces = Array.isArray(payload.places) ? payload.places : [];
    const groundedPlaces: GroundedPlace[] = rawPlaces
      .map((item, idx) => {
        if (!item || typeof item !== 'object') {
          return null;
        }
        const candidate = item as Partial<GroundedPlace>;
        if (!isSafeExternalUrl(candidate.uri)) {
          return null;
        }
        const category =
          candidate.category === 'park' ||
          candidate.category === 'metro' ||
          candidate.category === 'shelter'
            ? candidate.category
            : 'shelter';
        return {
          id: `gm-${idx + 1}`,
          title: sanitizeText(candidate.title, 100) || `Safe Zone ${idx + 1}`,
          uri: candidate.uri as string,
          category,
          note: sanitizeText(candidate.note, 200),
          reviewSnippets: Array.isArray(candidate.reviewSnippets)
            ? candidate.reviewSnippets.map((s) => sanitizeText(s, 180)).filter(Boolean)
            : [],
        };
      })
      .filter((item): item is GroundedPlace => item !== null);

    // Ensure every category has verified Google Maps links even if grounding returned a subset
    const mergedPlaces =
      groundedPlaces.length >= 3
        ? groundedPlaces
        : [...groundedPlaces, ...fallback.places.slice(0, 6 - groundedPlaces.length)];

    return {
      cityId,
      cityLabel: fallback.cityLabel,
      summaryText,
      places: mergedPlaces,
      source: groundedPlaces.length > 0 ? 'google_maps_grounding' : 'verified_directory',
      fetchedAt:
        typeof payload.fetchedAt === 'string' ? payload.fetchedAt : new Date().toISOString(),
    };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function deriveGrapStage(
  indianAqi: number
): GrapAdvisoryResult['grapStage'] {
  if (indianAqi > 450) {
    return 'Stage IV';
  }
  if (indianAqi > 400) {
    return 'Stage III';
  }
  if (indianAqi > 300) {
    return 'Stage II';
  }
  if (indianAqi > 200) {
    return 'Stage I';
  }
  return 'Monitoring';
}

export function buildFallbackGrapAdvisory(
  cityId: CityId,
  reading: AirQualityReading,
  language: Language
): GrapAdvisoryResult {
  const station = getCityById(cityId);
  const cityLabel = language === 'hi' ? station.nameHi : station.nameEn;
  const stage = deriveGrapStage(reading.indianAqi);
  const isHi = language === 'hi';

  const advisories: GrapAdvisoryItem[] = [
    {
      id: 'grap-1',
      topic: 'restrictions',
      title: isHi
        ? `CAQM GRAP ${stage}: निर्माण कार्य, डीज़ल जनरेटर व वाहन नियम`
        : `CAQM GRAP ${stage}: Construction, DG Set & Vehicle Restrictions`,
      detail: isHi
        ? reading.indianAqi > 400
          ? 'गैर-जरूरी निर्माण व तोड़फोड़ पर पूर्ण रोक, BS-III पेट्रोल व BS-IV डीज़ल चारपहिया वाहनों पर पाबंदी, और केवल आवश्यक सेवाओं के लिए डीज़ल जनरेटर की अनुमति।'
          : 'खुले में कचरा/पत्ते जलाने पर सख्त जुर्माना, सड़क पर यांत्रिक सफाई व पानी का छिड़काव, और डीज़ल जनरेटर के उपयोग में कटौती अनिवार्य।'
        : reading.indianAqi > 400
          ? 'Strict halt on non-essential construction/demolition, restrictions on BS-III petrol & BS-IV diesel four-wheelers in NCR, and emergency-only DG set exemptions.'
          : 'Zero tolerance on open leaf/biomass burning, mechanized road sweeping with water sprinkling, and curbs on unregulated diesel generator usage.',
      effectiveLabel: isHi ? 'तत्काल प्रभावी' : 'Active Protocol',
    },
    {
      id: 'grap-2',
      topic: 'schools',
      title: isHi
        ? 'स्कूल समय, आउटडोर खेल और हाइब्रिड कक्षा परामर्श'
        : 'School Timings, Outdoor Sports & Hybrid Class Advisory',
      detail: isHi
        ? reading.indianAqi > 400
          ? 'कक्षा 5 तक ऑनलाइन/हाइब्रिड कक्षाओं की सिफारिश और सभी कक्षाओं के लिए सुबह की आउटडोर असेंबली व खेल गतिविधियों पर अस्थायी रोक।'
          : 'सुबह 7–9 बजे की आउटडोर खेल गतिविधियों को इनडोर हॉल में शिफ्ट करें; अस्थमा पीड़ित बच्चों के लिए मास्क व इन्हेलर अनिवार्य रखें।'
        : reading.indianAqi > 400
          ? 'Hybrid/online classes recommended up to Grade V across affected NCR districts, with suspension of morning outdoor assemblies and field sports.'
          : 'Shift 7–9 AM outdoor assemblies and PT periods indoors; schools advised to keep nebulizers/spacers accessible for asthmatic students.',
      effectiveLabel: isHi ? 'शिक्षा निदेशालय दिशानिर्देश' : 'School Guidance',
    },
    {
      id: 'grap-3',
      topic: 'weather',
      title: isHi
        ? 'हवा की गति, तापमान व्युत्क्रमण (Inversion) और स्मॉग छँटने का अनुमान'
        : 'Wind Speed, Thermal Inversion & Dispersion Outlook',
      detail: isHi
        ? 'सर्दियों में शांत उत्तर-पश्चिमी हवा (<6 किमी/घंटा) और रात के कम तापमान के कारण सुबह धुंध जमी रहती है; दोपहर 1:30–3:30 बजे धूप निकलने पर हल्का सुधार होता है।'
        : 'Calm north-westerly surface winds (<6 km/h) and shallow nocturnal boundary layers trap PM2.5 overnight; temporary dispersion improves between 1:30–3:30 PM.',
      effectiveLabel: isHi ? 'IMD / SAFAR मौसम संकेत' : 'IMD / SAFAR Outlook',
    },
  ];

  const sources: GroundedSourceLink[] = [
    { title: 'CAQM — Graded Response Action Plan (GRAP)', uri: 'https://caqm.nic.in/' },
    { title: 'CPCB — National Air Quality Index Portal', uri: 'https://cpcb.nic.in/' },
    { title: 'SAFAR India — Air Quality & Weather Forecast', uri: 'https://safar.tropmet.res.in/' },
    { title: 'IMD — India Meteorological Department', uri: 'https://mausam.imd.gov.in/' },
  ];

  return {
    cityId,
    grapStage: stage,
    headline: isHi
      ? `${cityLabel}: AQI ${reading.indianAqi} के अनुसार GRAP ${stage} सुरक्षा प्रोटोकॉल सक्रिय`
      : `${cityLabel}: GRAP ${stage} Protective Protocol Triggered at AQI ${reading.indianAqi}`,
    summaryText: isHi
      ? `वर्तमान AQI ${reading.indianAqi} और PM2.5 (${reading.pm25} µg/m³) के आधार पर CAQM GRAP ${stage} दिशानिर्देश लागू होते हैं। ताज़ा आधिकारिक अपडेट के लिए ऊपर रीफ़्रेश करें या नीचे सत्यापित सरकारी पोर्टल देखें।`
      : `Based on AQI ${reading.indianAqi} (PM2.5: ${reading.pm25} µg/m³), CAQM GRAP ${stage} thresholds apply. Click refresh to pull live Google Search Grounding updates or verify directly with CPCB/CAQM below.`,
    advisories,
    sources,
    source: 'cpcb_baseline',
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches live GRAP restrictions, school closures, and wind/smog news updates via
 * server-side Gemini Google Search Grounding (/api/grap-feed).
 */
export async function fetchGrapAdvisoryWithSearchGrounding(
  cityId: CityId,
  reading: AirQualityReading,
  language: Language
): Promise<GrapAdvisoryResult> {
  const fallback = buildFallbackGrapAdvisory(cityId, reading, language);
  if (!groundingLimiter.recordCall()) {
    return fallback;
  }

  const station = getCityById(cityId);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GROUNDING_TIMEOUT_MS);

  try {
    const response = await fetch('/api/grap-feed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        cityName: language === 'hi' ? station.nameHi : station.nameEn,
        indianAqi: reading.indianAqi,
        language,
      }),
    });

    if (!response.ok) {
      return fallback;
    }

    const payload = (await response.json()) as {
      summaryText?: unknown;
      sources?: unknown;
      fetchedAt?: unknown;
    };

    const summaryText = sanitizeText(payload.summaryText, 1400);
    const rawSources = Array.isArray(payload.sources) ? payload.sources : [];
    const verifiedSources: GroundedSourceLink[] = rawSources
      .map((item) => {
        if (!item || typeof item !== 'object') {
          return null;
        }
        const candidate = item as Partial<GroundedSourceLink>;
        if (!isSafeExternalUrl(candidate.uri)) {
          return null;
        }
        return {
          title: sanitizeText(candidate.title, 100) || 'Verified News Source',
          uri: candidate.uri as string,
        };
      })
      .filter((item): item is GroundedSourceLink => item !== null);

    if (!summaryText) {
      return fallback;
    }

    return {
      ...fallback,
      summaryText,
      sources: verifiedSources.length > 0 ? verifiedSources : fallback.sources,
      source: 'google_search_grounding',
      fetchedAt:
        typeof payload.fetchedAt === 'string' ? payload.fetchedAt : new Date().toISOString(),
    };
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildDeterministicChatReply(
  question: string,
  profile: HouseholdProfile,
  reading: AirQualityReading,
  language: Language
): string {
  const lower = question.toLowerCase();
  const isHi = language === 'hi';
  const cityLabel = isHi ? reading.cityNameHi : reading.cityNameEn;
  const cigs = calculateCigaretteEquivalent(reading.pm25, 1);
  const stage = deriveGrapStage(reading.indianAqi);

  if (lower.includes('mask') || lower.includes('मास्क') || lower.includes('n95')) {
    return isHi
      ? `${cityLabel} (AQI ${reading.indianAqi}) में बाहर निकलते समय केवल प्रमाणित N95 या FFP2 मास्क पहनें (नाक की क्लिप कसकर दबाएं)। कपड़े या सर्जिकल मास्क PM2.5 (${reading.pm25} µg/m³) नहीं रोक पाते। 2 वर्ष से छोटे शिशुओं को मास्क न पहनाएं—उन्हें सील किए गए कमरे में रखें।`
      : `At AQI ${reading.indianAqi} in ${cityLabel}, wear a well-sealed BIS/NIOSH-certified N95 or FFP2 mask outdoors—cloth and surgical masks cannot filter PM2.5 (${reading.pm25} µg/m³). Do not place tight masks on infants under 2; keep them in a draft-sealed indoor room.`;
  }

  if (
    lower.includes('diy') ||
    lower.includes('purifier') ||
    lower.includes('hepa') ||
    lower.includes('प्यूरीफायर')
  ) {
    return isHi
      ? `आपके घर की स्थिति (${profile.purifierStatus}) के अनुसार: ₹1,200 के रिप्लेसमेंट HEPA कार्ट्रिज को टेबल/बॉक्स फैन के पिछले हिस्से में टेप से चिपकाकर रात में बंद बेडरूम में चलाएं। साथ ही दरवाज़ों के नीचे गीला तौलिया लगाने से इनडोर PM2.5 50–65% तक कम हो सकता है।`
      : `For your purifier setup (${profile.purifierStatus}): tape a ₹1,200 replacement HEPA cartridge tightly onto the intake side of a standard box/table fan in a closed bedroom, and seal door gaps with damp rolled towels. Together they can cut indoor PM2.5 by 50–65%.`;
  }

  if (
    lower.includes('grap') ||
    lower.includes('school') ||
    lower.includes('car') ||
    lower.includes('स्कूल') ||
    lower.includes('कार')
  ) {
    return isHi
      ? `${cityLabel} में AQI ${reading.indianAqi} पर GRAP ${stage} लागू होता है। अनावश्यक डीज़ल/पेट्रोल सोलो यात्रा के बजाय मेट्रो या कारपूल चुनें (आपकी ${profile.dailyCommuteKm} किमी दैनिक यात्रा पर हर महीने हज़ारों रुपये व भारी CO2 बचता है) और सुबह की आउटडोर स्कूल गतिविधियों से बचें।`
      : `At AQI ${reading.indianAqi} in ${cityLabel}, GRAP ${stage} precautions apply. Shifting your ${profile.dailyCommuteKm} km daily commute from solo road travel to Metro or carpool avoids direct road-corridor NO2/PM2.5 spikes, and morning outdoor school sports should be moved indoors.`;
  }

  if (
    lower.includes('window') ||
    lower.includes('ventilat') ||
    lower.includes('walk') ||
    lower.includes('खिड़की') ||
    lower.includes('समय')
  ) {
    return isHi
      ? `${cityLabel} में सुबह 5:30–10:30 और शाम 6:00 के बाद स्मॉग सबसे घना रहता है। खिड़कियां केवल दोपहर 1:30 से 3:30 बजे के बीच 15–20 मिनट खोलें जब धूप से प्रदूषक परत ऊपर उठती है।`
      : `In ${cityLabel}, winter inversion traps maximum smog from 5:30–10:30 AM and after 6:00 PM. Keep windows sealed during those hours and limit brief cross-ventilation or essential errands to 1:30–3:30 PM.`;
  }

  return isHi
    ? `${cityLabel} में अभी AQI ${reading.indianAqi} (PM2.5: ${reading.pm25} µg/m³, लगभग ${cigs} सिगरेट/दिन) है। आपके परिवार की प्रोफ़ाइल के अनुसार: घर में सूखी झाड़ू व अगरबत्ती बंद रखें, दोपहर 1:30–3:30 बजे ही वेंटिलेशन करें, और बाहर निकलने पर N95 मास्क व मेट्रो का प्रयोग करें। आप मास्क, DIY प्यूरीफायर या GRAP नियमों के बारे में और पूछ सकते हैं।`
    : `${cityLabel} is currently at AQI ${reading.indianAqi} (PM2.5: ${reading.pm25} µg/m³, ~${cigs} cigarettes/day equivalent). Based on your profile (${profile.purifierStatus} purifier, ${profile.dailyCommuteKm} km commute): stop dry sweeping and indoor smoke, ventilate only between 1:30–3:30 PM, and use N95 masks or enclosed Metro transit outdoors. Ask me about masks, DIY HEPA setups, infants/elderly care, or GRAP rules!`;
}

/**
 * Context-aware VayuMitra chatbot service powered by server-side Gemini 2.5 Flash
 * with seamless deterministic fallback and zero secret exposure.
 */
export async function sendVayuMitraMessage(
  rawMessage: string,
  history: readonly ChatMessage[],
  rawProfile: HouseholdProfile,
  reading: AirQualityReading,
  language: Language
): Promise<ChatMessage> {
  const cleanMessage = sanitizeText(rawMessage, 500);
  const profile = validateHouseholdProfile(rawProfile);
  const fallbackReply = buildDeterministicChatReply(cleanMessage, profile, reading, language);

  const makeFallback = (): ChatMessage => ({
    id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role: 'assistant',
    text: fallbackReply,
    timestamp: new Date().toISOString(),
    source: 'deterministic',
  });

  if (!cleanMessage || !chatLimiter.recordCall()) {
    return makeFallback();
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GROUNDING_TIMEOUT_MS);

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        message: cleanMessage,
        history: history.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        profile,
        reading,
        language,
      }),
    });

    if (!response.ok) {
      return makeFallback();
    }

    const payload = (await response.json()) as { reply?: unknown; timestamp?: unknown };
    const cleanReply = sanitizeText(payload.reply, 1200);
    if (!cleanReply) {
      return makeFallback();
    }

    return {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: 'assistant',
      text: cleanReply,
      timestamp:
        typeof payload.timestamp === 'string'
          ? payload.timestamp
          : new Date().toISOString(),
      source: 'gemini',
    };
  } catch {
    return makeFallback();
  } finally {
    clearTimeout(timeoutId);
  }
}
