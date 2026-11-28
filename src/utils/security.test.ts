import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  RateLimiter,
  containsSensitiveSecret,
  debounce,
  decryptPayload,
  deobfuscatePayload,
  encryptPayload,
  getEncryptionStatus,
  isSafeExternalUrl,
  obfuscatePayload,
  redactSensitiveError,
  sanitizeNumber,
  sanitizeText,
  secureStorage,
  validateHouseholdProfile,
} from './security';

function createMockLocalStorage(): Storage {
  const store = new Map<string, string>();
  return {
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
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('security — XSS sanitization, URL safety & input validation', () => {
  it('strips script/style/iframe tags, HTML tags, event handlers, and dangerous URI schemes', () => {
    expect(sanitizeText('<script>alert("xss")</script>Greenwoods RWA')).toBe('Greenwoods RWA');
    expect(sanitizeText('<style>body{display:none}</style>Noida Sector 62')).toBe('Noida Sector 62');
    expect(sanitizeText('<iframe src="https://evil.test"></iframe>Safe')).toBe('Safe');
    expect(sanitizeText('<img src=x onerror=alert(1)>Sector 62')).toBe('Sector 62');
    expect(sanitizeText('onload=steal() Clean Text')).toBe('steal() Clean Text');
    expect(sanitizeText('javascript:alert(document.cookie) Hello')).toBe('alert(document.cookie) Hello');
    expect(sanitizeText('vbscript:msgbox(1) data:text/html,hi')).toBe('msgbox(1) text/html,hi');
    expect(sanitizeText('<b>Anand</b> <i>Vihar</i>')).toBe('Anand Vihar');
    expect(sanitizeText('Clean\u0000Name\u0007')).toBe('CleanName');
  });

  it('handles non-string inputs and enforces maxLength bounds including 0 (unlimited)', () => {
    expect(sanitizeText(null)).toBe('');
    expect(sanitizeText(undefined)).toBe('');
    expect(sanitizeText(12345)).toBe('');
    expect(sanitizeText('A'.repeat(200), 40)).toHaveLength(40);
    expect(sanitizeText('A'.repeat(150), 0)).toHaveLength(150);
  });

  it('clamps numeric inputs and guards against NaN/Infinity', () => {
    expect(sanitizeNumber(-25, 0, 100, 20)).toBe(0);
    expect(sanitizeNumber(500, 0, 100, 20)).toBe(100);
    expect(sanitizeNumber(Number.NaN, 0, 100, 20)).toBe(20);
    expect(sanitizeNumber(Number.POSITIVE_INFINITY, 0, 100, 20)).toBe(20);
    expect(sanitizeNumber('42.567', 0, 100, 20)).toBe(42.57);
  });

  it('validates HouseholdProfile against strict allowlists and handles null/invalid payloads', () => {
    const fromNull = validateHouseholdProfile(null);
    expect(fromNull.cityId).toBe('delhi-anand-vihar');
    expect(fromNull.purifierStatus).toBe('none');

    const validated = validateHouseholdProfile({
      cityId: 'invalid-city',
      vulnerableGroups: ['elderly', 'injected_role', 'elderly'],
      purifierStatus: 'quantum_purifier',
      commuteMode: 'jetpack',
      dailyCommuteKm: -999,
      indoorHabits: ['dry_sweeping', '<script>evil()</script>'],
      energyWasteHabits: ['leaf_waste_burning'],
      societyName: '<script>steal()</script>Parkview RWA',
    });

    expect(validated.cityId).toBe('delhi-anand-vihar');
    expect(validated.vulnerableGroups).toEqual(['elderly']);
    expect(validated.purifierStatus).toBe('none');
    expect(validated.commuteMode).toBe('petrol_diesel_car');
    expect(validated.dailyCommuteKm).toBe(0);
    expect(validated.indoorHabits).toEqual(['dry_sweeping']);
    expect(validated.societyName).toBe('Parkview RWA');

    const validFull = validateHouseholdProfile({
      cityId: 'mumbai',
      vulnerableGroups: ['infants', 'pregnant'],
      purifierStatus: 'hepa',
      commuteMode: 'metro_ev',
      dailyCommuteKm: 32,
      indoorHabits: ['gas_no_chimney'],
      energyWasteHabits: ['composting_solar'],
      societyName: 'BKC Greens',
    });
    expect(validFull.cityId).toBe('mumbai');
    expect(validFull.purifierStatus).toBe('hepa');
    expect(validFull.commuteMode).toBe('metro_ev');
    expect(validFull.dailyCommuteKm).toBe(32);
  });

  it('validates external Grounding URLs strictly and rejects javascript:, data:, vbscript:, file:, and oversized URLs', () => {
    expect(isSafeExternalUrl('https://maps.google.com/?q=Lodhi+Gardens')).toBe(true);
    expect(isSafeExternalUrl('http://caqm.nic.in/')).toBe(true);
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalUrl('JAVASCRIPT:void(0)')).toBe(false);
    expect(isSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeExternalUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeExternalUrl('file:///etc/passwd')).toBe(false);
    expect(isSafeExternalUrl('')).toBe(false);
    expect(isSafeExternalUrl(`https://example.com/${'a'.repeat(2100)}`)).toBe(false);
    expect(isSafeExternalUrl('not-a-valid-url')).toBe(false);
    expect(isSafeExternalUrl(null)).toBe(false);
  });
});

describe('security — Anti-Leak Shield error redaction', () => {
  const syntheticGoogleKey = 'AIza' + 'SyD9876543210abcdefghijkLMNOPQ';
  const syntheticSkKey = 'sk-' + '1234567890abcdef1234567890';
  const syntheticGhToken = 'ghp_' + 'abcdefghij1234567890ABCD';

  it('detects accidental API keys, tokens, and env assignments', () => {
    expect(containsSensitiveSecret('')).toBe(false);
    expect(containsSensitiveSecret(syntheticGoogleKey)).toBe(true);
    expect(containsSensitiveSecret(syntheticSkKey)).toBe(true);
    expect(containsSensitiveSecret(syntheticGhToken)).toBe(true);
    expect(containsSensitiveSecret('Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')).toBe(true);
    expect(containsSensitiveSecret('GEMINI_API_KEY=secret_value_12345')).toBe(true);
    expect(containsSensitiveSecret('VITE_GEMINI_API_KEY=secret_value_12345')).toBe(true);
    expect(containsSensitiveSecret('Normal AQI reading 320 in Gurugram')).toBe(false);
  });

  it('redacts keys, tokens, and env vars from frontend error messages and handles non-Error inputs', () => {
    const leaked = new Error(
      `Request failed with key ${syntheticGoogleKey} using process.env.GEMINI_API_KEY`
    );
    const safeMsg = redactSensitiveError(leaked, 'Fallback safe error');
    expect(safeMsg).toBe('Fallback safe error');
    expect(safeMsg).not.toContain('AIza');
    expect(safeMsg).not.toContain('GEMINI_API_KEY');

    expect(redactSensitiveError(`Token ${syntheticSkKey} invalid`, 'Safe fallback')).toBe(
      'Safe fallback'
    );
    expect(redactSensitiveError(null, 'Default fallback')).toBe('Default fallback');
    expect(redactSensitiveError('   ', 'Default fallback')).toBe('Default fallback');

    const safeOrdinary = redactSensitiveError(new Error('Network timeout while fetching AQI'));
    expect(safeOrdinary).toBe('Network timeout while fetching AQI');
  });
});

describe('security — RateLimiter throttling, debounce & 256-Bit AES-GCM storage', () => {
  it('enforces sliding-window rate limits, throttling retryAfterMs, and reset()', () => {
    const limiter = new RateLimiter(2, 1000);
    expect(limiter.canProceed(1000)).toBe(true);
    expect(limiter.getRetryAfterMs(1000)).toBe(0);
    expect(limiter.recordCall(1000)).toBe(true);
    expect(limiter.recordCall(1200)).toBe(true);
    expect(limiter.canProceed(1400)).toBe(false);
    expect(limiter.recordCall(1400)).toBe(false);
    expect(limiter.getRetryAfterMs(1400)).toBe(600);

    // After sliding window expires
    expect(limiter.canProceed(2050)).toBe(true);
    expect(limiter.recordCall(2050)).toBe(true);

    // Reset clears quota immediately
    limiter.reset();
    expect(limiter.canProceed(2050)).toBe(true);
    expect(limiter.getRetryAfterMs(2050)).toBe(0);
  });

  it('debounces rapid calls so only the final invocation fires after delayMs', () => {
    vi.useFakeTimers();
    const spy = vi.fn();
    const debounced = debounce(spy, 250);

    debounced('first');
    debounced('second');
    debounced('third');

    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(249);
    expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith('third');
  });

  it('obfuscates and restores payloads cleanly when XOR fallback is invoked', () => {
    const original = JSON.stringify({ city: 'noida', society: 'Greenwoods RWA' });
    const encoded = obfuscatePayload(original, 'test-salt');
    expect(encoded.startsWith('xor1:')).toBe(true);
    expect(encoded).not.toContain('Greenwoods');
    expect(deobfuscatePayload(encoded, 'test-salt')).toBe(original);
    expect(deobfuscatePayload('corrupted-payload', 'test-salt')).toBeNull();
    expect(deobfuscatePayload('xor1:%%%invalid-base64%%%', 'test-salt')).toBeNull();
  });

  it('encrypts with Web Crypto 256-bit AES-GCM using unique random salts/IVs and rejects tampering', async () => {
    const status = getEncryptionStatus();
    expect(status.active).toBe(true);
    expect(status.algorithm).toBe('AES-GCM-256');
    expect(status.keyBits).toBe(256);

    const original = JSON.stringify({ pm25: 385, language: 'hi', society: 'आनंद विहार' });
    const enc1 = await encryptPayload(original, 'unit-test-passphrase');
    const enc2 = await encryptPayload(original, 'unit-test-passphrase');

    expect(enc1.startsWith('aes256:')).toBe(true);
    expect(enc2.startsWith('aes256:')).toBe(true);
    expect(enc1).not.toBe(enc2);
    expect(enc1).not.toContain('385');
    expect(enc1).not.toContain('आनंद');

    expect(await decryptPayload(enc1, 'unit-test-passphrase')).toBe(original);
    expect(await decryptPayload(enc2, 'unit-test-passphrase')).toBe(original);
    expect(await decryptPayload(obfuscatePayload(original, 'unit-test-passphrase'), 'unit-test-passphrase')).toBe(original);

    // Wrong passphrase, tampered ciphertext, short envelope, or unknown prefix must return null
    expect(await decryptPayload(enc1, 'wrong-passphrase')).toBeNull();
    const tampered = `${enc1.slice(0, -4)}AAAA`;
    expect(await decryptPayload(tampered, 'unit-test-passphrase')).toBeNull();
    expect(await decryptPayload('aes256:c2hvcnQ=', 'unit-test-passphrase')).toBeNull();
    expect(await decryptPayload('unknown:payload', 'unit-test-passphrase')).toBeNull();
  });

  it('persists, reads, removes, and wipes AES-256 encrypted localStorage entries cleanly', async () => {
    const mockStorage = createMockLocalStorage();
    vi.stubGlobal('window', {
      localStorage: mockStorage,
      crypto: globalThis.crypto,
      location: { origin: 'https://vayuraksha.example' },
    });

    mockStorage.setItem('unrelated_app_key', 'keep-me');
    mockStorage.setItem('vayuraksha_enc_v1_legacy', 'legacy-entry');

    await secureStorage.setItem('prefs', { cityId: 'noida', society: 'Greenwoods' });
    const rawStored = mockStorage.getItem('vayuraksha_aes256_v2_prefs');
    expect(rawStored).toBeTruthy();
    expect(rawStored?.startsWith('aes256:')).toBe(true);
    expect(rawStored).not.toContain('Greenwoods');

    const loaded = await secureStorage.getItem<{ cityId: string; society: string }>('prefs');
    expect(loaded).toEqual({ cityId: 'noida', society: 'Greenwoods' });

    // Corrupted localStorage entry fails gracefully to null
    mockStorage.setItem('vayuraksha_aes256_v2_corrupt', 'aes256:bad_data');
    expect(await secureStorage.getItem('corrupt')).toBeNull();
    expect(await secureStorage.getItem('missing_key')).toBeNull();

    // removeItem deletes single key
    secureStorage.removeItem('prefs');
    expect(await secureStorage.getItem('prefs')).toBeNull();

    // clearAll wipes both v2 AES and v1 legacy entries while preserving unrelated keys
    await secureStorage.setItem('cache', { aqi: 340 });
    secureStorage.clearAll();
    expect(mockStorage.getItem('vayuraksha_aes256_v2_cache')).toBeNull();
    expect(mockStorage.getItem('vayuraksha_enc_v1_legacy')).toBeNull();
    expect(mockStorage.getItem('unrelated_app_key')).toBe('keep-me');
  });

  it('handles empty strings, undefined/primitive fallbacks, SSR storage absence, and non-SubtleCrypto fallback cleanly', async () => {
    expect(sanitizeText('')).toBe('');
    expect(sanitizeText('   \t\n  ')).toBe('');
    expect(sanitizeNumber(undefined, 0, 100, 25)).toBe(25);
    expect(sanitizeNumber('abc', 0, 100, 25)).toBe(25);

    const fromPrimitive = validateHouseholdProfile('invalid-string');
    expect(fromPrimitive.cityId).toBe('delhi-anand-vihar');

    const fromNonArrays = validateHouseholdProfile({
      vulnerableGroups: 'not-an-array',
      indoorHabits: null,
      energyWasteHabits: 42,
    });
    expect(fromNonArrays.vulnerableGroups).toEqual(['elderly', 'infants']);
    expect(fromNonArrays.indoorHabits).toEqual(['dry_sweeping', 'gas_no_chimney']);
    expect(fromNonArrays.energyWasteHabits).toEqual(['leaf_waste_burning']);

    // RateLimiter constructor clamps invalid bounds safely
    const minLimiter = new RateLimiter(0, 0);
    expect(minLimiter.recordCall(1000)).toBe(true);
    expect(minLimiter.recordCall(1001)).toBe(false);

    // SSR/non-browser secureStorage safety when window is undefined
    vi.stubGlobal('window', undefined);
    await expect(secureStorage.setItem('ssr_key', { ok: true })).resolves.toBeUndefined();
    await expect(secureStorage.getItem('ssr_key')).resolves.toBeNull();
    expect(() => secureStorage.removeItem('ssr_key')).not.toThrow();
    expect(() => secureStorage.clearAll()).not.toThrow();

    // Graceful XOR fallback when Web Crypto subtle is unavailable
    vi.stubGlobal('crypto', {});
    expect(getEncryptionStatus()).toEqual({
      active: false,
      algorithm: 'XOR-FALLBACK',
      keyBits: 0,
    });
    const fallbackEnc = await encryptPayload('{"aqi":410}', 'fallback-salt');
    expect(fallbackEnc.startsWith('xor1:')).toBe(true);
    expect(await decryptPayload(fallbackEnc, 'fallback-salt')).toBe('{"aqi":410}');
    expect(await decryptPayload('aes256:unavailable', 'fallback-salt')).toBeNull();
  });
});

