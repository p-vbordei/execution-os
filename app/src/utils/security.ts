/**
 * PMTool Security & Input Sanitization Utilities
 * Hardened against Prototype Pollution, ReDoS, Header Injection, CRLF, and Resource Exhaustion.
 */

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips dangerous prototype keys (__proto__, constructor, prototype)
 * to neutralize prototype pollution attack payloads.
 */
export function cleanPrototypes<T = any>(obj: T, depth = 0, maxDepth = 20): T {
  if (depth > maxDepth || !obj || typeof obj !== 'object') {
    return obj;
  }

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      obj[i] = cleanPrototypes(obj[i], depth + 1, maxDepth);
    }
    return obj;
  }

  for (const key of Object.getOwnPropertyNames(obj)) {
    if (DANGEROUS_KEYS.has(key)) {
      try {
        delete (obj as any)[key];
      } catch {
        (obj as any)[key] = undefined;
      }
    } else {
      (obj as any)[key] = cleanPrototypes((obj as any)[key], depth + 1, maxDepth);
    }
  }

  return obj;
}

/**
 * Strips CRLF (\r, \n), null bytes (\0), and ASCII control characters to prevent
 * HTTP Response Splitting, Header Injection, and Log Injection.
 */
export function sanitizeHeaderValue(val: unknown, maxLength = 500): string {
  if (typeof val !== 'string') return '';
  return val
    .replace(/[\r\n\0\x00-\x1f\x7f]/g, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Strips null bytes and control chars from general string inputs.
 */
export function sanitizeString(val: unknown, maxLength = 500, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val
    .replace(/[\0\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .slice(0, maxLength);
}

/**
 * ReDoS-resistant email validation:
 * Uses simple linear scanning without catastrophic backtracking quantifiers.
 */
export function isValidEmail(email: unknown): boolean {
  if (typeof email !== 'string') return false;
  if (email.length > 254 || email.length < 3) return false;
  if (/[\r\n\0\s]/.test(email)) return false;

  const parts = email.split('@');
  if (parts.length !== 2) return false;

  const [local, domain] = parts;
  if (!local || local.length > 64) return false;
  if (!domain || domain.length > 253) return false;

  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;
  if (!domain.includes('.')) return false;

  const labels = domain.split('.');
  for (const label of labels) {
    if (label.length === 0 || label.length > 63) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
    if (!/^[a-zA-Z0-9-]+$/.test(label)) return false;
  }

  return true;
}

/**
 * Safely parse JSON with prototype pollution shielding and RangeError / SyntaxError protection.
 */
export function safeJsonParse<T = any>(str: unknown, fallback: T = null as unknown as T): T {
  if (typeof str !== 'string') return fallback;
  if (str.length > 5 * 1024 * 1024) return fallback;
  try {
    const parsed = JSON.parse(str);
    if (parsed && typeof parsed === 'object') {
      return cleanPrototypes(parsed);
    }
    return parsed;
  } catch {
    return fallback;
  }
}

/**
 * Safely stringify objects to JSON handling circular references, BigInt, prototypes and size bounds.
 */
export function safeJsonStringify(val: unknown, fallback = '[]', maxLen = 65535): string {
  if (typeof val === 'string') {
    const parsed = safeJsonParse(val);
    if (parsed !== null && parsed !== undefined) {
      try {
        return JSON.stringify(parsed).slice(0, maxLen);
      } catch {
        return fallback;
      }
    }
    try {
      return JSON.stringify([sanitizeString(val, 1000)]).slice(0, maxLen);
    } catch {
      return fallback;
    }
  }

  if (val !== undefined && val !== null) {
    try {
      const seen = new WeakSet();
      const cleaned = typeof val === 'object' ? cleanPrototypes(val) : val;
      const str = JSON.stringify(cleaned, (_key, value) => {
        if (typeof value === 'bigint') return value.toString();
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) return undefined;
          seen.add(value);
        }
        return value;
      });
      return (str || fallback).slice(0, maxLen);
    } catch {
      return fallback;
    }
  }

  return fallback;
}

/**
 * Safely clamp finite numbers to [min, max] bounds, safely falling back for NaN, Infinity, null, undefined.
 */
export function clampNumber(val: unknown, min: number, max: number, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

const toHex = (bytes: Uint8Array): string =>
  Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');

/** PBKDF2 work factor. 100k is the maximum the Workers runtime allows for PBKDF2. */
export const PBKDF2_ITERATIONS = 100_000;

async function pbkdf2Hex(password: string, saltHex: string, iterations: number): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(saltHex), iterations },
    keyMaterial,
    256
  );
  return toHex(new Uint8Array(bits));
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

/**
 * Password hashing: PBKDF2-HMAC-SHA256 with a per-user random salt.
 * Format: pbkdf2-sha256$<iterations>$<saltHex>$<hashHex>
 * Compatible with Cloudflare Workers, Node.js, and modern browsers.
 */
export async function hashPassword(password: string): Promise<string> {
  const saltHex = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const hashHex = await pbkdf2Hex(password, saltHex, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${saltHex}$${hashHex}`;
}

/**
 * Constant-time password verification. Understands the current PBKDF2 format and
 * the legacy single-round `sha256$salt$hash` format (upgraded on next sign-in).
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');

  if (parts[0] === 'pbkdf2-sha256' && parts.length === 4) {
    const iterations = Number(parts[1]);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > 1_000_000) return false;
    const hashHex = await pbkdf2Hex(password, parts[2], iterations);
    return timingSafeEqualStr(hashHex, parts[3]);
  }

  if (parts[0] === 'sha256' && parts.length === 3) {
    const passwordData = new TextEncoder().encode(parts[1] + ':' + password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', passwordData);
    return timingSafeEqualStr(toHex(new Uint8Array(hashBuffer)), parts[2]);
  }

  return false;
}

/** True when a stored hash uses a legacy or weaker work factor and should be re-hashed after a successful sign-in. */
export function passwordNeedsRehash(storedHash: string | null | undefined): boolean {
  if (!storedHash) return false;
  const parts = storedHash.split('$');
  if (parts[0] !== 'pbkdf2-sha256') return true;
  return Number(parts[1]) < PBKDF2_ITERATIONS;
}

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Returns a human-readable problem with the password, or null when it is acceptable. */
export function validatePasswordPolicy(password: unknown): string | null {
  if (typeof password !== 'string' || !password) return 'Enter a password.';
  if (password.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (password.length > PASSWORD_MAX_LENGTH) return `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  if (!password.trim()) return 'A password cannot be only spaces.';
  return null;
}

/** Cryptographically secure opaque token: `<prefix>_<base64url(random bytes)>`. */
export function secureToken(prefix: string, bytes = 24): string {
  const raw = crypto.getRandomValues(new Uint8Array(bytes));
  let bin = '';
  for (const b of raw) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${prefix}_${b64}`;
}

/** Escapes text for safe interpolation into HTML (emails, templates). */
export function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ---------------------------------------------------------------------------
// Sign-in throttling (best-effort, per isolate).
// Slows online password guessing without needing extra schema. Cloudflare's
// edge rate limiting should still sit in front of /api/auth/* in production.
// ---------------------------------------------------------------------------
const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
const THROTTLE_MAX_FAILURES = 8;
const throttleState = new Map<string, { failures: number; firstAt: number }>();

function throttleEntry(key: string) {
  const now = Date.now();
  const entry = throttleState.get(key);
  if (entry && now - entry.firstAt > THROTTLE_WINDOW_MS) {
    throttleState.delete(key);
    return undefined;
  }
  if (!entry && throttleState.size > 5000) {
    // Bound memory: drop expired entries first, then the oldest.
    for (const [k, v] of throttleState) if (now - v.firstAt > THROTTLE_WINDOW_MS) throttleState.delete(k);
    if (throttleState.size > 5000) throttleState.delete(throttleState.keys().next().value as string);
  }
  return entry;
}

/** Seconds the caller must wait before retrying, or 0 when not throttled. */
export function throttleRetryAfter(key: string, max: number = THROTTLE_MAX_FAILURES): number {
  const entry = throttleEntry(key);
  if (!entry || entry.failures < max) return 0;
  return Math.max(1, Math.ceil((entry.firstAt + THROTTLE_WINDOW_MS - Date.now()) / 1000));
}

export function recordThrottleFailure(key: string): void {
  const entry = throttleEntry(key);
  if (entry) entry.failures += 1;
  else throttleState.set(key, { failures: 1, firstAt: Date.now() });
}

export function clearThrottle(key: string): void {
  throttleState.delete(key);
}

/** Test hook. */
export function resetAuthThrottle(): void {
  throttleState.clear();
}
