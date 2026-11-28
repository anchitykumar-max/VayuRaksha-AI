import { describe, expect, it } from 'vitest';
import {
  RateLimiter,
  containsSensitiveSecret,
  decryptPayload,
  deobfuscatePayload,
  encryptPayload,
  getEncryptionStatus,
  isSafeExternalUrl,
  obfuscatePayload,
  redactSensitiveError,
  sanitizeNumber,
  sanitizeText,
  validateHouseholdProfile,
} from './security';

describe('security — XSS sanitization & input validation', () => {
  it('strips script tags, HTML tags, event handlers, and javascript: URIs', () => {
    expect(sanitizeText('<script>alert("xss")</script>Greenwoods RWA')).toBe('Greenwoods RWA');
    expect(sanitizeText('<img src=x onerror=alert(1)>Sector 62')).toBe('Sector 62');
    expect(sanitizeText('javascript:alert(document.cookie) Hello')).toBe('alert(document.cookie) Hello');
    expect(sanitizeText('<b>Anand</b> <i>Vihar</i>')).toBe('Anand Vihar');
    expect(sanitizeText('Clean\u0000Name\u0007')).toBe('CleanName');
  });

  it('handles non-string inputs and enforces maxLength bounds', () => {
    expect(sanitizeText(null)).toBe('');
    expect(sanitizeText(undefined)).toBe('');
    expect(sanitizeText(12345)).toBe('');
    expect(sanitizeText('A'.repeat(200), 40)).toHaveLength(40);
  });

  it('clamps numeric inputs and guards against NaN/Infinity', () => {
    expect(sanitizeNumber(-25, 0, 100, 20)).toBe(0);
    expect(sanitizeNumber(500, 0, 100, 20)).toBe(100);
    expect(sanitizeNumber(Number.NaN, 0, 100, 20)).toBe(20);
    expect(sanitizeNumber(Number.POSITIVE_INFINITY, 0, 100, 20)).toBe(20);
    expect(sanitizeNumber('42.5', 0, 100, 20)).toBe(42.5);
  });

  it('validates HouseholdProfile against strict allowlists and strips injected values', () => {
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
  });

  it('validates external Grounding URLs strictly and rejects dangerous schemes', () => {
    expect(isSafeExternalUrl('https://maps.google.com/?q=Lodhi+Gardens')).toBe(true);
    expect(isSafeExternalUrl('https://caqm.nic.in/')).toBe(true);
    expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeExternalUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeExternalUrl('not-a-valid-url')).toBe(false);
    expect(isSafeExternalUrl(null)).toBe(false);
  });
});

describe('security — Anti-Leak Shield error redaction', () => {
  const syntheticKey = 'AIza' + 'SyD9876543210abcdefghijkLMNOPQ';

  it('detects accidental API keys and bearer tokens', () => {
    expect(containsSensitiveSecret(syntheticKey)).toBe(true);
    expect(containsSensitiveSecret('Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9')).toBe(true);
    expect(containsSensitiveSecret('GEMINI_API_KEY=secret_value_12345')).toBe(true);
    expect(containsSensitiveSecret('Normal AQI reading 320 in Gurugram')).toBe(false);
  });

  it('redacts keys, tokens, and env vars from frontend error messages', () => {
    const leaked = new Error(
      `Request failed with key ${syntheticKey} using process.env.GEMINI_API_KEY`
    );
    const safeMsg = redactSensitiveError(leaked, 'Fallback safe error');
    expect(safeMsg).toBe('Fallback safe error');
    expect(safeMsg).not.toContain('AIza');
    expect(safeMsg).not.toContain('GEMINI_API_KEY');

    const safeOrdinary = redactSensitiveError(new Error('Network timeout while fetching AQI'));
    expect(safeOrdinary).toBe('Network timeout while fetching AQI');
  });
});

describe('security — rate limiting & 256-Bit AES-GCM encrypted storage', () => {
  it('enforces sliding-window rate limits accurately', () => {
    const limiter = new RateLimiter(2, 1000);
    expect(limiter.recordCall(1000)).toBe(true);
    expect(limiter.recordCall(1200)).toBe(true);
    expect(limiter.recordCall(1400)).toBe(false);
    expect(limiter.getRetryAfterMs(1400)).toBe(600);
    expect(limiter.canProceed(2050)).toBe(true);
    expect(limiter.recordCall(2050)).toBe(true);
  });

  it('obfuscates and restores payloads cleanly when fallback is invoked', () => {
    const original = JSON.stringify({ city: 'noida', society: 'Greenwoods RWA' });
    const encoded = obfuscatePayload(original, 'test-salt');
    expect(encoded.startsWith('xor1:')).toBe(true);
    expect(encoded).not.toContain('Greenwoods');
    expect(deobfuscatePayload(encoded, 'test-salt')).toBe(original);
    expect(deobfuscatePayload('corrupted-payload', 'test-salt')).toBeNull();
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
    // Random 128-bit salt + 96-bit IV guarantees identical plaintexts produce distinct ciphertexts
    expect(enc1).not.toBe(enc2);
    expect(enc1).not.toContain('385');
    expect(enc1).not.toContain('आनंद');

    expect(await decryptPayload(enc1, 'unit-test-passphrase')).toBe(original);
    expect(await decryptPayload(enc2, 'unit-test-passphrase')).toBe(original);
    // Wrong passphrase or tampered ciphertext must fail AES-GCM authentication tag verification
    expect(await decryptPayload(enc1, 'wrong-passphrase')).toBeNull();
    const tampered = `${enc1.slice(0, -4)}AAAA`;
    expect(await decryptPayload(tampered, 'unit-test-passphrase')).toBeNull();
    expect(await decryptPayload('aes256:invalid', 'unit-test-passphrase')).toBeNull();
  });
});
