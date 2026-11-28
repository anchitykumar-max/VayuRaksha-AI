import { getCityById } from '../data/citiesAndPresets';
import type { AirQualityReading, CityId, ScenarioPreset } from '../types/airQuality';
import { calculateIndianAQI, getAQICategory } from '../utils/impactCalculator';
import { sanitizeNumber, secureStorage } from '../utils/security';

const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 7000;
const CACHE_KEY_PREFIX = 'aqi_station_';

interface CachedReading {
  reading: AirQualityReading;
  expiresAt: number;
}

interface OpenMeteoAirQualityPayload {
  current?: {
    pm2_5?: number;
    pm10?: number;
    nitrogen_dioxide?: number;
    us_aqi?: number;
  };
}

const memoryCache = new Map<CityId, CachedReading>();

export function buildFallbackReading(cityId: CityId): AirQualityReading {
  const station = getCityById(cityId);
  const indianAqi = calculateIndianAQI(
    station.fallbackPm25,
    station.fallbackPm10,
    station.fallbackNo2
  );
  const meta = getAQICategory(indianAqi);

  return {
    cityId: station.id,
    cityNameEn: station.nameEn,
    cityNameHi: station.nameHi,
    pm25: station.fallbackPm25,
    pm10: station.fallbackPm10,
    no2: station.fallbackNo2,
    usAqi: station.fallbackUsAqi,
    indianAqi,
    severity: meta.severity,
    source: 'fallback',
    fetchedAt: new Date().toISOString(),
  };
}

export function buildReadingFromPreset(preset: ScenarioPreset): AirQualityReading {
  const station = getCityById(preset.profile.cityId);
  const meta = getAQICategory(preset.overrideReading.indianAqi);

  return {
    cityId: station.id,
    cityNameEn: station.nameEn,
    cityNameHi: station.nameHi,
    pm25: preset.overrideReading.pm25,
    pm10: preset.overrideReading.pm10,
    no2: preset.overrideReading.no2,
    usAqi: preset.overrideReading.usAqi,
    indianAqi: preset.overrideReading.indianAqi,
    severity: meta.severity,
    source: 'preset',
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Fetches live hyper-local PM2.5, PM10, NO2, and US AQI from the free Open-Meteo
 * Air Quality API with in-memory + encrypted localStorage caching and AbortController timeout.
 */
export async function fetchLiveAqi(
  cityId: CityId,
  forceRefresh = false
): Promise<AirQualityReading> {
  const now = Date.now();
  const station = getCityById(cityId);

  if (!forceRefresh) {
    const inMem = memoryCache.get(cityId);
    if (inMem && inMem.expiresAt > now) {
      return inMem.reading;
    }

    const stored = await secureStorage.getItem<CachedReading>(`${CACHE_KEY_PREFIX}${cityId}`);
    if (stored && stored.expiresAt > now && stored.reading?.cityId === cityId) {
      memoryCache.set(cityId, stored);
      return stored.reading;
    }
  }

  const url = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
  url.searchParams.set('latitude', String(station.latitude));
  url.searchParams.set('longitude', String(station.longitude));
  url.searchParams.set('current', 'pm2_5,pm10,nitrogen_dioxide,us_aqi');
  url.searchParams.set('timezone', 'Asia/Kolkata');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const payload = (await response.json()) as OpenMeteoAirQualityPayload;
    const current = payload.current;
    if (!current || typeof current.pm2_5 !== 'number') {
      throw new Error('Malformed Open-Meteo telemetry payload');
    }

    const pm25 = sanitizeNumber(current.pm2_5, 0, 1200, station.fallbackPm25);
    const pm10 = sanitizeNumber(current.pm10, 0, 1800, station.fallbackPm10);
    const no2 = sanitizeNumber(current.nitrogen_dioxide, 0, 800, station.fallbackNo2);
    const usAqi = sanitizeNumber(current.us_aqi, 0, 500, station.fallbackUsAqi);
    const indianAqi = calculateIndianAQI(pm25, pm10, no2);
    const meta = getAQICategory(indianAqi);

    const reading: AirQualityReading = {
      cityId: station.id,
      cityNameEn: station.nameEn,
      cityNameHi: station.nameHi,
      pm25,
      pm10,
      no2,
      usAqi: Math.round(usAqi),
      indianAqi,
      severity: meta.severity,
      source: 'live',
      fetchedAt: new Date().toISOString(),
    };

    const entry: CachedReading = {
      reading,
      expiresAt: now + CACHE_TTL_MS,
    };
    memoryCache.set(cityId, entry);
    await secureStorage.setItem(`${CACHE_KEY_PREFIX}${cityId}`, entry);

    return reading;
  } catch {
    return buildFallbackReading(cityId);
  } finally {
    clearTimeout(timeoutId);
  }
}

export function clearAqiMemoryCache(): void {
  memoryCache.clear();
}
