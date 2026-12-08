import { CHTH_ID_PUBLIC_KEYS } from '@chth/kit/auth-protocol';
import type { PublicEdJwk } from './jwt.ts';

export interface JwksCacheOptions {
  jwksUrl?: string;
  pinnedKeys?: readonly PublicEdJwk[];
  kv?: KVNamespace;
  kvKey?: string;
  ttlSeconds?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_JWKS_URL = 'https://id.chth.me/.well-known/jwks.json';

export class JwksCache {
  private readonly jwksUrl: string;
  private readonly pinnedKeys: readonly PublicEdJwk[];
  private readonly kv?: KVNamespace;
  private readonly kvKey: string;
  private readonly ttlSeconds: number;
  private readonly fetchFn: typeof fetch;
  private memKeys: PublicEdJwk[] | null = null;
  private memExpiresAt = 0;

  constructor(opts: JwksCacheOptions = {}) {
    this.jwksUrl = opts.jwksUrl || DEFAULT_JWKS_URL;
    this.pinnedKeys = opts.pinnedKeys?.length ? opts.pinnedKeys : (CHTH_ID_PUBLIC_KEYS as readonly PublicEdJwk[]);
    this.kv = opts.kv;
    this.kvKey = opts.kvKey || 'chth:jwks';
    this.ttlSeconds = opts.ttlSeconds ?? 3600;
    this.fetchFn = opts.fetchFn ?? ((...a) => fetch(...a));
  }

  getPinnedKeys(): readonly PublicEdJwk[] {
    return this.pinnedKeys;
  }

  async getKeys(forceRefresh = false): Promise<readonly PublicEdJwk[]> {
    const now = Date.now();
    if (!forceRefresh && this.memKeys && now < this.memExpiresAt) {
      return this.mergeKeys(this.memKeys);
    }

    if (!forceRefresh && this.kv) {
      try {
        const cached = await this.kv.get(this.kvKey);
        if (cached) {
          const parsed = JSON.parse(cached) as PublicEdJwk[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.memKeys = parsed;
            this.memExpiresAt = now + Math.min(this.ttlSeconds, 300) * 1000;
            return this.mergeKeys(parsed);
          }
        }
      } catch {
        // ignore KV errors
      }
    }

    try {
      const res = await this.fetchFn(this.jwksUrl, {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = (await res.json()) as { keys?: PublicEdJwk[] };
        const keys = Array.isArray(data?.keys)
          ? data.keys.filter((k) => k?.kty === 'OKP' && k?.crv === 'Ed25519' && typeof k?.x === 'string')
          : [];
        if (keys.length > 0) {
          this.memKeys = keys;
          this.memExpiresAt = now + this.ttlSeconds * 1000;
          if (this.kv) {
            await this.kv.put(this.kvKey, JSON.stringify(keys), { expirationTtl: this.ttlSeconds }).catch(() => {});
          }
          return this.mergeKeys(keys);
        }
      }
    } catch {
      // fall back to pinned keys
    }

    return this.pinnedKeys;
  }

  private mergeKeys(remote: readonly PublicEdJwk[]): PublicEdJwk[] {
    const seen = new Set<string>();
    const out: PublicEdJwk[] = [];
    for (const k of [...remote, ...this.pinnedKeys]) {
      const key = `${k.kid ?? ''}:${k.x}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(k);
      }
    }
    return out;
  }
}
