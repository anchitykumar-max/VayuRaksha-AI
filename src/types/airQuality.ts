export type Language = 'en' | 'hi';

export type CityId =
  | 'delhi-anand-vihar'
  | 'delhi-rk-puram'
  | 'gurugram'
  | 'noida'
  | 'ghaziabad'
  | 'lucknow'
  | 'mumbai'
  | 'kolkata'
  | 'patna';

export type VulnerableGroup =
  | 'infants'
  | 'elderly'
  | 'asthma_copd'
  | 'pregnant'
  | 'school_kids';

export type PurifierStatus = 'none' | 'budget_diy' | 'hepa';

export type CommuteMode = 'petrol_diesel_car' | 'two_wheeler' | 'metro_ev' | 'wfh';

export type IndoorHabit =
  | 'agarbatti_dhoop'
  | 'gas_no_chimney'
  | 'dry_sweeping'
  | 'peak_ventilation';

export type EnergyWasteHabit =
  | 'leaf_waste_burning'
  | 'diesel_backup'
  | 'unsegregated_waste'
  | 'composting_solar';

export type AQISeverityLevel =
  | 'good'
  | 'satisfactory'
  | 'moderate'
  | 'poor'
  | 'very_poor'
  | 'severe';

export interface CityStation {
  id: CityId;
  nameEn: string;
  nameHi: string;
  stateEn: string;
  stateHi: string;
  latitude: number;
  longitude: number;
  fallbackPm25: number;
  fallbackPm10: number;
  fallbackNo2: number;
  fallbackUsAqi: number;
}

export interface AirQualityReading {
  cityId: CityId;
  cityNameEn: string;
  cityNameHi: string;
  pm25: number;
  pm10: number;
  no2: number;
  usAqi: number;
  indianAqi: number;
  severity: AQISeverityLevel;
  source: 'live' | 'preset' | 'fallback';
  fetchedAt: string;
}

export interface HouseholdProfile {
  cityId: CityId;
  vulnerableGroups: VulnerableGroup[];
  purifierStatus: PurifierStatus;
  commuteMode: CommuteMode;
  dailyCommuteKm: number;
  indoorHabits: IndoorHabit[];
  energyWasteHabits: EnergyWasteHabit[];
  societyName: string;
}

export interface ScenarioPreset {
  id: string;
  shortTitleEn: string;
  shortTitleHi: string;
  subtitleEn: string;
  subtitleHi: string;
  targetAqiLabel: string;
  profile: HouseholdProfile;
  overrideReading: {
    pm25: number;
    pm10: number;
    no2: number;
    usAqi: number;
    indianAqi: number;
  };
}

export interface HealthRiskAlert {
  riskLevelLabel: string;
  headline: string;
  urgentPrecautions: string[];
  safeWindowAdvice: string;
  cigarettesEquivalent: number;
  effectiveIndoorPm25: number;
}

export interface RoutineSwap {
  id: string;
  title: string;
  currentHabit: string;
  proposedSwap: string;
  co2SavedGramsPerDay: number;
  pm25AvoidedUgPerM3: number;
  monthlyMoneySavedInr: number;
  impactNote: string;
}

export interface IndoorAirHack {
  id: string;
  title: string;
  actionSteps: string;
  costEstimate: string;
  whyItWorks: string;
}

export interface ImpactExplainer {
  id: string;
  choiceTitle: string;
  lungHealthEffect: string;
  neighborhoodEmissionEffect: string;
}

export interface RwaActionKit {
  societyHeading: string;
  whatsappNoticeEn: string;
  whatsappNoticeHi: string;
  actionChecklist: string[];
}

export interface VayuAdviceResponse {
  healthAlert: HealthRiskAlert;
  routineSwaps: RoutineSwap[];
  indoorHacks: IndoorAirHack[];
  impactExplainers: ImpactExplainer[];
  rwaActionKit: RwaActionKit;
  generatedBy: 'gemini' | 'deterministic';
  language: Language;
  generatedAt: string;
}

export interface ImpactTotals {
  dailyCo2SavedGrams: number;
  monthlyCo2SavedKg: number;
  totalPm25AvoidedUgPerM3: number;
  monthlyMoneySavedInr: number;
}

export interface AQICategoryMeta {
  severity: AQISeverityLevel;
  labelEn: string;
  labelHi: string;
  textClass: string;
  borderClass: string;
  surfaceClass: string;
  barColorHex: string;
}

export type SafeZoneCategory = 'all' | 'park' | 'metro' | 'shelter';

export interface GroundedPlace {
  id: string;
  title: string;
  uri: string;
  category: Exclude<SafeZoneCategory, 'all'>;
  note: string;
  reviewSnippets: string[];
}

export interface SafeZoneExplorerResult {
  cityId: CityId;
  cityLabel: string;
  summaryText: string;
  places: GroundedPlace[];
  source: 'google_maps_grounding' | 'verified_directory';
  fetchedAt: string;
}

export type GrapAdvisoryTopic = 'all' | 'restrictions' | 'schools' | 'weather';

export interface GroundedSourceLink {
  title: string;
  uri: string;
}

export interface GrapAdvisoryItem {
  id: string;
  topic: Exclude<GrapAdvisoryTopic, 'all'>;
  title: string;
  detail: string;
  effectiveLabel: string;
}

export interface GrapAdvisoryResult {
  cityId: CityId;
  grapStage: 'Stage I' | 'Stage II' | 'Stage III' | 'Stage IV' | 'Monitoring';
  headline: string;
  summaryText: string;
  advisories: GrapAdvisoryItem[];
  sources: GroundedSourceLink[];
  source: 'google_search_grounding' | 'cpcb_baseline';
  fetchedAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: 'gemini' | 'deterministic';
}

export interface EncryptionStatus {
  active: boolean;
  algorithm: 'AES-GCM-256' | 'XOR-FALLBACK';
  keyBits: 256 | 0;
}

