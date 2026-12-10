const bytesToBase64 = (bytes: Uint8Array): string => {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};

const base64ToBytes = (text: string): Uint8Array => {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};

export function randomUrlToken(bytes = 32): string {
  return bytesToBase64(crypto.getRandomValues(new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function sha256B64(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return bytesToBase64(new Uint8Array(buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const importedKeys = new Map<string, Promise<CryptoKey>>();

function getAesKey(secret: string): Promise<CryptoKey> {
  let pending = importedKeys.get(secret);
  if (!pending) {
    const raw = base64ToBytes(secret);
    if (raw.length !== 32) {
      throw new Error('ENCRYPTION_KEY must be 32 bytes base64-encoded.');
    }
    pending = crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt']);
    importedKeys.set(secret, pending);
  }
  return pending;
}

/**
 * AES-GCM v2 envelope bound to `${ownerAccountId}:${cfAccountId}` AAD so ciphertext
 * cannot be transplanted across users or Cloudflare accounts.
 */
export async function encryptCredentials(
  secret: string,
  aad: string,
  value: unknown,
  kid = 'k1',
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: new TextEncoder().encode(aad) as BufferSource },
    await getAesKey(secret),
    new TextEncoder().encode(JSON.stringify(value)) as BufferSource,
  );
  return `v2.${kid}.${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(data))}`;
}

export async function decryptCredentials<T>(
  secret: string,
  aad: string,
  sealed: string,
): Promise<T> {
  const parts = sealed.split('.');
  let ivB64: string;
  let dataB64: string;
  if (parts[0] === 'v2' && parts.length === 4) {
    [, , ivB64, dataB64] = parts;
  } else if (parts[0] === 'v1' && parts.length === 3) {
    [, ivB64, dataB64] = parts;
  } else {
    throw new Error('Unsupported credential envelope format.');
  }
  const plain = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64ToBytes(ivB64) as BufferSource,
      additionalData: new TextEncoder().encode(aad) as BufferSource,
    },
    await getAesKey(secret),
    base64ToBytes(dataB64) as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}
