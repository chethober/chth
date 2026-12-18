// Browser sign-in: /authorize, Google, Telegram, the account page, linking.
// On chth.app these paths are served under /id. Legacy id.chth.me and id.chth.wtf keep the root.

import { botLink } from '../../chth-hub/kit/src/auth.js';
import { isLocale, localeCookie, type Locale } from '../../chth-hub/kit/src/locales.js';
import { identitiesOf, linkIdentity, loginWithGoogle, mergeAccounts, type Account } from './accounts';
import { newDeviceAlert } from './alerts';
import { normalizeScopes, resolveClientAsync, type Client } from './clients';
import { idOrigin, type Env } from './env';
import { exchangeGoogleCode, sameBrowser, startGoogle } from './google';
import { prefixIdentityPath } from './mount';
import { callerOf, localeFor, page, qrSvg, safeError, securityHeaders } from './pages';
import { createRequest, getRequest, metaOf, patchRequest, takeRequest, type LoginRequest } from './requests';
import { createSession, currentSession, endSession } from './sessions';
import { noteProduct } from './scopes';
import { allow, clearCookie, clientIp, cookies, deviceLabel, json, matchCode, nowS, rand, setCookie, sha256Hex } from './util';

const REQ_TTL = 30 * 60;
const BOT_TTL = 180;
export const POLL_COOKIE = '__Host-chth_lg';

const redirect = (location: string, status = 303, cookiesToSet: string[] = []) => {
  const headers = new Headers({ Location: location, ...securityHeaders() });
  for (const c of cookiesToSet) headers.append('Set-Cookie', c);
  return new Response(null, { status, headers });
};

/** Same as `redirect`, but a path stays under `/id` when this request was served there. */
const send = (request: Request, location: string, status = 303, cookiesToSet: string[] = []) =>
  redirect(prefixIdentityPath(request, location), status, cookiesToSet);

/**
 * Form posts must come from this site: a cross-site page can't start a sign-in or sign anyone out.
 * Pages are served with Referrer-Policy no-referrer, so browsers send `Origin: null` on our own form posts;
 * for that case the browser-set Sec-Fetch-Site header says the post was same-origin.
 */
export function sameOrigin(request: Request, env: Env) {
  const origin = request.headers.get('Origin');
  const allowed = new Set([idOrigin(env), new URL(request.url).origin]);
  if (origin && allowed.has(origin)) return true;
  return (origin === null || origin === 'null') && request.headers.get('Sec-Fetch-Site') === 'same-origin';
}
const forbidden = () => new Response('Forbidden', { status: 403, headers: securityHeaders() });

const viaOf = (providers: string[]): 'google' | 'telegram' => (providers.includes('google') ? 'google' : 'telegram');

interface AuthMeta { state?: string; nonce?: string; locale?: string; prompt?: string; direct?: boolean; share_phone?: boolean }

async function clientOf(env: Env, row: LoginRequest): Promise<Client | null> {
  return row.client_id === 'direct' ? null : resolveClientAsync(env, row.client_id, row.redirect_uri ?? '');
}

async function newDirectRequest(env: Env) {
  return createRequest(env, 'authorize', { clientId: 'direct', ttl: REQ_TTL, meta: { direct: true } });
}

/** The sign-in page for a request, or the instant bounce when the browser already has a session. */
async function renderAuthorize(request: Request, env: Env, row: LoginRequest, opts: { error?: string | null; forceLogin?: boolean; status?: number } = {}): Promise<Response> {
  const meta = metaOf<AuthMeta>(row);
  const client = await clientOf(env, row);
  const locale = localeFor(request, meta.locale);
  const sess = await currentSession(env, request);
  const scopes = client ? JSON.parse(row.scopes_json ?? '["profile"]') as string[] : ['profile'];
  const caller = callerOf(client, request);

  if (sess && !opts.forceLogin && !opts.error) {
    if (!client) return send(request, '/', 302);
    if (client.kind === 'first_party') return send(request, await issueRedirect(env, row, client, sess.account, meta, true), 302);
    const grant = await env.DB.prepare('SELECT scopes_json FROM cafe_grants WHERE account_id = ? AND cafe_origin = ? AND revoked_at IS NULL').bind(sess.account.id, client.origin).first<{ scopes_json: string }>();
    const granted = grant ? JSON.parse(grant.scopes_json) as string[] : null;
    if (granted && scopes.every((s) => granted.includes(s) || s === 'phone')) return send(request, await issueRedirect(env, row, client, sess.account, { ...meta, share_phone: granted.includes('phone') }, true), 302);
    const ids = await identitiesOf(env, sess.account.id);
    const tg = ids.find((i) => i.provider === 'telegram');
    return page(request, locale, {
      state: 'returning', caller, scopes, fields: { req: row.id }, hrefs: { back: client.origin, other: `/authorize?req=${row.id}&prompt=login`, continue: '/authorize/continue' },
      returning: { name: sess.account.display_name, handle: tg?.handle ?? undefined, via: viaOf(ids.map((i) => i.provider)), avatar: sess.account.avatar_url ?? undefined },
    });
  }
  return page(request, locale, {
    state: 'signin', caller, scopes, error: opts.error ?? null, status: opts.status,
    fields: { req: row.id }, hrefs: { back: client?.origin, guest: client?.kind === 'cafe' ? client.origin : undefined },
  });
}

export async function authorize(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams;
  if (!(await allow(env, `authz:${clientIp(request)}`, 60, 60))) return json({ error: 'rate_limited' }, 429);

  const reqId = q.get('req');
  if (reqId) {
    const row = await getRequest(env, reqId, ['authorize']);
    if (!row) return page(request, localeFor(request), { state: 'signin', error: 'oauth_failed', status: 400, fields: {} });
    return renderAuthorize(request, env, row, { error: safeError(q.get('error')), forceLogin: q.get('prompt') === 'login' });
  }

  const redirectUri = q.get('redirect_uri') ?? '';
  const clientId = q.get('client_id') ?? '';
  const client = await resolveClientAsync(env, clientId, redirectUri);
  if (!client) return page(request, localeFor(request), { state: 'signin', error: 'invalid_redirect', status: 400, fields: {} });

  const back = (error: string) => {
    const u = new URL(redirectUri);
    u.searchParams.set('error', error);
    if (q.get('state')) u.searchParams.set('state', q.get('state')!);
    return send(request, u.toString(), 302);
  };
  const challenge = q.get('code_challenge') ?? '';
  if (q.get('response_type') !== 'code') return back('unsupported_response_type');
  if (q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return back('invalid_request');
  const state = q.get('state') ?? '';
  if (!state || state.length > 512) return back('invalid_request');

  const id = await createRequest(env, 'authorize', {
    clientId: client.id, redirectUri, ttl: REQ_TTL, codeChallenge: challenge, scopes: normalizeScopes(client, q.get('scope')),
    meta: { state, nonce: q.get('nonce')?.slice(0, 256) ?? null, locale: q.get('ui_locales')?.slice(0, 20) ?? null, prompt: q.get('prompt') === 'login' ? 'login' : null },
  });
  return send(request, `/authorize?req=${id}${q.get('prompt') === 'login' ? '&prompt=login' : ''}`, 302);
}

/** Issues an authorization code and returns where to send the browser. */
async function issueRedirect(env: Env, req: LoginRequest, client: Client, account: Account, meta: AuthMeta, instant = false): Promise<string> {
  const code = await createRequest(env, 'oauth_code', {
    clientId: client.id, redirectUri: req.redirect_uri ?? '', scopes: JSON.parse(req.scopes_json ?? '["profile"]'), codeChallenge: req.code_challenge ?? '', ttl: 120,
    accountId: account.id, meta: { nonce: meta.nonce ?? null, share_phone: meta.share_phone === true, instant },
  });
  if (client.kind === 'first_party' && client.product) await noteProduct(env, account.id, client.product);
  const u = new URL(req.redirect_uri ?? '');
  u.searchParams.set('code', code);
  if (meta.state) u.searchParams.set('state', meta.state);
  return u.toString();
}

/** POST /authorize/continue: a café's "continue as <name>" with the phone switch. */
export async function authorizeContinue(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request, env)) return forbidden();
  const form = await request.formData();
  const row = await getRequest(env, String(form.get('req') ?? ''), ['authorize']);
  const sess = await currentSession(env, request);
  if (!row || !sess) return send(request, row ? `/authorize?req=${row.id}` : '/');
  await patchRequest(env, row.id, { meta: { ...metaOf(row), share_phone: form.get('share_phone') !== null } });
  return send(request, `/auth/continue?req=${row.id}`);
}

/** GET /auth/continue: the "you're in" card, then the browser goes back to the product with its code. */
export async function authContinue(request: Request, env: Env): Promise<Response> {
  const row = await getRequest(env, new URL(request.url).searchParams.get('req'), ['authorize']);
  const sess = await currentSession(env, request);
  if (!row) return page(request, localeFor(request), { state: 'signin', error: 'oauth_failed', status: 400, fields: {} });
  if (!sess) return send(request, `/authorize?req=${row.id}`);
  const meta = metaOf<AuthMeta>(row);
  const client = await clientOf(env, row);
  if (!client) return send(request, '/');
  const target = await issueRedirect(env, row, client, sess.account, meta);
  return page(request, localeFor(request, meta.locale), { state: 'done', caller: callerOf(client, request), redirect: target, hrefs: { return: target }, fields: {} });
}

/** POST /auth/start: the person picked Google or Telegram. */
export async function authStart(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request, env)) return forbidden();
  if (!(await allow(env, `start:${clientIp(request)}`, 20, 600))) return send(request, '/authorize?error=rate_limited');
  const form = await request.formData();
  let row = await getRequest(env, String(form.get('req') ?? ''), ['authorize']);
  if (!row) row = await getRequest(env, await newDirectRequest(env), ['authorize']);
  if (!row) return send(request, '/');
  const meta = { ...metaOf<AuthMeta>(row), share_phone: form.get('share_phone') !== null };
  await patchRequest(env, row.id, { meta });
  const provider = String(form.get('provider') ?? '');

  if (provider === 'google') {
    const g = await startGoogle(env, request, row.id, 'login');
    return send(request, g.url, 303, [g.cookie]);
  }
  if (provider === 'telegram') {
    const client = await clientOf(env, row);
    const poll = rand(16);
    const id = await createRequest(env, 'bot_login', {
      clientId: row.client_id, ttl: BOT_TTL, matchCode: matchCode(),
      meta: { purpose: 'login', parent: row.id, poll: await sha256Hex(poll), device: deviceLabel(request.headers.get('User-Agent') ?? ''), host: client ? new URL(client.origin).host : new URL(request.url).host, verified: !!client?.verified, cafe: client?.kind === 'cafe' ? client.name : null },
    });
    return send(request, `/auth/wait?id=${id}`, 303, [setCookie(POLL_COOKIE, poll, BOT_TTL)]);
  }
  return send(request, `/authorize?req=${row.id}`);
}

const tokenOf = (id: string) => id.slice(4);

/** GET /auth/wait: the Telegram approval card (match code, deep link, QR). */
export async function authWait(request: Request, env: Env): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id');
  const row = await getRequest(env, id, ['bot_login', 'link_provider']);
  const meta = metaOf<{ poll?: string; parent?: string }>(row);
  const poll = cookies(request)[POLL_COOKIE];
  const locale = localeFor(request);
  if (!row || !poll || (await sha256Hex(poll)) !== meta.poll) return send(request, row?.kind === 'link_provider' ? '/link?error=bot_expired' : '/authorize?error=bot_expired');
  const isLink = row.kind === 'link_provider';
  const parent = isLink ? null : await getRequest(env, meta.parent, ['authorize']);
  const parentClient = parent ? await clientOf(env, parent) : null;
  const deepLink = botLink(`${isLink ? 'link' : 'login'}_${tokenOf(row.id)}`);
  const back = isLink ? '/link' : `/authorize?req=${parent?.id ?? ''}`;
  return page(request, locale, {
    state: 'approve', caller: callerOf(isLink ? null : parentClient, request), fields: {}, hrefs: { other: back, back: parentClient?.origin },
    approve: { code: row.match_code ?? '', deepLink, qrSvg: qrSvg(deepLink), expiresIn: Math.max(0, row.expires_at - nowS()), pollUrl: `/auth/poll?id=${row.id}`, expiredHref: `${back}${back.includes('?') ? '&' : '?'}error=bot_expired` },
  });
}

/** GET /auth/poll: the approval card asks until the bot says yes, no or the time runs out. */
export async function authPoll(request: Request, env: Env): Promise<Response> {
  const id = new URL(request.url).searchParams.get('id');
  const row = await getRequest(env, id, ['bot_login', 'link_provider']);
  const meta = metaOf<{ poll?: string; parent?: string; merge?: string }>(row);
  const poll = cookies(request)[POLL_COOKIE];
  const at = (path: string) => prefixIdentityPath(request, path);
  if (!row || !poll || (await sha256Hex(poll)) !== meta.poll) return json({ status: 'expired', redirect: at('/authorize?error=bot_expired') });
  const isLink = row.kind === 'link_provider';
  const back = isLink ? '/link' : `/authorize?req=${meta.parent}`;
  if (row.status === 'pending') return json({ status: 'pending' });
  if (row.status === 'denied') return json({ status: 'denied', redirect: at(`${back}${back.includes('?') ? '&' : '?'}error=bot_denied`) });
  if (isLink) {
    if (row.status === 'needs_merge') return json({ status: 'approved', redirect: at(`/link?merge=${meta.merge}`) });
    return json({ status: 'approved', redirect: at('/') });
  }
  const taken = await takeRequest(env, row.id, 'bot_login', 'approved');
  if (!taken?.account_id) return json({ status: 'expired', redirect: at(`${back}&error=bot_expired`) });
  const session = await createSession(env, request, taken.account_id);
  await newDeviceAlert(env, taken.account_id, session);
  return json({ status: 'approved', redirect: at(`/auth/continue?req=${meta.parent}`) }, 200, { 'Set-Cookie': session.cookie });
}

/** GET /oauth/google/callback */
export async function googleCallback(request: Request, env: Env): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const state = await getRequest(env, q.get('state'), ['google_state']);
  const meta = metaOf<{ parent: string; purpose: 'login' | 'link'; verifier: string; nonce: string; browser: string }>(state);
  if (!state || !(await sameBrowser(request, state, meta))) return send(request, '/authorize?error=oauth_failed');
  const taken = await takeRequest(env, state.id, 'google_state');
  if (!taken) return send(request, '/authorize?error=oauth_failed');
  const clear = clearCookie('__Host-chth_g');
  const link = meta.purpose === 'link';
  const failTo = (code: string) => redirect(link ? `/link?error=${code}` : `/authorize?req=${meta.parent}&error=${code}`, 303, [clear]);

  if (q.get('error')) return failTo(q.get('error') === 'access_denied' ? 'access_denied' : 'oauth_failed');
  const claims = q.get('code') ? await exchangeGoogleCode(env, request, q.get('code')!, meta.verifier, meta.nonce) : null;
  if (!claims) return failTo('oauth_failed');

  if (link) {
    const sess = await currentSession(env, request);
    if (!sess || sess.account.id !== state.account_id) return send(request, '/', 303, [clear]);
    const result = await linkIdentity(env, sess.account.id, 'google', claims.sub, { email: claims.email, verified: claims.email_verified, profile: { name: claims.name, picture: claims.picture } });
    if (result.status === 'conflict') {
      const merge = await createRequest(env, 'merge_accounts', { clientId: 'link', ttl: 900, accountId: sess.account.id, mergeFrom: result.conflict });
      return send(request, `/link?merge=${merge}`, 303, [clear]);
    }
    return send(request, result.status === 'other_identity' ? '/link?error=oauth_failed' : '/', 303, [clear]);
  }
  const { accountId } = await loginWithGoogle(env, claims);
  const session = await createSession(env, request, accountId);
  await newDeviceAlert(env, accountId, session);
  return send(request, `/auth/continue?req=${meta.parent}`, 303, [clear, session.cookie]);
}

export async function logout(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request, env)) return forbidden();
  return send(request, '/', 303, [await endSession(env, request)]);
}

/** GET /: the account page, or the sign-in page for someone who came straight here. */
export async function home(request: Request, env: Env): Promise<Response> {
  const sess = await currentSession(env, request);
  const locale = localeFor(request, sess?.account.locale);
  if (sess) {
    const ids = await identitiesOf(env, sess.account.id);
    const tg = ids.find((i) => i.provider === 'telegram');
    return page(request, locale, {
      state: 'account', account: { name: sess.account.display_name, handle: tg?.handle ?? undefined, via: viaOf(ids.map((i) => i.provider)), avatar: sess.account.avatar_url ?? undefined },
      hrefs: { link: '/link', signOut: '/auth/logout' }, fields: {},
    });
  }
  if (!(await allow(env, `home:${clientIp(request)}`, 30, 60))) return page(request, locale, { state: 'signin', error: 'rate_limited', status: 429, fields: {} });
  const row = await getRequest(env, await newDirectRequest(env), ['authorize']);
  return renderAuthorize(request, env, row!, {});
}

/** GET /link: connect the other provider (and the merge confirmation when both already exist). */
export async function linkPage(request: Request, env: Env): Promise<Response> {
  const sess = await currentSession(env, request);
  if (!sess) return send(request, '/');
  const q = new URL(request.url).searchParams;
  const ids = await identitiesOf(env, sess.account.id);
  const merge = await getRequest(env, q.get('merge'), ['merge_accounts']);
  const mine = merge && merge.account_id === sess.account.id && merge.status === 'pending' ? merge : null;
  return page(request, localeFor(request, sess.account.locale), {
    state: 'link', error: safeError(q.get('error')), fields: mine ? { merge: mine.id } : {},
    link: { google: ids.some((i) => i.provider === 'google'), telegram: ids.some((i) => i.provider === 'telegram'), mergeAvailable: !!mine },
    hrefs: { link: '/link/start', merge: '/link/merge', cancel: '/' },
  });
}

export async function linkStart(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request, env)) return forbidden();
  const sess = await currentSession(env, request);
  if (!sess) return send(request, '/');
  if (!(await allow(env, `link:${sess.account.id}`, 10, 600))) return send(request, '/link?error=rate_limited');
  const provider = String((await request.formData()).get('provider') ?? '');
  if (provider === 'google') {
    const g = await startGoogle(env, request, '', 'link', sess.account.id);
    return send(request, g.url, 303, [g.cookie]);
  }
  if (provider === 'telegram') {
    const poll = rand(16);
    const id = await createRequest(env, 'link_provider', { clientId: 'link', ttl: BOT_TTL, matchCode: matchCode(), accountId: sess.account.id, meta: { poll: await sha256Hex(poll) } });
    return send(request, `/auth/wait?id=${id}`, 303, [setCookie(POLL_COOKIE, poll, BOT_TTL)]);
  }
  return send(request, '/link');
}

export async function linkMerge(request: Request, env: Env): Promise<Response> {
  if (!sameOrigin(request, env)) return forbidden();
  const sess = await currentSession(env, request);
  if (!sess) return send(request, '/');
  const row = await getRequest(env, String((await request.formData()).get('merge') ?? ''), ['merge_accounts']);
  if (!row || row.account_id !== sess.account.id || row.status !== 'pending' || !row.merge_from_account_id) return send(request, '/link?error=oauth_failed');
  if (!(await takeRequest(env, row.id, 'merge_accounts'))) return send(request, '/link?error=oauth_failed');
  await mergeAccounts(env, sess.account.id, row.merge_from_account_id);
  return send(request, '/');
}

/** GET /lang?to=fa&next=/path sets the language and returns to a same-site path. */
export function setLanguage(request: Request): Response {
  const q = new URL(request.url).searchParams;
  const to = q.get('to') ?? '';
  const next = q.get('next') ?? '/';
  const safe = next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/';
  return send(request, safe, 303, isLocale(to) ? [`${localeCookie(to as Locale)}; Secure`] : []);
}
