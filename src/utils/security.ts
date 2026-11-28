import type {
  CityId,
  CommuteMode,
  EncryptionStatus,
  EnergyWasteHabit,
  HouseholdProfile,
  IndoorHabit,
  PurifierStatus,
  VulnerableGroup,
} from '../types/airQuality';

const VALID_CITIES: ReadonlySet<CityId> = new Set<CityId>([
  'delhi-anand-vihar',
  'delhi-rk-puram',
  'gurugram',
  'noida',
  'ghaziabad',
  'lucknow',
  'mumbai',
  'kolkata',
  'patna',
]);

const VALID_VULNERABLE_GROUPS: ReadonlySet<VulnerableGroup> = new Set<VulnerableGroup>([
  'infants',
  'elderly',
  'asthma_copd',
  'pregnant',
  'school_kids',
]);

const VALID_PURIFIERS: ReadonlySet<PurifierStatus> = new Set<PurifierStatus>([
  'none',
  'budget_diy',
  'hepa',
]);

const VALID_COMMUTES: ReadonlySet<CommuteMode> = new Set<CommuteMode>([
  'petrol_diesel_car',
  'two_wheeler',
  'metro_ev',
  'wfh',
]);

const VALID_INDOOR_HABITS: ReadonlySet<IndoorHabit> = new Set<IndoorHabit>([
  'agarbatti_dhoop',
  'gas_no_chimney',
  'dry_sweeping',
  'peak_ventilation',
]);

const VALID_ENERGY_HABITS: ReadonlySet<EnergyWasteHabit> = new Set<EnergyWasteHabit>([
  'leaf_waste_burning',
  'diesel_backup',
  'unsegregated_waste',
  'composting_solar',
]);

const STORAGE_NAMESPACE = 'vayuraksha_aes256_v2_';
const LEGACY_STORAGE_NAMESPACE = 'vayuraksha_enc_v1_';
const PBKDF2_ITERATIONS = 15_000;
const SESSION_MATERIAL_PREFIX = 'VR-AES256-GCM-SESSION';

// Patterns matching accidental secret or credential leaks
const SECRET_LEAK_PATTERNS: readonly RegExp[] = [
  /AIza[0-9A-Za-z_-]{20,}/g,
  /sk-[0-9A-Za-z_-]{16,}/g,
  /ghp_[0-9A-Za-z]{20,}/g,
  /Bearer\s+[0-9A-Za-z._-]{12,}/gi,
  /(?:VITE_)?GEMINI_API_KEY\s*[:=]\s*[^\s,;]+/gi,
  /(?:api[_-]?key|secret|token|authorization)\s*[:=]\s*['"]?[0-9A-Za-z._-]{12,}['"]?/gi,
];

/**
 * Strictly sanitizes free-text input to prevent XSS, HTML injection,
 * protocol injection, and control character abuse.
 */
export function sanitizeText(input: unknown, maxLength = 120): string {
  if (typeof input !== 'string') {
    return '';
  }

  let cleaned = input
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\b(?:javascript|vbscript|data)\s*:/gi, '')
    .replace(/\bon[a-z]+\s*=/gi, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (maxLength > 0 && cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength).trim();
  }

  return cleaned;
}

/**
 * Validates external URLs returned by Grounding tools before rendering as links.
 * Blocks javascript:, data:, vbscript:, file:, and malformed URLs.
 */
export function isSafeExternalUrl(url: unknown): boolean {
  if (typeof url !== 'string') {
    return false;
  }
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Anti-Leak Shield: checks if a string contains key/token patterns.
 */
export function containsSensitiveSecret(text: string): boolean {
  if (!text) {
    return false;
  }
  return SECRET_LEAK_PATTERNS.some((pattern) => {
    pattern.lastIndex = 0;
    return pattern.test(text);
  });
}

/**
 * Anti-Leak Shield: scrubs API keys, bearer tokens, env vars, and internal paths
 * from error messages before any UI display or client handling.
 */
export function redactSensitiveError(error: unknown, fallbackMessage = 'Service temporarily unavailable. Using verified local data.'): string {
  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : '';

  if (!raw.trim()) {
    return fallbackMessage;
  }

  let scrubbed = sanitizeText(raw, 220);
  for (const pattern of SECRET_LEAK_PATTERNS) {
    pattern.lastIndex = 0;
    scrubbed = scrubbed.replace(pattern, '[REDACTED]');
  }

  // Never expose raw stack frames or internal environment variable names
  if (/process\.env|import\.meta\.env|\[REDACTED\]/i.test(scrubbed)) {
    return fallbackMessage;
  }

  return scrubbed || fallbackMessage;
}

/**
 * Validates and clamps a numeric input safely against NaN, Infinity, and out-of-range values.
 */
export function sanitizeNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number
): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  if (parsed < min) {
    return min;
  }
  if (parsed > max) {
    return max;
  }
  return Math.round(parsed * 100) / 100;
}

/**
 * Validates and normalizes an untrusted HouseholdProfile object against strict allowlists.
 */
export function validateHouseholdProfile(input: unknown): HouseholdProfile {
  const defaultProfile: HouseholdProfile = {
    cityId: 'delhi-anand-vihar',
    vulnerableGroups: ['elderly', 'infants'],
    purifierStatus: 'none',
    commuteMode: 'petrol_diesel_car',
    dailyCommuteKm: 24,
    indoorHabits: ['dry_sweeping', 'gas_no_chimney'],
    energyWasteHabits: ['leaf_waste_burning'],
    societyName: '',
  };

  if (!input || typeof input !== 'object') {
    return defaultProfile;
  }

  const candidate = input as Partial<Record<keyof HouseholdProfile, unknown>>;

  const cityId: CityId =
    typeof candidate.cityId === 'string' && VALID_CITIES.has(candidate.cityId as CityId)
      ? (candidate.cityId as CityId)
      : defaultProfile.cityId;

  const purifierStatus: PurifierStatus =
    typeof candidate.purifierStatus === 'string' &&
    VALID_PURIFIERS.has(candidate.purifierStatus as PurifierStatus)
      ? (candidate.purifierStatus as PurifierStatus)
      : defaultProfile.purifierStatus;

  const commuteMode: CommuteMode =
    typeof candidate.commuteMode === 'string' &&
    VALID_COMMUTES.has(candidate.commuteMode as CommuteMode)
      ? (candidate.commuteMode as CommuteMode)
      : defaultProfile.commuteMode;

  const vulnerableGroups: VulnerableGroup[] = Array.isArray(candidate.vulnerableGroups)
    ? Array.from(
        new Set(
          candidate.vulnerableGroups.filter(
            (item): item is VulnerableGroup =>
              typeof item === 'string' && VALID_VULNERABLE_GROUPS.has(item as VulnerableGroup)
          )
        )
      )
    : defaultProfile.vulnerableGroups;

  const indoorHabits: IndoorHabit[] = Array.isArray(candidate.indoorHabits)
    ? Array.from(
        new Set(
          candidate.indoorHabits.filter(
            (item): item is IndoorHabit =>
              typeof item === 'string' && VALID_INDOOR_HABITS.has(item as IndoorHabit)
          )
        )
      )
    : defaultProfile.indoorHabits;

  const energyWasteHabits: EnergyWasteHabit[] = Array.isArray(candidate.energyWasteHabits)
    ? Array.from(
        new Set(
          candidate.energyWasteHabits.filter(
            (item): item is EnergyWasteHabit =>
              typeof item === 'string' && VALID_ENERGY_HABITS.has(item as EnergyWasteHabit)
          )
        )
      )
    : defaultProfile.energyWasteHabits;

  const dailyCommuteKm = sanitizeNumber(candidate.dailyCommuteKm, 0, 200, 20);
  const societyName = sanitizeText(candidate.societyName, 80);

  return {
    cityId,
    vulnerableGroups,
    purifierStatus,
    commuteMode,
    dailyCommuteKm,
    indoorHabits,
    energyWasteHabits,
    societyName,
  };
}

/**
 * Sliding-window client-side rate limiter to protect API routes from rapid burst clicks.
 */
export class RateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private timestamps: number[] = [];

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = Math.max(1, maxRequests);
    this.windowMs = Math.max(100, windowMs);
  }

  private prune(now: number): void {
    this.timestamps = this.timestamps.filter((ts) => now - ts < this.windowMs);
  }

  canProceed(now = Date.now()): boolean {
    this.prune(now);
    return this.timestamps.length < this.maxRequests;
  }

  recordCall(now = Date.now()): boolean {
    this.prune(now);
    if (this.timestamps.length >= this.maxRequests) {
      return false;
    }
    this.timestamps.push(now);
    return true;
  }

  getRetryAfterMs(now = Date.now()): number {
    this.prune(now);
    if (this.timestamps.length < this.maxRequests) {
      return 0;
    }
    const oldest = this.timestamps[0];
    return Math.max(0, this.windowMs - (now - oldest));
  }

  reset(): void {
    this.timestamps = [];
  }
}

/**
 * Generic typed debounce helper for user inputs and API requests.
 */
export function debounce<Args extends unknown[]>(
  fn: (...args: Args) => void,
  delayMs: number
): (...args: Args) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return (...args: Args) => {
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, Math.max(0, delayMs));
  };
}

function getCryptoSubtle(): SubtleCrypto | null {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    return window.crypto.subtle;
  }
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  return null;
}

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    return window.crypto.getRandomValues(bytes);
  }
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    return globalThis.crypto.getRandomValues(bytes);
  }
  for (let i = 0; i < length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

/**
 * Reports whether browser-native 256-bit AES-GCM Web Crypto API is active.
 */
export function getEncryptionStatus(): EncryptionStatus {
  const subtle = getCryptoSubtle();
  if (subtle) {
    return {
      active: true,
      algorithm: 'AES-GCM-256',
      keyBits: 256,
    };
  }
  return {
    active: false,
    algorithm: 'XOR-FALLBACK',
    keyBits: 0,
  };
}

function getRuntimePassphrase(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${SESSION_MATERIAL_PREFIX}::${window.location.origin}`;
  }
  return SESSION_MATERIAL_PREFIX;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Synchronous XOR + UTF-8 Base64 fallback for non-SubtleCrypto environments.
 */
export function obfuscatePayload(plaintext: string, salt = getRuntimePassphrase()): string {
  const encoder = new TextEncoder();
  const data = encoder.encode(plaintext);
  const key = encoder.encode(salt);
  const output = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i += 1) {
    output[i] = data[i] ^ key[i % key.length] ^ ((i * 31) & 0xff);
  }
  return `xor1:${bytesToBase64(output)}`;
}

export function deobfuscatePayload(encoded: string, salt = getRuntimePassphrase()): string | null {
  if (!encoded.startsWith('xor1:')) {
    return null;
  }
  try {
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const raw = base64ToBytes(encoded.slice(5));
    const key = encoder.encode(salt);
    const output = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) {
      output[i] = raw[i] ^ key[i % key.length] ^ ((i * 31) & 0xff);
    }
    return decoder.decode(output);
  } catch {
    return null;
  }
}

/**
 * Derives a true 256-bit AES-GCM CryptoKey using PBKDF2-HMAC-SHA256 with a per-record random salt.
 */
async function deriveAes256GcmKey(
  passphrase: string,
  saltBytes: Uint8Array
): Promise<CryptoKey | null> {
  const subtle = getCryptoSubtle();
  if (!subtle) {
    return null;
  }
  try {
    const encoder = new TextEncoder();
    const baseKey = await subtle.importKey(
      'raw',
      encoder.encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    const saltBuffer = new Uint8Array(saltBytes);
    return await subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBuffer,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  } catch {
    return null;
  }
}

/**
 * Encrypts plaintext using Web Crypto API 256-bit AES-GCM with a random 128-bit salt
 * and random 96-bit IV (format: `aes256:<base64(salt[16] || iv[12] || ciphertext+tag)>`).
 */
export async function encryptPayload(
  plaintext: string,
  passphrase = getRuntimePassphrase()
): Promise<string> {
  const subtle = getCryptoSubtle();
  if (!subtle) {
    return obfuscatePayload(plaintext, passphrase);
  }

  try {
    const salt = getRandomBytes(16);
    const iv = getRandomBytes(12);
    const key = await deriveAes256GcmKey(passphrase, salt);
    if (!key) {
      return obfuscatePayload(plaintext, passphrase);
    }

    const encoder = new TextEncoder();
    const cipherBuffer = await subtle.encrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      encoder.encode(plaintext)
    );

    const cipherBytes = new Uint8Array(cipherBuffer);
    const envelope = new Uint8Array(salt.length + iv.length + cipherBytes.length);
    envelope.set(salt, 0);
    envelope.set(iv, salt.length);
    envelope.set(cipherBytes, salt.length + iv.length);
    return `aes256:${bytesToBase64(envelope)}`;
  } catch {
    return obfuscatePayload(plaintext, passphrase);
  }
}

/**
 * Decrypts payloads encrypted with `aes256:` (Web Crypto AES-GCM-256) or legacy `xor1:`.
 * Returns null if the authentication tag fails or ciphertext was tampered with.
 */
export async function decryptPayload(
  encoded: string,
  passphrase = getRuntimePassphrase()
): Promise<string | null> {
  if (encoded.startsWith('xor1:')) {
    return deobfuscatePayload(encoded, passphrase);
  }
  if (!encoded.startsWith('aes256:')) {
    return null;
  }

  const subtle = getCryptoSubtle();
  if (!subtle) {
    return null;
  }

  try {
    const envelope = base64ToBytes(encoded.slice(7));
    // Must contain at least 16B salt + 12B IV + 16B GCM auth tag
    if (envelope.length < 44) {
      return null;
    }

    const salt = envelope.slice(0, 16);
    const iv = envelope.slice(16, 28);
    const ciphertext = envelope.slice(28);
    const key = await deriveAes256GcmKey(passphrase, salt);
    if (!key) {
      return null;
    }

    const plainBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      new Uint8Array(ciphertext)
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    return null;
  }
}

function getStorageBackend(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * 256-Bit AES-GCM encrypted localStorage wrapper for storing preferences and cached AQI data.
 */
export const secureStorage = {
  async setItem<T>(key: string, value: T): Promise<void> {
    const storage = getStorageBackend();
    if (!storage) {
      return;
    }
    const safeKey = `${STORAGE_NAMESPACE}${sanitizeText(key, 48)}`;
    try {
      const serialized = JSON.stringify(value);
      const encrypted = await encryptPayload(serialized);
      storage.setItem(safeKey, encrypted);
    } catch {
      // Ignore quota or private-mode errors gracefully without exposing internals
    }
  },

  async getItem<T>(key: string): Promise<T | null> {
    const storage = getStorageBackend();
    if (!storage) {
      return null;
    }
    const safeKey = `${STORAGE_NAMESPACE}${sanitizeText(key, 48)}`;
    try {
      const raw = storage.getItem(safeKey);
      if (!raw) {
        return null;
      }
      const decrypted = await decryptPayload(raw);
      if (!decrypted) {
        return null;
      }
      return JSON.parse(decrypted) as T;
    } catch {
      return null;
    }
  },

  removeItem(key: string): void {
    const storage = getStorageBackend();
    if (!storage) {
      return;
    }
    const safeKey = `${STORAGE_NAMESPACE}${sanitizeText(key, 48)}`;
    try {
      storage.removeItem(safeKey);
    } catch {
      // Ignore storage access errors
    }
  },

  clearAll(): void {
    const storage = getStorageBackend();
    if (!storage) {
      return;
    }
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (
          key &&
          (key.startsWith(STORAGE_NAMESPACE) || key.startsWith(LEGACY_STORAGE_NAMESPACE))
        ) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        storage.removeItem(key);
      }
    } catch {
      // Ignore storage access errors
    }
  },
};
