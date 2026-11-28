import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { GrapAdvisoryFeed } from './components/GrapAdvisoryFeed';
import { Header } from './components/Header';
import { ImpactDashboard } from './components/ImpactDashboard';
import { ProfilerForm } from './components/ProfilerForm';
import { ScenarioBar } from './components/ScenarioBar';
import { SCENARIO_PRESETS, UI_COPY } from './data/citiesAndPresets';
import {
  buildReadingFromPreset,
  clearAqiMemoryCache,
  fetchLiveAqi,
} from './services/aqiService';
import {
  buildDeterministicAdvice,
  generateVayuAdvice,
} from './services/geminiService';
import type {
  AirQualityReading,
  CityId,
  HouseholdProfile,
  Language,
  ScenarioPreset,
  VayuAdviceResponse,
} from './types/airQuality';
import {
  getEncryptionStatus,
  secureStorage,
  validateHouseholdProfile,
} from './utils/security';

const SafeZoneExplorer = lazy(() =>
  import('./components/SafeZoneExplorer').then((mod) => ({
    default: mod.SafeZoneExplorer,
  }))
);

const CommunityModal = lazy(() =>
  import('./components/CommunityModal').then((mod) => ({
    default: mod.CommunityModal,
  }))
);

const VayuMitraChat = lazy(() =>
  import('./components/VayuMitraChat').then((mod) => ({
    default: mod.VayuMitraChat,
  }))
);

const PREFERENCES_STORAGE_KEY = 'user_preferences';

interface StoredPreferences {
  language: Language;
  profile: HouseholdProfile;
  activePresetId: string | null;
}

const DEFAULT_PRESET = SCENARIO_PRESETS[0];

export default function App(): React.JSX.Element {
  const [language, setLanguage] = useState<Language>('en');
  const [activePresetId, setActivePresetId] = useState<string | null>(DEFAULT_PRESET.id);
  const [profile, setProfile] = useState<HouseholdProfile>(() =>
    validateHouseholdProfile(DEFAULT_PRESET.profile)
  );
  const [reading, setReading] = useState<AirQualityReading>(() =>
    buildReadingFromPreset(DEFAULT_PRESET)
  );
  const [advice, setAdvice] = useState<VayuAdviceResponse>(() =>
    buildDeterministicAdvice(
      DEFAULT_PRESET.profile,
      buildReadingFromPreset(DEFAULT_PRESET),
      'en'
    )
  );
  const [isFetchingAqi, setIsFetchingAqi] = useState(false);
  const [isGeneratingAdvice, setIsGeneratingAdvice] = useState(false);
  const [isRwaModalOpen, setIsRwaModalOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const encryptionStatus = useMemo(() => getEncryptionStatus(), []);
  const copy = UI_COPY[language];

  // Keep <html lang="..."> synchronized for screen readers
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  // Hydrate 256-bit AES-GCM encrypted local preferences on mount
  useEffect(() => {
    let active = true;
    void (async () => {
      const saved = await secureStorage.getItem<StoredPreferences>(PREFERENCES_STORAGE_KEY);
      if (!active || !saved) {
        return;
      }
      const nextLang: Language = saved.language === 'hi' ? 'hi' : 'en';
      const nextProfile = validateHouseholdProfile(saved.profile);
      setLanguage(nextLang);
      setProfile(nextProfile);
      setActivePresetId(typeof saved.activePresetId === 'string' ? saved.activePresetId : null);

      const matchedPreset = SCENARIO_PRESETS.find((p) => p.id === saved.activePresetId);
      const nextReading = matchedPreset
        ? buildReadingFromPreset(matchedPreset)
        : await fetchLiveAqi(nextProfile.cityId);

      if (!active) {
        return;
      }
      setReading(nextReading);
      setAdvice(buildDeterministicAdvice(nextProfile, nextReading, nextLang));
    })();

    return () => {
      active = false;
    };
  }, []);

  // Persist user preferences in 256-bit AES-GCM encrypted localStorage
  useEffect(() => {
    const payload: StoredPreferences = {
      language,
      profile,
      activePresetId,
    };
    void secureStorage.setItem(PREFERENCES_STORAGE_KEY, payload);
  }, [language, profile, activePresetId]);

  const runAdviceGeneration = useCallback(
    async (
      targetProfile: HouseholdProfile,
      targetReading: AirQualityReading,
      targetLanguage: Language
    ): Promise<void> => {
      setAdvice(buildDeterministicAdvice(targetProfile, targetReading, targetLanguage));
      setIsGeneratingAdvice(true);
      try {
        const result = await generateVayuAdvice(targetProfile, targetReading, targetLanguage);
        setAdvice(result);
      } finally {
        setIsGeneratingAdvice(false);
      }
    },
    []
  );

  const handleLanguageChange = useCallback(
    (nextLang: Language): void => {
      if (nextLang === language) {
        return;
      }
      setLanguage(nextLang);
      void runAdviceGeneration(profile, reading, nextLang);
    },
    [language, profile, reading, runAdviceGeneration]
  );

  const handleSelectPreset = useCallback(
    (preset: ScenarioPreset): void => {
      const cleanProfile = validateHouseholdProfile(preset.profile);
      const presetReading = buildReadingFromPreset(preset);
      setActivePresetId(preset.id);
      setProfile(cleanProfile);
      setReading(presetReading);
      setStatusNotice(null);
      void runAdviceGeneration(cleanProfile, presetReading, language);
    },
    [language, runAdviceGeneration]
  );

  const handleProfileChange = useCallback((nextProfile: HouseholdProfile): void => {
    setActivePresetId(null);
    setProfile(nextProfile);
  }, []);

  const handleCityChange = useCallback(
    async (cityId: CityId): Promise<void> => {
      const nextProfile: HouseholdProfile = { ...profile, cityId };
      setActivePresetId(null);
      setProfile(nextProfile);
      setIsFetchingAqi(true);
      try {
        const liveReading = await fetchLiveAqi(cityId, false);
        setReading(liveReading);
        setAdvice(buildDeterministicAdvice(nextProfile, liveReading, language));
      } finally {
        setIsFetchingAqi(false);
      }
    },
    [profile, language]
  );

  const handleRefreshLiveAqi = useCallback(async (): Promise<void> => {
    setIsFetchingAqi(true);
    setActivePresetId(null);
    try {
      const liveReading = await fetchLiveAqi(profile.cityId, true);
      setReading(liveReading);
      await runAdviceGeneration(profile, liveReading, language);
    } finally {
      setIsFetchingAqi(false);
    }
  }, [profile, language, runAdviceGeneration]);

  const handleGeneratePlan = useCallback((): void => {
    void runAdviceGeneration(profile, reading, language);
  }, [profile, reading, language, runAdviceGeneration]);

  const handleWipeEncryptedData = useCallback((): void => {
    secureStorage.clearAll();
    clearAqiMemoryCache();
    const resetProfile = validateHouseholdProfile(DEFAULT_PRESET.profile);
    const resetReading = buildReadingFromPreset(DEFAULT_PRESET);
    setLanguage('en');
    setActivePresetId(DEFAULT_PRESET.id);
    setProfile(resetProfile);
    setReading(resetReading);
    setAdvice(buildDeterministicAdvice(resetProfile, resetReading, 'en'));
    setStatusNotice(UI_COPY.en.dataClearedNotice);
    setTimeout(() => setStatusNotice(null), 4500);
  }, []);

  const handleOpenRwaModal = useCallback((): void => {
    setIsRwaModalOpen(true);
  }, []);

  const handleCloseRwaModal = useCallback((): void => {
    setIsRwaModalOpen(false);
  }, []);

  return (
    <div id="top" lang={language === 'hi' ? 'hi' : 'en'} className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-slate-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {language === 'hi' ? 'मुख्य सामग्री पर जाएं' : 'Skip to main content'}
      </a>

      <Header
        language={language}
        isGenerating={isGeneratingAdvice}
        encryptionStatus={encryptionStatus}
        onGeneratePlan={handleGeneratePlan}
        onWipeEncryptedData={handleWipeEncryptedData}
      />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-[1360px] space-y-6 px-4 py-6 pb-20 sm:px-6 lg:px-8 lg:py-8"
      >
        {/* Workspace Toolbar: Page Title + Bilingual Switch */}
        <section
          role="region"
          aria-label="Workspace controls"
          className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between"
        >
          <div className="max-w-2xl">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {language === 'hi'
                ? 'शहरी वायु गुणवत्ता और सर्दी स्मॉग सहायक'
                : 'Urban Air Quality & Winter Smog Assistant'}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 sm:text-base">
              {language === 'hi'
                ? 'भारतीय परिवारों और RWA के लिए लाइव AQI निगरानी, Google Maps सुरक्षित क्षेत्र, GRAP अपडेट, कम-उत्सर्जन दैनिक विकल्प और शून्य-लागत इनडोर उपाय।'
                : 'Hyper-local Indian AQI monitoring, Google Maps safe-zone discovery, live GRAP advisories, quantified low-emission swaps, and zero-cost indoor fixes.'}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 md:hidden">
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{copy.aesBadgeLabel}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Language switch"
              className="inline-flex rounded-lg border border-slate-200 bg-white p-1"
            >
              <button
                type="button"
                aria-pressed={language === 'en'}
                onClick={() => handleLanguageChange('en')}
                className={`min-h-[36px] whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  language === 'en'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                English
              </button>
              <button
                type="button"
                aria-pressed={language === 'hi'}
                onClick={() => handleLanguageChange('hi')}
                className={`min-h-[36px] whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  language === 'hi'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>
        </section>

        {statusNotice && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            {statusNotice}
          </div>
        )}

        {/* 4 Real-Life Scenario Presets */}
        <ScenarioBar
          language={language}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
        />

        {/* 2-Column Enterprise Dashboard Grid */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <ProfilerForm
              profile={profile}
              language={language}
              isGenerating={isGeneratingAdvice}
              onChangeProfile={handleProfileChange}
              onCityChange={handleCityChange}
              onSubmit={handleGeneratePlan}
            />
          </div>

          <div className="space-y-6 lg:col-span-8">
            <ImpactDashboard
              reading={reading}
              advice={advice}
              language={language}
              isFetchingAqi={isFetchingAqi}
              isGeneratingAdvice={isGeneratingAdvice}
              onRefreshLiveAqi={handleRefreshLiveAqi}
              onOpenRwaModal={handleOpenRwaModal}
            />

            {/* Live Smog & GRAP Advisory Feed (Google Search Grounding) */}
            <GrapAdvisoryFeed
              selectedCityId={profile.cityId}
              activeReading={reading}
              language={language}
            />
          </div>
        </div>

        {/* Lazy-Loaded Interactive Google Maps AQI & Safe-Zone Explorer */}
        <Suspense
          fallback={
            <section
              role="region"
              aria-busy="true"
              aria-label="Loading Safe-Zone Explorer"
              className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600"
            >
              {language === 'hi'
                ? 'सुरक्षित क्षेत्र मानचित्र लोड हो रहा है...'
                : 'Loading interactive AQI hotspot map & safe zones...'}
            </section>
          }
        >
          <SafeZoneExplorer
            selectedCityId={profile.cityId}
            activeReading={reading}
            language={language}
            onSelectCity={(cityId) => void handleCityChange(cityId)}
          />
        </Suspense>
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1360px] flex-col gap-2 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>{copy.footerAttribution}</p>
          <p>{copy.footerDisclaimer}</p>
        </div>
      </footer>

      {isRwaModalOpen && (
        <Suspense fallback={null}>
          <CommunityModal
            isOpen={isRwaModalOpen}
            language={language}
            rwaKit={advice.rwaActionKit}
            onClose={handleCloseRwaModal}
          />
        </Suspense>
      )}

      {/* Lazy-Loaded Context-Aware VayuMitra AI Chatbot */}
      <Suspense fallback={null}>
        <VayuMitraChat
          profile={profile}
          reading={reading}
          language={language}
        />
      </Suspense>
    </div>
  );
}
