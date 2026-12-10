// /internal/id/*: calls from CHTH's own products (gym, shop), each signed with its own secret.

import { NOTIFY_TEMPLATES } from '../../chth-hub/kit/src/auth-protocol.js';
import type { Locale } from '../../chth-hub/kit/src/locales.js';
import { accountPayload, getAccount, identityOf, loginWithTelegram } from './accounts';
import { firstPartyClients, originsOfSource } from './clients';
import type { Env } from './env';
import { internalRequest, parseBody } from './internal-auth';
import { sendNotification, type Template } from './notify';
import { getPrefs, setPref, type PrefColumn } from './scopes';
import { allow, json } from './util';

const productSources = (env: Env) => ['gym', 'shop', ...Object.keys(firstPartyClients(env))];
const productOf = (env: Env, source: string) => firstPartyClients(env)[source]?.product ?? source;

const httpsUrlOn = (u: unknown, origins: string[]) => { try { const x = new URL(String(u)); return x.protocol === 'https:' && origins.includes(x.origin) ? x.toString() : null; } catch { return null; } };

/** POST /internal/id/notify: one message for one account, if (and only if) they turned that kind on. */
export async function notify(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, productSources(env));
  if (sig instanceof Response) return sig;
  const b = parseBody<{ account_id?: string; template?: string; data?: Record<string, unknown>; dedupe_key?: string; url?: string }>(sig.body);
  const spec = NOTIFY_TEMPLATES[b?.template as keyof typeof NOTIFY_TEMPLATES];
  if (!b || !spec || spec.product !== productOf(env, sig.source)) return json({ ok: false, error: 'invalid_template' }, 400);
  const data = { ...(b.data ?? {}), ...(b.url ? { url: b.url } : {}) } as Record<string, unknown>;
  if (spec.required.some((k) => data[k] == null || data[k] === '')) return json({ ok: false, error: 'missing_field' }, 400);
  data.url = httpsUrlOn(data.url, originsOfSource(env, sig.source)) ?? undefined;
  if (!(await allow(env, `notify:${sig.source}`, 600, 60))) return json({ ok: false, error: 'rate_limited' }, 429);

  const account = await getAccount(env, String(b.account_id ?? ''));
  if (!account) return json({ ok: false, error: 'not_found' }, 404);
  const telegram = await identityOf(env, account.id, 'telegram');
  if (!telegram) return json({ ok: false, skipped: 'not_linked' });
  const prefs = await getPrefs(env, account.id);
  if (!prefs[spec.scope as PrefColumn]) return json({ ok: false, skipped: 'not_opted_in' });
  const scope = spec.scope === 'gym_reminders' ? 'gym' : spec.scope;
  const result = await sendNotification(env, {
    telegramId: telegram.provider_id, accountId: account.id, category: spec.scope, scope, key: b.dedupe_key ? `${sig.source}:${String(b.dedupe_key).slice(0, 120)}` : undefined,
    template: b.template as Template, data, locale: account.locale as Locale,
  });
  return json(result);
}

/** POST /internal/id/prefs: a product's own settings screen reads or sets its switches. */
export async function prefs(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, productSources(env));
  if (sig instanceof Response) return sig;
  const b = parseBody<{ account_id?: string; prefs?: Record<string, unknown> }>(sig.body);
  const account = b ? await getAccount(env, String(b.account_id ?? '')) : null;
  if (!account) return json({ ok: false, error: 'not_found' }, 404);
  const mine: PrefColumn[] = productOf(env, sig.source) === 'gym' ? ['gym_reminders'] : ['shop_buyer', 'shop_seller'];
  const telegram = await identityOf(env, account.id, 'telegram');
  for (const [key, value] of Object.entries(b?.prefs ?? {})) {
    if (!(mine as string[]).includes(key) || typeof value !== 'boolean') return json({ ok: false, error: 'invalid_pref' }, 400);
    if (value && !telegram) return json({ ok: false, error: 'telegram_not_linked', telegram_linked: false }, 409);
    await setPref(env, account.id, key as PrefColumn, value);
  }
  const all = await getPrefs(env, account.id);
  return json({ ok: true, telegram_linked: !!telegram, prefs: Object.fromEntries(mine.map((k) => [k, !!all[k]])) });
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function hmac(key: BufferSource, message: string): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', k, new TextEncoder().encode(message));
}

/** Checks Telegram Mini App initData against the bot's token (https://core.telegram.org/bots/webapps#validating-data). */
export async function verifyInitData(initData: string, botToken: string, now = Date.now()): Promise<Record<string, any> | null> {
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  params.delete('hash');
  const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmac(new TextEncoder().encode('WebAppData'), botToken);
  const expected = hex(await hmac(secret, check));
  let diff = expected.length ^ hash.length;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (hash.charCodeAt(i) || 0);
  if (diff !== 0) return null;
  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || now / 1000 - authDate > 86400 || authDate - now / 1000 > 300) return null;
  try { return { user: JSON.parse(params.get('user') ?? 'null'), auth_date: authDate }; } catch { return null; }
}

/** POST /internal/id/telegram-webapp: Mini App initData in, the account out (no redirect through a browser). */
export async function telegramWebapp(request: Request, env: Env): Promise<Response> {
  const sig = await internalRequest(request, env, productSources(env));
  if (sig instanceof Response) return sig;
  const b = parseBody<{ init_data?: string }>(sig.body);
  const verified = b?.init_data ? await verifyInitData(String(b.init_data), env.CHTHTHCBOT_TOKEN) : null;
  const user = verified?.user;
  if (!user || !Number.isSafeInteger(user.id)) return json({ ok: false, error: 'invalid_init_data' }, 401);
  const { accountId } = await loginWithTelegram(env, user);
  const account = await getAccount(env, accountId);
  return json(await accountPayload(env, account!, { email: true }));
}

