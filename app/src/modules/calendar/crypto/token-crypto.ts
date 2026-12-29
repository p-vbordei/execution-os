/**
 * AES-256-GCM Token Encryption using Web Crypto API (crypto.subtle)
 * Pure Edge-native: Works in Cloudflare Workers isolates, browsers, Bun, and Node.js 18+.
 */

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Derives a CryptoKey from a secret passphrase using SHA-256
 */
async function getCryptoKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = enc.encode(secret);
  const hash = await crypto.subtle.digest('SHA-256', keyMaterial);
  return await crypto.subtle.importKey(
    'raw',
    hash,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts a plaintext string (e.g. OAuth access_token or refresh_token) with AES-256-GCM
 * @returns base64 encoded string containing [12 bytes IV + ciphertext + auth tag]
 */
export async function encryptToken(plaintext: string, secret: string): Promise<string> {
  if (!plaintext) return '';
  const key = await getCryptoKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encodedText = new TextEncoder().encode(plaintext);

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encodedText
  );

  // Combine IV and ciphertext (includes 16-byte auth tag at the end)
  const combined = new Uint8Array(iv.length + ciphertext.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(ciphertext), iv.length);

  return bufferToBase64(combined.buffer);
}

/**
 * Decrypts a base64 encoded string containing [12 bytes IV + ciphertext + auth tag]
 */
export async function decryptToken(encryptedBase64: string, secret: string): Promise<string> {
  if (!encryptedBase64) return '';
  const key = await getCryptoKey(secret);
  const combinedBuffer = base64ToBuffer(encryptedBase64);
  const combined = new Uint8Array(combinedBuffer);

  if (combined.length < 13) {
    throw new Error('Invalid encrypted token payload: data too short');
  }

  const iv = combined.slice(0, 12);
  const data = combined.slice(12);

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  );

  return new TextDecoder().decode(decrypted);
}

/**
 * URL-safe Base64 encoder for OAuth state objects (supports arbitrary UTF-8 characters)
 */
export function encodeOAuthState(data: Record<string, unknown>): string {
  const json = JSON.stringify(data);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * URL-safe Base64 decoder for OAuth state objects (supports arbitrary UTF-8 characters and padding variations)
 */
export function decodeOAuthState<T = any>(state: string): T {
  if (!state || typeof state !== 'string') {
    throw new Error('Invalid state string');
  }
  let base64 = state.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json);
}
