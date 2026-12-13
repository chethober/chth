// CHTH identity on chth.app (SSO):
// - Central SSO (Google OAuth PKCE, Telegram @chththcbot QR login, Ed25519 /.well-known/jwks.json)
// - Tenant provisioning for the chth.app dashboard (/internal/provision/*)
// - Smart Links API (/internal/links/*, /api/links/resolve/:code)

import { BRAND_CSS } from '../../chth-hub/kit/dist/brand.js';
import { isLocale, localeCookie, type Locale } from '../../chth-hub/kit/src/locales.js';
import { cafeNotify, optin, optinPoll, optout, orderLink } from './cafe';
import { scheduled } from './cron';
import { handleBot } from './bot';
import type { Env } from './env';
import * as flow from './flow';
import { notify, prefs, telegramWebapp } from './internal';
import { deleteLinkEndpoint, listLinksEndpoint, resolveLinkEndpoint, upsertLinkEndpoint } from './links';
import { identityRoutePath } from './mount';
import { securityHeaders } from './pages';
import { handleProvisionRoute } from './provisioning/routes';
import { cafeToken, firstPartyToken, jwks } from './tokens';
import { json } from './util';

type Handler = (request: Request, env: Env) => Promise<Response> | Response;

const schemaReady = new WeakSet<D1Database>();

/** Drops leftover licensing tables and paid-plan columns on databases created before ads-only. */
async function ensureIdentitySchema(env: Env): Promise<void> {
  if (!env.DB || schemaReady.has(env.DB)) return;
  await env.DB.prepare('DROP TABLE IF EXISTS license_revocations').run().catch(() => {});
  await env.DB.prepare('DROP TABLE IF EXISTS licenses').run().catch(() => {});
  await env.DB.prepare(`ALTER TABLE tenants ADD COLUMN modules_json TEXT NOT NULL DEFAULT '[]'`).run().catch(() => {});
  for (const column of ['plan_source', 'plan_ver', 'plan_expires_at', 'plan_status', 'plan']) {
    await env.DB.prepare(`ALTER TABLE accounts DROP COLUMN ${column}`).run().catch(() => {});
  }
  schemaReady.add(env.DB);
}

const GET: Record<string, Handler> = {
  '/': flow.home,
  '/authorize': flow.authorize,
  '/auth/continue': flow.authContinue,
  '/auth/wait': flow.authWait,
  '/auth/poll': flow.authPoll,
  '/oauth/google/callback': flow.googleCallback,
  '/link': flow.linkPage,
  '/lang': (request) => flow.setLanguage(request),
  '/api/cafe-optin/poll': optinPoll,
  '/.well-known/jwks.json': (_request, env) => jwks(env),
  '/health': () => json({ ok: true }),
};

const POST: Record<string, Handler> = {
  '/authorize/continue': flow.authorizeContinue,
  '/auth/start': flow.authStart,
  '/auth/logout': flow.logout,
  '/link/start': flow.linkStart,
  '/link/merge': flow.linkMerge,
  '/oauth/token': cafeToken,
  '/api/cafe-optin': optin,
  '/api/cafe-optout': optout,
  '/api/cafe-order-link': orderLink,
  '/api/cafe-notify': cafeNotify,
  '/internal/id/token': firstPartyToken,
  '/internal/id/notify': notify,
  '/internal/id/prefs': prefs,
  '/internal/id/telegram-webapp': telegramWebapp,
  '/internal/links': upsertLinkEndpoint,
  '/internal/links/list': listLinksEndpoint,
  '/internal/links/delete': deleteLinkEndpoint,
};

const BOT = /^\/internal\/bot\/([a-z_.]{1,20})$/;
const LINK_RESOLVE = /^\/api\/links\/resolve\/([a-zA-Z0-9_-]{2,40})$/;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    await ensureIdentitySchema(env);
    const url = new URL(request.url);
    const path = identityRoutePath(url);
    try {
      if (request.method === 'GET' && path === '/assets/brand.css') {
        return new Response(BRAND_CSS, {
          headers: {
            'Content-Type': 'text/css; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
      if (request.method === 'GET' && path.startsWith('/chth-flags/')) {
        const assetUrl = new URL(request.url);
        assetUrl.pathname = path;
        return env.ASSETS.fetch(new Request(assetUrl, request));
      }

      const lang = url.searchParams.get('lang');
      if (request.method === 'GET' && lang && isLocale(lang)) {
        url.searchParams.delete('lang');
        return new Response(null, {
          status: 303,
          headers: { Location: url.pathname + url.search, 'Set-Cookie': `${localeCookie(lang as Locale)}; Secure` },
        });
      }

      if (request.method === 'GET') {
        const linkMatch = LINK_RESOLVE.exec(path);
        if (linkMatch) return await resolveLinkEndpoint(request, env, linkMatch[1]);
      }

      if (request.method === 'POST') {
        const bot = BOT.exec(path);
        if (bot) return await handleBot(request, env, bot[1]);
        const prov = await handleProvisionRoute(request, env, path);
        if (prov) return prov;
      }

      const handler = (request.method === 'GET' || request.method === 'HEAD' ? GET : request.method === 'POST' ? POST : {})[path];
      if (handler) return await handler(request, env);
      return new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain', ...securityHeaders() } });
    } catch (error) {
      console.error('chth-id', request.method, path, error);
      return json({ error: 'server_error' }, 500);
    }
  },
  scheduled: (_controller: ScheduledController, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(scheduled(env));
  },
} satisfies ExportedHandler<Env>;
