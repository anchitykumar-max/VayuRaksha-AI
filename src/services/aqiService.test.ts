import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCENARIO_PRESETS } from '../data/citiesAndPresets';
import {
  buildFallbackReading,
  buildReadingFromPreset,
  clearAqiMemoryCache,
  fetchLiveAqi,
} from './aqiService';

beforeEach(() => {
  clearAqiMemoryCache();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('aqiService — fallback & preset builders', () => {
  it('builds valid fallback readings for Indian stations with computed CPCB NAQI', () => {
    const delhi = buildFallbackReading('delhi-anand-vihar');
    expect(delhi.cityId).toBe('delhi-anand-vihar');
    expect(delhi.source).toBe('fallback');
    expect(delhi.indianAqi).toBeGreaterThan(300);
    expect(delhi.pm25).toBeGreaterThan(0);

    const mumbai = buildFallbackReading('mumbai');
    expect(mumbai.cityId).toBe('mumbai');
    expect(mumbai.indianAqi).toBeLessThan(delhi.indianAqi);
  });

  it('builds accurate telemetry reading from a ScenarioPreset', () => {
    const preset = SCENARIO_PRESETS[0];
    const reading = buildReadingFromPreset(preset);
    expect(reading.cityId).toBe(preset.profile.cityId);
    expect(reading.indianAqi).toBe(preset.overrideReading.indianAqi);
    expect(reading.pm25).toBe(preset.overrideReading.pm25);
    expect(reading.severity).toBe('severe');
    expect(reading.source).toBe('preset');
  });
});

describe('aqiService — live Open-Meteo fetching, caching & error resilience', () => {
  it('fetches live Open-Meteo telemetry, computes Indian NAQI, and serves subsequent calls from memory cache', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        current: {
          pm2_5: 185,
          pm10: 290,
          nitrogen_dioxide: 64,
          us_aqi: 235,
        },
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const first = await fetchLiveAqi('gurugram', false);
    expect(first.source).toBe('live');
    expect(first.cityId).toBe('gurugram');
    expect(first.pm25).toBe(185);
    expect(first.pm10).toBe(290);
    expect(first.no2).toBe(64);
    expect(first.usAqi).toBe(235);
    expect(first.indianAqi).toBeGreaterThan(300);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const requestedUrl = new URL(String(mockFetch.mock.calls[0][0]));
    expect(requestedUrl.hostname).toBe('air-quality-api.open-meteo.com');
    expect(requestedUrl.searchParams.get('current')).toBe(
      'pm2_5,pm10,nitrogen_dioxide,us_aqi'
    );

    // Second call hits in-memory cache without refetching
    const cached = await fetchLiveAqi('gurugram', false);
    expect(cached).toEqual(first);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // forceRefresh bypasses cache
    await fetchLiveAqi('gurugram', true);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('clamps out-of-range negative or excessive Open-Meteo telemetry safely', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        current: {
          pm2_5: -45,
          pm10: 99999,
          nitrogen_dioxide: -10,
          us_aqi: 999,
        },
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const reading = await fetchLiveAqi('noida', true);
    expect(reading.source).toBe('live');
    expect(reading.pm25).toBe(0);
    expect(reading.pm10).toBe(1800);
    expect(reading.no2).toBe(0);
    expect(reading.usAqi).toBe(500);
    expect(reading.indianAqi).toBe(500);
  });

  it('falls back gracefully on malformed JSON payloads or missing current fields', async () => {
    const malformedPayloadFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ unexpected: 'shape' }),
    });
    vi.stubGlobal('fetch', malformedPayloadFetch);

    const fallback1 = await fetchLiveAqi('lucknow', true);
    expect(fallback1.source).toBe('fallback');
    expect(fallback1.cityId).toBe('lucknow');

    // Invalid JSON parse error
    const brokenJsonFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    });
    vi.stubGlobal('fetch', brokenJsonFetch);

    const fallback2 = await fetchLiveAqi('patna', true);
    expect(fallback2.source).toBe('fallback');
    expect(fallback2.cityId).toBe('patna');
  });

  it('falls back gracefully on HTTP 500 / 429 error responses', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: 'Service unavailable' }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const reading = await fetchLiveAqi('kolkata', true);
    expect(reading.source).toBe('fallback');
    expect(reading.cityId).toBe('kolkata');
  });

  it('aborts stalled requests via AbortController timeout and falls back cleanly', async () => {
    vi.useFakeTimers();

    const stalledFetch = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted due to timeout', 'AbortError'));
          });
        })
    );
    vi.stubGlobal('fetch', stalledFetch);

    const pending = fetchLiveAqi('delhi-rk-puram', true);
    // Advance beyond FETCH_TIMEOUT_MS (7000ms)
    await vi.advanceTimersByTimeAsync(7500);

    const result = await pending;
    expect(result.source).toBe('fallback');
    expect(result.cityId).toBe('delhi-rk-puram');
    expect(stalledFetch).toHaveBeenCalledTimes(1);
  });

  it('recovers cached AQI telemetry from AES-256 encrypted localStorage after memory cache reset', async () => {
    const store = new Map<string, string>();
    const mockStorage: Storage = {
      get length(): number {
        return store.size;
      },
      clear(): void {
        store.clear();
      },
      getItem(key: string): string | null {
        return store.has(key) ? (store.get(key) ?? null) : null;
      },
      key(index: number): string | null {
        return Array.from(store.keys())[index] ?? null;
      },
      removeItem(key: string): void {
        store.delete(key);
      },
      setItem(key: string, value: string): void {
        store.set(key, String(value));
      },
    };
    vi.stubGlobal('window', {
      localStorage: mockStorage,
      crypto: globalThis.crypto,
      location: { origin: 'https://vayuraksha.example' },
    });

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        current: {
          pm2_5: 140,
          pm10: 210,
          nitrogen_dioxide: 48,
          us_aqi: 195,
        },
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const live = await fetchLiveAqi('ghaziabad', false);
    expect(live.source).toBe('live');
    expect(mockFetch).toHaveBeenCalledTimes(1);

    // Clear in-memory cache; next call must hydrate from encrypted localStorage without network fetch
    clearAqiMemoryCache();
    const fromEncryptedStorage = await fetchLiveAqi('ghaziabad', false);
    expect(fromEncryptedStorage).toEqual(live);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('falls back cleanly on network rejection or null pm2_5 field', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const offline = await fetchLiveAqi('mumbai', true);
    expect(offline.source).toBe('fallback');
    expect(offline.cityId).toBe('mumbai');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ current: { pm2_5: null, pm10: 120 } }),
      })
    );
    const nullPm = await fetchLiveAqi('delhi-anand-vihar', true);
    expect(nullPm.source).toBe('fallback');
  });
});

