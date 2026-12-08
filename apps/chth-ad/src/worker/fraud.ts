import { b64urlDecode, b64urlEncode, sameBytes } from '@chth/auth-sdk';

export interface SignedAdTokenPayload {
  imp: string;
  cmp: string;
  crt: string;
  tnt: string;
  exp: number;
}

const te = new TextEncoder();
const td = new TextDecoder();

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', te.encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function importHmac(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', te.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signAdToken(secret: string, payload: SignedAdTokenPayload): Promise<string> {
  const body = b64urlEncode(te.encode(JSON.stringify(payload)));
  const key = await importHmac(secret);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, te.encode(body)));
  return `${body}.${b64urlEncode(sig)}`;
}

export async function verifyAdToken(
  secret: string,
  token: string,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<{ ok: true; payload: SignedAdTokenPayload } | { ok: false; error: string }> {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return { ok: false, error: 'malformed_token' };
  const [bodyB64, sigB64] = parts;
  try {
    const key = await importHmac(secret);
    const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, te.encode(bodyB64)));
    const actual = b64urlDecode(sigB64);
    if (!sameBytes(expected, actual)) return { ok: false, error: 'invalid_signature' };
    const payload = JSON.parse(td.decode(b64urlDecode(bodyB64))) as SignedAdTokenPayload;
    if (!payload.imp || !payload.cmp || !payload.crt || typeof payload.exp !== 'number') {
      return { ok: false, error: 'invalid_payload' };
    }
    if (payload.exp < nowSec) return { ok: false, error: 'expired_token' };
    return { ok: true, payload };
  } catch {
    return { ok: false, error: 'malformed_token' };
  }
}

export async function hashVisitorSignals(ip: string, ua: string): Promise<{ ipHash: string; uaHash: string }> {
  const [ipHash, uaHash] = await Promise.all([
    sha256Hex(`ip:${ip}`),
    sha256Hex(`ua:${ua}`),
  ]);
  return { ipHash, uaHash };
}

export function isBotUserAgent(ua: string): boolean {
  return /bot|crawler|spider|headless|curl|wget|python-requests/i.test(ua);
}
