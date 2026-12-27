// Who may ask CHTH ID to sign someone in.
//   - First-party (app, ad, gym, shop): confidential clients listed in FIRST_PARTY_CLIENTS, exchanged with a signed server call.
//     `app` may return to https://chth.app or the transition dashboard host https://chth.xyz.
//   - Tenants: public clients named tenant_origin:<https origin>, cafe_origin:<https origin>, or tenant_cloud:<tenant_id>.
//     The redirect URI must be that exact origin plus /api/auth/chth/callback. https://*.chth.app and custom
//     domains qualify. http, localhost, IP hosts, and a different origin do not.

import { CALLBACK_PATH } from '@chth/ui/auth-protocol';
import type { Env } from './env';
import { parseJson } from './util';

export interface Client {
  id: string;
  kind: 'first_party' | 'cafe';
  name: string;
  origin: string;
  source?: string;
  product?: string;
  tenantId?: string;
  verified: boolean;
}

interface FirstParty { name?: string; product?: string; origins: string[]; source?: string }

const defaultFirstParty: Record<string, FirstParty> = {
  // chth.xyz is the dashboard host in wrangler until Cheth points chth.app at this worker.
  app: { name: 'CHTH Business OS', product: 'app', origins: ['https://chth.app', 'https://chth.xyz'] },
  ad: { name: 'CHTH B2B Ads', product: 'ad', origins: ['https://ad.chth.xyz', 'https://ad.chth.app', 'https://chth.ad'] },
  gym: { name: 'CHTH Gym', product: 'gym', origins: ['https://chth.space'] },
  shop: { name: 'CHTH Shop', product: 'shop', origins: ['https://chth.shop'] },
};

const originOf = (value: string) => { try { return new URL(value).origin; } catch { return null; } };
const isIpHost = (host: string) => /^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[');

export function firstPartyClients(env: Env): Record<string, FirstParty> {
  return { ...defaultFirstParty, ...parseJson<Record<string, FirstParty>>(env.FIRST_PARTY_CLIENTS, {}) };
}

export function resolveClient(env: Env, clientId: string, redirectUri: string): Client | null {
  let redirect: URL;
  try { redirect = new URL(redirectUri); } catch { return null; }
  if (redirect.hash || redirect.username || redirect.password) return null;

  for (const prefix of ['cafe_origin:', 'tenant_origin:']) {
    if (clientId.startsWith(prefix)) {
      const origin = originOf(clientId.slice(prefix.length));
      if (!origin || clientId !== `${prefix}${origin}`) return null;
      const url = new URL(origin);
      if (url.protocol !== 'https:' || isIpHost(url.hostname) || url.hostname === 'localhost' || !url.hostname.includes('.')) return null;
      if (redirect.origin !== origin || redirect.pathname !== CALLBACK_PATH) return null;
      return { id: clientId, kind: 'cafe', name: url.hostname, origin, verified: false };
    }
  }

  if (clientId.startsWith('tenant_cloud:')) {
    const tenantId = clientId.slice('tenant_cloud:'.length);
    if (!tenantId || redirect.pathname !== CALLBACK_PATH || redirect.protocol !== 'https:') return null;
    return { id: clientId, kind: 'cafe', name: redirect.hostname, origin: redirect.origin, tenantId, verified: true };
  }

  const first = firstPartyClients(env)[clientId];
  if (!first) return null;
  const origins = first.origins.map((o) => originOf(o)).filter((o): o is string => !!o);
  if (!origins.includes(redirect.origin) || redirect.pathname !== CALLBACK_PATH) return null;
  return { id: clientId, kind: 'first_party', name: first.name ?? clientId, origin: redirect.origin, source: first.source ?? clientId, product: first.product ?? clientId, verified: true };
}

export async function resolveClientAsync(env: Env, clientId: string, redirectUri: string): Promise<Client | null> {
  const client = resolveClient(env, clientId, redirectUri);
  if (!client) return null;
  if (client.tenantId) {
    try {
      const row = await env.DB.prepare('SELECT name, url, custom_domain FROM tenants WHERE id = ?').bind(client.tenantId).first<{ name: string; url: string | null; custom_domain: string | null }>();
      if (!row) return null;
      const allowedOrigins = [row.url ? originOf(row.url) : null, row.custom_domain ? `https://${row.custom_domain}` : null].filter(Boolean);
      if (allowedOrigins.length && !allowedOrigins.includes(client.origin)) return null;
      return { ...client, name: row.name, verified: true };
    } catch {
      return null;
    }
  }
  return client;
}

export function originsOfSource(env: Env, source: string): string[] {
  return Object.entries(firstPartyClients(env))
    .filter(([id, c]) => (c.source ?? id) === source)
    .flatMap(([, c]) => c.origins.map((o) => originOf(o)).filter((o): o is string => !!o));
}

export const KNOWN_SCOPES = ['profile', 'email', 'phone'] as const;

export function normalizeScopes(client: Client, raw: string | null | undefined): string[] {
  const asked = String(raw ?? 'profile').split(/[\s,+]+/).filter(Boolean);
  const scopes = new Set<string>(['profile']);
  for (const s of asked) if ((KNOWN_SCOPES as readonly string[]).includes(s)) scopes.add(s);
  if (client.kind === 'first_party') { scopes.delete('phone'); }
  return [...scopes];
}
