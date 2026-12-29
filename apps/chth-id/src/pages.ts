// Server-rendered pages: the kit's sign-in page plus the security headers every HTML response carries.

import qrcode from 'qrcode-generator';
import { loginPageHtml, type AuthCaller, type LoginPageOptions } from '@chth/ui/auth';
import { AUTH_ERROR_CODES } from '@chth/ui/auth';
import { LOCALE_KEY, isLocale, localeFromCookie, pickLocale, type Locale } from '@chth/ui/locales';
import { SHELL_JS } from '@chth/ui/shell-script';
import type { Client } from './clients';
import { prefixIdentityPath } from './mount';
import { rand } from './util';

export const callerOf = (client: Client | null, request?: Request): AuthCaller => {
  if (client) {
    return {
      host: new URL(client.origin).host,
      name: client.name,
      org: client.name,
      product: client.product ?? 'app',
      kind: client.kind === 'cafe' ? 'cafe' : 'first-party',
      verified: client.verified,
    };
  }
  const host = request ? new URL(request.url).host : 'chth.app';
  return { host, name: 'CHTH', org: 'CHTH', product: 'app', kind: 'direct' };
};

/** A visitor's language: what they picked here, then what the site asked for, then their browser. */
export function localeFor(request: Request, hint?: string | null): Locale {
  return localeFromCookie(request.headers.get('Cookie')) ?? pickLocale([hint, request.headers.get('Accept-Language')]);
}

export const isWebview = (request: Request, url: URL) => url.searchParams.get('ctx') === 'tg' || /Telegram/i.test(request.headers.get('User-Agent') ?? '');

export function qrSvg(text: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ scalable: true, margin: 0 });
}

export const safeError = (code: string | null | undefined) => (code && (AUTH_ERROR_CODES as readonly string[]).includes(code) ? code : null);

export function securityHeaders(nonce?: string): Record<string, string> {
  return {
    'Content-Security-Policy': [
      "default-src 'none'", nonce ? `script-src 'nonce-${nonce}'` : "script-src 'none'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' https: data:", "connect-src 'self'", "base-uri 'none'", "frame-ancestors 'none'",
    ].join('; '),
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  };
}

/**
 * The sign-in page as a Response. `langHref` keeps the page's own query (the request id) when the
 * language changes; `cookies` are Set-Cookie lines for this response.
 */
export function page(request: Request, locale: Locale, opts: Omit<LoginPageOptions, 'langHref' | 'shellJs' | 'scriptNonce' | 'flagBase' | 'cssHref' | 'leadHref'> & { status?: number; cookies?: string[]; cssHref?: string; leadHref?: string }): Response {
  const nonce = rand(16);
  const url = new URL(request.url);
  const at = (path: string | undefined) => (typeof path === 'string' ? prefixIdentityPath(request, path) : path);
  const langHref = (code: Locale) => {
    const u = new URLSearchParams(url.searchParams);
    u.set('lang', code);
    return `${url.pathname}?${u}`;
  };
  const hrefs = opts.hrefs
    ? Object.fromEntries(Object.entries(opts.hrefs).map(([key, value]) => [key, at(value)]))
    : opts.hrefs;
  const approve = opts.approve
    ? { ...opts.approve, pollUrl: at(opts.approve.pollUrl) ?? opts.approve.pollUrl, expiredHref: at(opts.approve.expiredHref) ?? opts.approve.expiredHref }
    : opts.approve;
  const html = loginPageHtml(locale, {
    ...opts,
    hrefs,
    approve,
    action: opts.action ?? prefixIdentityPath(request, '/auth/start'),
    cssHref: opts.cssHref ?? prefixIdentityPath(request, '/assets/brand.css'),
    leadHref: opts.leadHref ?? prefixIdentityPath(request, '/'),
    flagBase: prefixIdentityPath(request, '/chth-flags'),
    shellJs: SHELL_JS,
    scriptNonce: nonce,
    langHref,
    webview: opts.webview ?? isWebview(request, url),
  });
  const headers = new Headers({ 'Content-Type': 'text/html; charset=utf-8', ...securityHeaders(nonce) });
  for (const c of opts.cookies ?? []) headers.append('Set-Cookie', c);
  return new Response(html, { status: opts.status ?? 200, headers });
}

export { LOCALE_KEY, isLocale };
