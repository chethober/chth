export interface PublicEdJwk {
  kty: 'OKP';
  crv: 'Ed25519';
  x: string;
  kid?: string;
  alg?: string;
  use?: string;
}

export interface PrivateEdJwk extends PublicEdJwk {
  d: string;
  kid: string;
}

const te = new TextEncoder();
const td = new TextDecoder();
const ED = { name: 'Ed25519' } as const;

export function b64urlEncode(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function b64urlDecode(text: string): Uint8Array {
  const padded = String(text)
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(String(text).length / 4) * 4, '=');
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function signEdDsaJwt(
  privateJwk: PrivateEdJwk,
  claims: Record<string, unknown>,
  typ = 'JWT',
): Promise<string> {
  const header = { alg: 'EdDSA', typ, kid: privateJwk.kid };
  const input = `${b64urlEncode(te.encode(JSON.stringify(header)))}.${b64urlEncode(te.encode(JSON.stringify(claims)))}`;
  const key = await crypto.subtle.importKey('jwk', privateJwk as JsonWebKey, ED, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign(ED, key, te.encode(input)));
  return `${input}.${b64urlEncode(sig)}`;
}

export interface VerifyJwtOptions<TClaims = Record<string, unknown>> {
  keys: readonly PublicEdJwk[];
  issuer?: string;
  audience?: string;
  nonce?: string;
  typ?: string;
  nowMs?: number;
  leewaySeconds?: number;
  ignoreExpiration?: boolean;
}

export type VerifyJwtResult<TClaims = Record<string, unknown>> =
  | { ok: true; header: Record<string, unknown>; claims: TClaims; expired: boolean }
  | { ok: false; error: 'malformed' | 'alg' | 'typ' | 'signature' | 'iss' | 'aud' | 'iat' | 'expired' | 'nonce' };

export async function verifyEdDsaJwt<TClaims extends Record<string, any> = Record<string, any>>(
  token: string,
  opts: VerifyJwtOptions<TClaims>,
): Promise<VerifyJwtResult<TClaims>> {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return { ok: false, error: 'malformed' };

  let header: Record<string, unknown>;
  let claims: TClaims;
  try {
    header = JSON.parse(td.decode(b64urlDecode(parts[0]))) as Record<string, unknown>;
    claims = JSON.parse(td.decode(b64urlDecode(parts[1]))) as TClaims;
  } catch {
    return { ok: false, error: 'malformed' };
  }

  if (header.alg !== 'EdDSA') return { ok: false, error: 'alg' };
  if (opts.typ && header.typ && header.typ !== opts.typ) return { ok: false, error: 'typ' };

  const matchingKeys = opts.keys.filter((k) => !header.kid || !k.kid || k.kid === header.kid);
  let validSig = false;
  for (const jwk of matchingKeys) {
    try {
      const key = await crypto.subtle.importKey(
        'jwk',
        { kty: 'OKP', crv: 'Ed25519', x: jwk.x },
        ED,
        false,
        ['verify'],
      );
      const ok = await crypto.subtle.verify(
        ED,
        key,
        b64urlDecode(parts[2]) as BufferSource,
        te.encode(`${parts[0]}.${parts[1]}`) as BufferSource,
      );
      if (ok) {
        validSig = true;
        break;
      }
    } catch {
      // try next key
    }
  }
  if (!validSig) return { ok: false, error: 'signature' };

  const now = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  const leeway = opts.leewaySeconds ?? 60;

  if (opts.issuer && claims.iss !== opts.issuer) return { ok: false, error: 'iss' };
  if (opts.audience && claims.aud !== opts.audience) return { ok: false, error: 'aud' };
  if (typeof claims.iat === 'number' && claims.iat - leeway > now) return { ok: false, error: 'iat' };
  if (opts.nonce !== undefined && claims.nonce !== opts.nonce) return { ok: false, error: 'nonce' };

  const expired = typeof claims.exp !== 'number' || claims.exp + leeway < now;
  if (expired && !opts.ignoreExpiration) {
    return { ok: false, error: 'expired' };
  }

  return { ok: true, header, claims, expired };
}
