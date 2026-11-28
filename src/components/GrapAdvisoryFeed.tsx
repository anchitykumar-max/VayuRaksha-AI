import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import {
  buildFallbackGrapAdvisory,
  fetchGrapAdvisoryWithSearchGrounding,
} from '../services/groundingService';
import type {
  AirQualityReading,
  CityId,
  GrapAdvisoryResult,
  GrapAdvisoryTopic,
  Language,
} from '../types/airQuality';

interface GrapAdvisoryFeedProps {
  selectedCityId: CityId;
  activeReading: AirQualityReading;
  language: Language;
}

const TOPIC_TABS: ReadonlyArray<{ id: GrapAdvisoryTopic; en: string; hi: string }> = [
  { id: 'all', en: 'All Advisories', hi: 'सभी अपडेट' },
  { id: 'restrictions', en: 'GRAP Restrictions', hi: 'GRAP प्रतिबंध' },
  { id: 'schools', en: 'School Closures', hi: 'स्कूल आदेश' },
  { id: 'weather', en: 'Wind & Smog', hi: 'हवा व मौसम' },
];

export const GrapAdvisoryFeed: React.FC<GrapAdvisoryFeedProps> = React.memo(
  function GrapAdvisoryFeed({ selectedCityId, activeReading, language }) {
    const isHi = language === 'hi';
    const [topic, setTopic] = useState<GrapAdvisoryTopic>('all');
    const [isLoading, setIsLoading] = useState(false);
    const [feed, setFeed] = useState<GrapAdvisoryResult>(() =>
      buildFallbackGrapAdvisory(selectedCityId, activeReading, language)
    );

    useEffect(() => {
      setFeed(buildFallbackGrapAdvisory(selectedCityId, activeReading, language));
    }, [selectedCityId, activeReading.indianAqi, language]);

    const handleFetchLiveFeed = useCallback(async () => {
      setIsLoading(true);
      try {
        const live = await fetchGrapAdvisoryWithSearchGrounding(
          selectedCityId,
          activeReading,
          language
        );
        setFeed(live);
      } finally {
        setIsLoading(false);
      }
    }, [selectedCityId, activeReading, language]);

    const visibleItems = useMemo(() => {
      if (topic === 'all') {
        return feed.advisories;
      }
      return feed.advisories.filter((item) => item.topic === topic);
    }, [feed.advisories, topic]);

    const stageColorClass =
      feed.grapStage === 'Stage IV' || feed.grapStage === 'Stage III'
        ? 'text-rose-900'
        : feed.grapStage === 'Stage II'
          ? 'text-orange-800'
          : 'text-amber-800';

    return (
      <section
        id="grap-feed"
        role="region"
        aria-labelledby="grap-feed-heading"
        aria-live="polite"
        aria-busy={isLoading}
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="grap-feed-heading"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              {isHi
                ? 'लाइव स्मॉग और GRAP परामर्श फ़ीड (Google Search Grounding)'
                : 'Live Smog & GRAP Advisory Feed'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              <span className={`font-bold ${stageColorClass}`}>{feed.grapStage}</span>
              <span aria-hidden="true"> · </span>
              <span>
                {feed.source === 'google_search_grounding'
                  ? isHi
                    ? 'Google Search ग्राउंडिंग सत्यापित'
                    : 'Google Search Grounding Verified'
                  : isHi
                    ? 'CPCB / CAQM आधार प्रोटोकॉल'
                    : 'CPCB / CAQM Baseline Protocol'}
              </span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">
                {new Date(feed.fetchedAt).toLocaleTimeString(isHi ? 'hi-IN' : 'en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleFetchLiveFeed()}
            disabled={isLoading}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60 sm:self-auto"
          >
            <RefreshCw
              aria-hidden="true"
              className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            />
            <span>
              {isLoading
                ? isHi
                  ? 'लाइव समाचार खोज रहा है...'
                  : 'Searching live updates...'
                : isHi
                  ? 'लाइव GRAP समाचार लाएं'
                  : 'Fetch Live Search Updates'}
            </span>
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
            {TOPIC_TABS.map((tab) => {
              const active = topic === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTopic(tab.id)}
                  className={`min-h-[36px] flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isHi ? tab.hi : tab.en}
                </button>
              );
            })}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <p className="text-sm font-bold text-slate-900">{feed.headline}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
              {feed.summaryText}
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {visibleItems.map((item) => (
              <div key={item.id} className="py-3.5 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <span className="font-mono text-xs font-medium text-slate-500">
                    {item.effectiveLabel}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700">{item.detail}</p>
              </div>
            ))}
          </div>

          {/* Verifiable Grounding Source Links */}
          <div className="border-t border-slate-200 pt-4">
            <p className="text-xs font-semibold text-slate-600">
              {isHi ? 'सत्यापित स्रोत लिंक' : 'Verifiable Source Links'}
            </p>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs">
              {feed.sources.map((src) => (
                <li key={src.uri}>
                  <a
                    href={src.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-teal-800 hover:underline"
                  >
                    <span>{src.title}</span>
                    <ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    );
  }
);
