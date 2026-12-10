// Calls from the hub to the sites it pulls from: GET /internal/stats for the dashboard, and
// POST /internal/orders/status for the shop's order buttons. Requests are signed as source
// "hub" with the site's own secret. A site on the same Cloudflare account can be reached
// through a service binding (SITES.<id>.binding) instead of the public internet.

import { signedHeaders } from '../../kit/src/hub.js';
import type { Env, SiteConfig } from './env';
import { sites, sourceSecrets } from './env';
import { alertOn, deleteState, getState, setState } from './state';
import { esc, notifyAdmins } from './telegram';

export async function siteFetch(env: Env, site: SiteConfig, method: 'GET' | 'POST', path: string, payload?: unknown): Promise<Response> {
  const secret = sourceSecrets(env)[site.id];
  if (!secret) throw new Error(`no secret for ${site.id} in SOURCE_SECRETS`);
  const url = `${site.url}${path}`;
  const body = payload === undefined ? '' : JSON.stringify(payload);
  const headers = await signedHeaders({ source: 'hub', secret, method, url, body });
  const init: RequestInit = { method, headers, body: body || undefined, signal: AbortSignal.timeout(10_000) };
  const binding = site.binding ? (env[site.binding] as Fetcher | undefined) : undefined;
  return binding && typeof binding.fetch === 'function' ? binding.fetch(url, init) : fetch(url, init);
}

export async function fetchStats(env: Env, site: SiteConfig): Promise<Record<string, unknown>> {
  const res = await siteFetch(env, site, 'GET', '/internal/stats');
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${detail ? ` ${detail.slice(0, 120)}` : ''}`);
  }
  const data = await res.json() as Record<string, unknown>;
  if (!data || typeof data !== 'object') throw new Error('stats are not an object');
  return data;
}

/** Pulls every site's stats into snapshots, and tells admins when a site stops answering. */
export async function pullAll(env: Env, now = Date.now()) {
  const at = Math.floor(now / 1000);
  for (const site of sites(env)) {
    try {
      const data = await fetchStats(env, site);
      await env.DB.prepare('INSERT OR REPLACE INTO snapshots (source, at, data) VALUES (?, ?, ?)')
        .bind(site.id, at, JSON.stringify(data)).run();
      if (await getState(env, `down:${site.id}`)) {
        await deleteState(env, `down:${site.id}`);
        if (await alertOn(env, 'sites')) await notifyAdmins(env, `✅ <b>${esc(site.id)}</b> answers again.`);
      }
      await deleteState(env, `fail:${site.id}`);
      await deleteState(env, `err:${site.id}`);
    } catch (e) {
      const fails = Number(await getState(env, `fail:${site.id}`) ?? 0) + 1;
      await setState(env, `fail:${site.id}`, String(fails));
      await setState(env, `err:${site.id}`, JSON.stringify({ at, message: (e as Error).message }));
      console.warn(`stats from ${site.id} failed`, (e as Error).message);
      // Three misses in a row (45 minutes at the default schedule) before anyone is woken up.
      if (fails === 3 && !(await getState(env, `down:${site.id}`))) {
        await setState(env, `down:${site.id}`, String(at));
        if (await alertOn(env, 'sites')) {
          await notifyAdmins(env, `🌐 <b>${esc(site.id)}</b> hasn't answered /internal/stats 3 times in a row.\n<code>${esc((e as Error).message)}</code>`);
        }
      }
    }
  }
}

/** The last failed pull of a site (cleared when a pull works), with a hint at the usual cause. */
export async function lastPullError(env: Env, id: string): Promise<{ at: number; message: string; hint: string } | null> {
  const raw = await getState(env, `err:${id}`);
  if (!raw) return null;
  const { at, message } = JSON.parse(raw) as { at: number; message: string };
  return { at, message, hint: pullHint(id, message) };
}

export function pullHint(id: string, message: string): string {
  if (/no secret for/.test(message)) return `Add "${id}" to the hub's SOURCE_SECRETS (wrangler secret put SOURCE_SECRETS), with the same value as the site's HUB_SECRET.`;
  if (/HTTP 40[13]/.test(message)) return `The site refused the signature: its HUB_SECRET is missing or differs from SOURCE_SECRETS.${id} in the hub. Set both to the same value (at least 16 characters).`;
  if (/HTTP 404/.test(message)) return 'The site has no /internal/stats route: deploy its latest version.';
  if (/HTTP 5\d\d/.test(message)) return 'The site answered with a server error; check its logs.';
  if (/timed? ?out|abort/i.test(message)) return 'The site took longer than 10 seconds to answer.';
  return 'Check the site URL or service binding in SITES.';
}

export async function latestSnapshot(env: Env, source: string): Promise<{ at: number; data: Record<string, any> } | null> {
  const row = await env.DB.prepare('SELECT at, data FROM snapshots WHERE source = ? ORDER BY at DESC LIMIT 1')
    .bind(source).first<{ at: number; data: string }>();
  return row ? { at: row.at, data: JSON.parse(row.data) } : null;
}

export const ORDER_STATUSES = ['CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export async function setOrderStatus(env: Env, siteId: string, orderId: string, status: OrderStatus) {
  const site = sites(env).find((s) => s.id === siteId);
  if (!site) return { ok: false, error: `${siteId} is not in SITES` };
  try {
    const res = await siteFetch(env, site, 'POST', '/internal/orders/status', { id: orderId, status });
    const body = await res.json().catch(() => ({})) as { ok?: boolean; error?: string; order?: Record<string, unknown> };
    return res.ok && body.ok ? { ok: true, order: body.order } : { ok: false, error: body.error ?? `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
