import React, { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { UI_COPY } from '../data/citiesAndPresets';
import type {
  AirQualityReading,
  Language,
  VayuAdviceResponse,
} from '../types/airQuality';
import {
  calculateCigaretteEquivalent,
  calculateImpactTotals,
  getAQICategory,
} from '../utils/impactCalculator';

interface ImpactDashboardProps {
  reading: AirQualityReading;
  advice: VayuAdviceResponse;
  language: Language;
  isFetchingAqi: boolean;
  isGeneratingAdvice: boolean;
  onRefreshLiveAqi: () => void;
  onOpenRwaModal: () => void;
}

export const ImpactDashboard: React.FC<ImpactDashboardProps> = React.memo(
  function ImpactDashboard({
    reading,
    advice,
    language,
    isFetchingAqi,
    isGeneratingAdvice,
    onRefreshLiveAqi,
    onOpenRwaModal,
  }) {
    const copy = UI_COPY[language];
    const [copiedLang, setCopiedLang] = useState<'en' | 'hi' | null>(null);

    const aqiMeta = useMemo(
      () => getAQICategory(reading.indianAqi),
      [reading.indianAqi]
    );

    const cigaretteCount = useMemo(
      () => calculateCigaretteEquivalent(reading.pm25, 1),
      [reading.pm25]
    );

    const whoRatio = useMemo(
      () => Math.max(0.1, Math.round((reading.pm25 / 15) * 10) / 10),
      [reading.pm25]
    );

    const totals = useMemo(
      () => calculateImpactTotals(advice.routineSwaps),
      [advice.routineSwaps]
    );

    const aqiPercent = Math.min(100, Math.round((reading.indianAqi / 500) * 100));

    const sourceLabel =
      reading.source === 'live'
        ? copy.sourceLive
        : reading.source === 'preset'
          ? copy.sourcePreset
          : copy.sourceFallback;

    const handleQuickCopy = async (lang: 'en' | 'hi') => {
      const text =
        lang === 'en'
          ? advice.rwaActionKit.whatsappNoticeEn
          : advice.rwaActionKit.whatsappNoticeHi;
      try {
        await navigator.clipboard.writeText(text);
        setCopiedLang(lang);
        setTimeout(() => setCopiedLang(null), 2200);
      } catch {
        setCopiedLang(null);
      }
    };

    return (
      <div className="space-y-6">
        {/* Live Hyper-Local AQI Telemetry Strip */}
        <section
          id="live-aqi"
          role="region"
          aria-labelledby="telemetry-heading"
          aria-busy={isFetchingAqi}
          className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                id="telemetry-heading"
                className="text-lg font-bold tracking-tight text-slate-900"
              >
                {language === 'hi' ? reading.cityNameHi : reading.cityNameEn}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                <span>{copy.liveTelemetryTitle}</span>
                <span aria-hidden="true"> · </span>
                <span>{sourceLabel}</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">
                  {new Date(reading.fetchedAt).toLocaleTimeString(
                    language === 'hi' ? 'hi-IN' : 'en-IN',
                    { hour: '2-digit', minute: '2-digit' }
                  )}
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={onRefreshLiveAqi}
              disabled={isFetchingAqi}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 sm:self-auto"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${isFetchingAqi ? 'animate-spin' : ''}`}
              />
              <span>{isFetchingAqi ? copy.fetchingLive : copy.refreshLiveAqi}</span>
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 divide-y divide-slate-200 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {/* Indian NAQI */}
            <div className="pb-4 pr-4 sm:pb-0">
              <p className="text-xs font-medium text-slate-500">{copy.indianAqiLabel}</p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono text-3xl font-bold tabular-nums text-slate-900">
                  {reading.indianAqi}
                </span>
                <span className={`text-xs font-bold ${aqiMeta.textClass}`}>
                  {language === 'hi' ? aqiMeta.labelHi : aqiMeta.labelEn}
                </span>
              </div>
              <div
                className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuenow={reading.indianAqi}
                aria-valuemin={0}
                aria-valuemax={500}
                aria-label="Indian NAQI level"
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${aqiPercent}%`,
                    backgroundColor: aqiMeta.barColorHex,
                  }}
                />
              </div>
              <p className="mt-1.5 font-mono text-xs tabular-nums text-slate-500">
                {copy.usAqiSublabel}: {reading.usAqi}
              </p>
            </div>

            {/* PM2.5 */}
            <div className="pb-4 pl-4 sm:px-4 sm:pb-0">
              <p className="text-xs font-medium text-slate-500">{copy.pm25Label}</p>
              <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-slate-900">
                {reading.pm25}
                <span className="ml-1 text-xs font-normal text-slate-500">µg/m³</span>
              </p>
              <p className="mt-2 font-mono text-xs tabular-nums text-slate-600">
                {whoRatio}
                {copy.whoRatioSuffix}
              </p>
            </div>

            {/* PM10 & NO2 */}
            <div className="pt-4 pr-4 sm:px-4 sm:pt-0">
              <p className="text-xs font-medium text-slate-500">{copy.pm10No2Label}</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-slate-900">
                {reading.pm10}
                <span className="ml-1 text-xs font-normal text-slate-500">PM10</span>
              </p>
              <p className="mt-2 font-mono text-xs tabular-nums text-slate-600">
                NO2: {reading.no2} µg/m³
              </p>
            </div>

            {/* Cigarette Equivalent */}
            <div className="pt-4 pl-4 sm:pt-0">
              <p className="text-xs font-medium text-slate-500">{copy.cigarettesLabel}</p>
              <p className="mt-1.5 font-mono text-3xl font-bold tabular-nums text-rose-800">
                {cigaretteCount}
              </p>
              <p className="mt-2 text-xs text-slate-600">{copy.cigarettesUnit}</p>
            </div>
          </div>
        </section>

        {/* 5 Modular Action Cards */}
        <div
          id="action-plan"
          aria-live="polite"
          aria-busy={isGeneratingAdvice}
          className="space-y-6"
        >
          {isGeneratingAdvice && (
            <div
              role="status"
              className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900"
            >
              {copy.generatingPlanBtn}
            </div>
          )}

          {/* CARD 1: Health & Exposure Risk Alert */}
          <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-baseline sm:justify-between">
              <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {copy.card1Title}
              </h3>
              <p className="text-xs text-slate-600">
                <span className={`font-bold ${aqiMeta.textClass}`}>
                  {advice.healthAlert.riskLevelLabel}
                </span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">
                  {copy.effectiveIndoorLabel}: {advice.healthAlert.effectiveIndoorPm25} µg/m³
                </span>
              </p>
            </div>

            <p className="mt-4 text-base font-semibold leading-snug text-slate-900">
              {advice.healthAlert.headline}
            </p>

            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-700">
              {advice.healthAlert.urgentPrecautions.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-400"
                  >
                    0{idx + 1}
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5 border-t border-slate-200 pt-4 text-sm text-slate-700">
              <span className="font-semibold text-slate-900">
                {copy.safeWindowLabel}:{' '}
              </span>
              <span>{advice.healthAlert.safeWindowAdvice}</span>
            </div>
          </article>

          {/* CARD 2: Low-Emission Daily Routine Swaps */}
          <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="border-b border-slate-200 pb-4">
              <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {copy.card2Title}
              </h3>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[580px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th scope="col" className="pb-3 pr-4">
                      {language === 'hi' ? 'प्रस्तावित बदलाव' : 'Recommended Swap'}
                    </th>
                    <th scope="col" className="pb-3 px-3 text-right">
                      {copy.co2SavedCol}
                    </th>
                    <th scope="col" className="pb-3 px-3 text-right">
                      {copy.pm25AvoidedCol}
                    </th>
                    <th scope="col" className="pb-3 pl-3 text-right">
                      {copy.moneySavedCol}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {advice.routineSwaps.map((swap) => (
                    <tr key={swap.id} className="align-top hover:bg-slate-50/70">
                      <td className="py-4 pr-4">
                        <p className="font-semibold text-slate-900">{swap.title}</p>
                        <p className="mt-1 text-xs text-slate-600">{swap.proposedSwap}</p>
                        <p className="mt-1 text-xs text-slate-500">{swap.impactNote}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-right font-mono text-sm font-semibold tabular-nums text-emerald-800">
                        {swap.co2SavedGramsPerDay.toLocaleString('en-IN')} g/day
                      </td>
                      <td className="whitespace-nowrap px-3 py-4 text-right font-mono text-sm font-semibold tabular-nums text-teal-800">
                        -{swap.pm25AvoidedUgPerM3} µg/m³
                      </td>
                      <td className="whitespace-nowrap py-4 pl-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                        ₹{swap.monthlyMoneySavedInr.toLocaleString('en-IN')}/mo
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold">
                    <td className="px-2 py-3 text-xs text-slate-700">
                      {copy.monthlyTotalsLabel}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-sm tabular-nums text-emerald-900">
                      {totals.monthlyCo2SavedKg} kg CO2/mo
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-sm tabular-nums text-teal-900">
                      -{totals.totalPm25AvoidedUgPerM3} µg/m³
                    </td>
                    <td className="whitespace-nowrap py-3 pl-3 pr-2 text-right font-mono text-sm tabular-nums text-slate-900">
                      ₹{totals.monthlyMoneySavedInr.toLocaleString('en-IN')}/mo
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </article>

          {/* CARD 3: Zero-Cost Indoor Air Quality (IAQ) Hacks */}
          <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="border-b border-slate-200 pb-4">
              <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {copy.card3Title}
              </h3>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2">
              {advice.indoorHacks.map((hack) => (
                <div key={hack.id} className="border-b border-slate-100 pb-4 last:border-b-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <h4 className="text-sm font-bold text-slate-900">{hack.title}</h4>
                    <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-teal-800">
                      {hack.costEstimate}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">
                    {hack.actionSteps}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    {hack.whyItWorks}
                  </p>
                </div>
              ))}
            </div>
          </article>

          {/* CARD 4: Direct Impact Explainer ("Why Your Choice Matters") */}
          <article className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="border-b border-slate-200 pb-4">
              <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                {copy.card4Title}
              </h3>
            </div>

            <div className="mt-4 divide-y divide-slate-200">
              {advice.impactExplainers.map((item) => (
                <div key={item.id} className="py-4 first:pt-0 last:pb-0">
                  <h4 className="text-sm font-bold text-slate-900">{item.choiceTitle}</h4>
                  <div className="mt-2.5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        {copy.lungEffectLabel}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700">
                        {item.lungHealthEffect}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        {copy.neighborhoodEffectLabel}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700">
                        {item.neighborhoodEmissionEffect}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </article>

          {/* CARD 5: Community & RWA Action Kit */}
          <article
            id="rwa-kit"
            className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  {copy.card5Title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {advice.rwaActionKit.societyHeading}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenRwaModal}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:self-auto"
              >
                <span>{copy.openRwaModalBtn}</span>
                <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              </button>
            </div>

            <pre className="mt-4 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-800">
              {language === 'hi'
                ? advice.rwaActionKit.whatsappNoticeHi
                : advice.rwaActionKit.whatsappNoticeEn}
            </pre>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleQuickCopy('en')}
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                {copiedLang === 'en' ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span>{copiedLang === 'en' ? copy.copiedLabel : copy.copyEnglishBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => handleQuickCopy('hi')}
                className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
              >
                {copiedLang === 'hi' ? (
                  <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                )}
                <span>{copiedLang === 'hi' ? copy.copiedLabel : copy.copyHindiBtn}</span>
              </button>
            </div>
          </article>
        </div>
      </div>
    );
  }
);
