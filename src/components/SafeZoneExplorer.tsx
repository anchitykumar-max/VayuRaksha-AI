import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Compass, ExternalLink, MapPin, Navigation, RefreshCw } from 'lucide-react';
import { getCityById } from '../data/citiesAndPresets';
import { buildFallbackReading, fetchLiveAqi } from '../services/aqiService';
import {
  buildFallbackSafeZones,
  fetchSafeZonesWithMapsGrounding,
} from '../services/groundingService';
import type {
  AirQualityReading,
  CityId,
  Language,
  SafeZoneCategory,
  SafeZoneExplorerResult,
} from '../types/airQuality';
import { getAQICategory } from '../utils/impactCalculator';

interface SafeZoneExplorerProps {
  selectedCityId: CityId;
  activeReading: AirQualityReading;
  language: Language;
  onSelectCity: (cityId: CityId) => void;
}

interface HotspotCoord {
  cityId: CityId;
  shortEn: string;
  shortHi: string;
  svgX: number;
  svgY: number;
}

// Five primary Indian AQI hotspot corridors plotted on an accurate India projection box
const HOTSPOT_CITIES: readonly HotspotCoord[] = [
  { cityId: 'delhi-anand-vihar', shortEn: 'New Delhi', shortHi: 'नई दिल्ली', svgX: 196, svgY: 108 },
  { cityId: 'gurugram', shortEn: 'Gurugram', shortHi: 'गुरुग्राम', svgX: 176, svgY: 126 },
  { cityId: 'noida', shortEn: 'Noida', shortHi: 'नोएडा', svgX: 218, svgY: 124 },
  { cityId: 'lucknow', shortEn: 'Lucknow', shortHi: 'लखनऊ', svgX: 266, svgY: 146 },
  { cityId: 'mumbai', shortEn: 'Mumbai', shortHi: 'मुंबई', svgX: 128, svgY: 256 },
];

const CATEGORY_TABS: ReadonlyArray<{ id: SafeZoneCategory; en: string; hi: string }> = [
  { id: 'all', en: 'All Safe Zones', hi: 'सभी सुरक्षित स्थान' },
  { id: 'park', en: 'Clean-Air Parks', hi: 'हरित पार्क' },
  { id: 'metro', en: 'Metro Stations', hi: 'मेट्रो स्टेशन' },
  { id: 'shelter', en: 'Indoor Shelters', hi: 'इनडोर शेल्टर' },
];

export const SafeZoneExplorer: React.FC<SafeZoneExplorerProps> = React.memo(
  function SafeZoneExplorer({ selectedCityId, activeReading, language, onSelectCity }) {
    const isHi = language === 'hi';
    const [category, setCategory] = useState<SafeZoneCategory>('all');
    const [isLoading, setIsLoading] = useState(false);
    const [geoStatus, setGeoStatus] = useState<string | null>(null);
    const [userCoords, setUserCoords] = useState<{ latitude: number; longitude: number } | null>(
      null
    );

    const [hotspotReadings, setHotspotReadings] = useState<Record<string, AirQualityReading>>(() => {
      const initial: Record<string, AirQualityReading> = {};
      for (const h of HOTSPOT_CITIES) {
        initial[h.cityId] = buildFallbackReading(h.cityId);
      }
      return initial;
    });

    const [explorerData, setExplorerData] = useState<SafeZoneExplorerResult>(() =>
      buildFallbackSafeZones(selectedCityId, activeReading, language)
    );

    // Fetch live Open-Meteo AQI for the 5 hotspot cities once on mount
    useEffect(() => {
      let mounted = true;
      void (async () => {
        const results = await Promise.all(
          HOTSPOT_CITIES.map((h) => fetchLiveAqi(h.cityId, false))
        );
        if (!mounted) {
          return;
        }
        const nextMap: Record<string, AirQualityReading> = {};
        for (const r of results) {
          nextMap[r.cityId] = r;
        }
        setHotspotReadings(nextMap);
      })();
      return () => {
        mounted = false;
      };
    }, []);

    // Keep explorer synchronized when city or language changes
    useEffect(() => {
      setExplorerData(buildFallbackSafeZones(selectedCityId, activeReading, language));
    }, [selectedCityId, activeReading.indianAqi, language]);

    const handleRefreshMapsGrounding = useCallback(
      async (overrideCoords?: { latitude: number; longitude: number } | null) => {
        setIsLoading(true);
        try {
          const result = await fetchSafeZonesWithMapsGrounding(
            selectedCityId,
            activeReading,
            language,
            overrideCoords !== undefined ? overrideCoords : userCoords
          );
          setExplorerData(result);
        } finally {
          setIsLoading(false);
        }
      },
      [selectedCityId, activeReading, language, userCoords]
    );

    const handleUseMyLocation = useCallback(() => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGeoStatus(
          isHi
            ? 'इस ब्राउज़र में जियोलोकेशन उपलब्ध नहीं है।'
            : 'Geolocation is not supported in this browser.'
        );
        return;
      }
      setGeoStatus(isHi ? 'स्थान प्राप्त किया जा रहा है...' : 'Detecting coordinates...');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          };
          setUserCoords(coords);
          setGeoStatus(
            isHi
              ? `सक्रिय स्थान: ${coords.latitude.toFixed(2)}°N, ${coords.longitude.toFixed(2)}°E`
              : `Using location: ${coords.latitude.toFixed(2)}°N, ${coords.longitude.toFixed(2)}°E`
          );
          void handleRefreshMapsGrounding(coords);
        },
        () => {
          setGeoStatus(
            isHi
              ? 'स्थान अनुमति अस्वीकृत — चयनित शहर के निर्देशांक उपयोग हो रहे हैं।'
              : 'Location permission declined — using selected city coordinates.'
          );
        },
        { timeout: 6000 }
      );
    }, [handleRefreshMapsGrounding, isHi]);

    const filteredPlaces = useMemo(() => {
      if (category === 'all') {
        return explorerData.places;
      }
      return explorerData.places.filter((p) => p.category === category);
    }, [explorerData.places, category]);

    const activeStation = getCityById(selectedCityId);

    const categoryLabel = (cat: 'park' | 'metro' | 'shelter'): string => {
      if (cat === 'park') return isHi ? 'हरित पार्क' : 'Clean-Air Park';
      if (cat === 'metro') return isHi ? 'मेट्रो स्टेशन' : 'Metro Transit';
      return isHi ? 'इनडोर शेल्टर' : 'Indoor Shelter';
    };

    return (
      <section
        id="safe-zones"
        role="region"
        aria-labelledby="safe-zones-heading"
        aria-busy={isLoading}
        className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2
              id="safe-zones-heading"
              className="text-lg font-bold tracking-tight text-slate-900"
            >
              {isHi
                ? 'Google Maps AQI हॉटस्पॉट और सुरक्षित क्षेत्र एक्सप्लोरर'
                : 'Google Maps AQI Hotspots & Safe-Zone Explorer'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              <span>
                {explorerData.source === 'google_maps_grounding'
                  ? isHi
                    ? 'Google Maps ग्राउंडिंग लाइव'
                    : 'Google Maps Grounding Live'
                  : isHi
                    ? 'सत्यापित सुरक्षित स्थान निर्देशिका'
                    : 'Verified Safe-Zone Directory'}
              </span>
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">
                {activeStation.latitude.toFixed(2)}°N, {activeStation.longitude.toFixed(2)}°E
              </span>
              {geoStatus && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{geoStatus}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUseMyLocation}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Navigation aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{isHi ? 'मेरा स्थान' : 'Near Me'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRefreshMapsGrounding()}
              disabled={isLoading}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
            >
              <RefreshCw
                aria-hidden="true"
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
              />
              <span>
                {isLoading
                  ? isHi
                    ? 'Maps खोज रहा है...'
                    : 'Querying Maps...'
                  : isHi
                    ? 'Google Maps से खोजें'
                    : 'Explore via Maps Grounding'}
              </span>
            </button>
          </div>
        </div>

        {/* 5-City Live Hotspot Strip (New Delhi, Gurugram, Noida, Lucknow, Mumbai) */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {HOTSPOT_CITIES.map((spot) => {
            const r =
              spot.cityId === selectedCityId
                ? activeReading
                : hotspotReadings[spot.cityId] ?? buildFallbackReading(spot.cityId);
            const meta = getAQICategory(r.indianAqi);
            const isSelected = selectedCityId === spot.cityId;

            return (
              <button
                key={spot.cityId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectCity(spot.cityId)}
                className={`flex min-h-[74px] flex-col justify-between rounded-lg border p-3 text-left transition-colors ${
                  isSelected
                    ? 'border-teal-700 bg-teal-50/70'
                    : 'border-slate-200 bg-slate-50/50 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span className="truncate text-xs font-semibold text-slate-900">
                  {isHi ? spot.shortHi : spot.shortEn}
                </span>
                <div className="mt-1.5 flex items-baseline justify-between gap-1">
                  <span className="font-mono text-lg font-bold tabular-nums text-slate-900">
                    {r.indianAqi}
                  </span>
                  <span className={`text-[11px] font-semibold ${meta.textClass}`}>
                    {isHi ? meta.labelHi : meta.labelEn}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Interactive Spatial Map + Grounded Safe-Zone Places */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Interactive India Hotspot Spatial Map */}
          <div className="lg:col-span-5">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
                <span className="font-semibold text-slate-800">
                  {isHi ? 'भारत AQI हॉटस्पॉट मानचित्र' : 'India AQI Hotspot Map'}
                </span>
                <span className="font-mono tabular-nums">
                  {isHi ? 'शहर चुनने के लिए क्लिक करें' : 'Click pin to focus'}
                </span>
              </div>

              <svg
                viewBox="0 0 400 360"
                role="img"
                aria-label={
                  isHi
                    ? 'नई दिल्ली, गुरुग्राम, नोएडा, लखनऊ और मुंबई के लिए लाइव AQI हॉटस्पॉट मानचित्र'
                    : 'Live AQI hotspot map covering New Delhi, Gurugram, Noida, Lucknow, and Mumbai'
                }
                className="h-auto w-full rounded-md border border-slate-200 bg-white"
              >
                {/* Subtle coordinate graticule */}
                <g stroke="#e2e8f0" strokeWidth="1" strokeDasharray="3 3">
                  <line x1="0" y1="90" x2="400" y2="90" />
                  <line x1="0" y1="180" x2="400" y2="180" />
                  <line x1="0" y1="270" x2="400" y2="270" />
                  <line x1="100" y1="0" x2="100" y2="360" />
                  <line x1="200" y1="0" x2="200" y2="360" />
                  <line x1="300" y1="0" x2="300" y2="360" />
                </g>

                {/* Stylized simplified India peninsula landmass silhouette */}
                <path
                  d="M168 24 L214 34 L236 68 L272 96 L326 116 L354 146 L322 178 L286 196 L248 248 L216 328 L192 340 L166 294 L132 246 L112 196 L78 164 L104 128 L138 92 L152 54 Z"
                  fill="#f8fafc"
                  stroke="#cbd5e1"
                  strokeWidth="1.5"
                />

                {/* Indo-Gangetic Winter Smog Basin corridor contour */}
                <ellipse
                  cx="236"
                  cy="132"
                  rx="78"
                  ry="32"
                  transform="rotate(14 236 132)"
                  fill="#fecdd3"
                  fillOpacity="0.28"
                  stroke="#fda4af"
                  strokeWidth="1"
                  strokeDasharray="4 3"
                />

                {/* Interactive Hotspot City Markers */}
                {HOTSPOT_CITIES.map((spot) => {
                  const r =
                    spot.cityId === selectedCityId
                      ? activeReading
                      : hotspotReadings[spot.cityId] ?? buildFallbackReading(spot.cityId);
                  const meta = getAQICategory(r.indianAqi);
                  const isSelected = selectedCityId === spot.cityId;
                  const radius = isSelected ? 11 : 8;

                  return (
                    <g
                      key={spot.cityId}
                      transform={`translate(${spot.svgX}, ${spot.svgY})`}
                      onClick={() => onSelectCity(spot.cityId)}
                      className="cursor-pointer"
                    >
                      <circle
                        r={radius + 9}
                        fill={meta.barColorHex}
                        fillOpacity={isSelected ? 0.22 : 0.12}
                      />
                      <circle
                        r={radius}
                        fill={meta.barColorHex}
                        stroke="#ffffff"
                        strokeWidth={isSelected ? 2.5 : 1.5}
                      />
                      <text
                        y={spot.cityId === 'gurugram' ? 24 : spot.cityId === 'noida' ? 24 : -15}
                        x={spot.cityId === 'gurugram' ? -18 : spot.cityId === 'noida' ? 18 : 0}
                        textAnchor="middle"
                        className="fill-slate-900 text-[10px] font-semibold"
                      >
                        {isHi ? spot.shortHi : spot.shortEn} ({r.indianAqi})
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  {isHi
                    ? 'उत्तर भारत गंगा-मैदान स्मॉग बेल्ट हाइलाइट'
                    : 'Indo-Gangetic smog corridor highlighted'}
                </span>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${activeStation.nameEn} parks and metro stations`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline"
                >
                  <Compass aria-hidden="true" className="h-3 w-3" />
                  <span>{isHi ? 'Google Maps में खोलें' : 'Open Area in Google Maps'}</span>
                </a>
              </div>
            </div>
          </div>

          {/* Right: Grounded Safe-Zone Summary & Verified Maps Links */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1">
              {CATEGORY_TABS.map((tab) => {
                const active = category === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(tab.id)}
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

            <p className="text-sm leading-relaxed text-slate-700">
              {explorerData.summaryText}
            </p>

            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
              {filteredPlaces.length === 0 ? (
                <div className="p-4 text-sm text-slate-600">
                  {isHi
                    ? 'इस श्रेणी के लिए स्थान लोड करने हेतु ऊपर "Google Maps से खोजें" दबाएं।'
                    : 'Click "Explore via Maps Grounding" above to discover places in this category.'}
                </div>
              ) : (
                filteredPlaces.map((place) => (
                  <div
                    key={place.id}
                    className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {place.title}
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {categoryLabel(place.category)}
                        </span>
                      </div>
                      {place.note && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {place.note}
                        </p>
                      )}
                      {place.reviewSnippets.length > 0 && (
                        <p className="mt-1 text-xs italic text-slate-500">
                          “{place.reviewSnippets[0]}”
                        </p>
                      )}
                    </div>

                    <a
                      href={place.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-50"
                    >
                      <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
                      <span>{isHi ? 'मैप देखें' : 'Google Maps'}</span>
                      <ExternalLink aria-hidden="true" className="h-3 w-3" />
                    </a>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }
);
