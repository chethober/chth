// How a request maps onto the identity route table.
// chth.app serves these handlers under /id (ADR-007, ADR-013).
// id.chth.me and id.chth.wtf keep the unprefixed paths until Cheth redirects them.

import { idOrigin, type Env } from './env';

export const LEGACY_ID_HOSTS = new Set(['id.chth.me', 'id.chth.wtf']);

/** Route-table path. `/id/authorize` and `/authorize` both become `/authorize`. */
export function identityRoutePath(url: URL): string {
  let path = url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname;
  if (path === '/id' || path.startsWith('/id/')) path = path.slice(3) || '/';
  return path || '/';
}

/** `/id` when this browser request is the chth.app mount. Empty on the legacy hosts. */
export function identityPrefix(request: Request): string {
  const url = new URL(request.url);
  if (LEGACY_ID_HOSTS.has(url.hostname)) return '';
  const path = url.pathname;
  if (path === '/id' || path.startsWith('/id/')) return '/id';
  return '';
}

/**
 * Public base for cookies, Google's redirect_uri, and id_token `iss`.
 * Legacy hosts stay on `ID_ORIGIN` so tokens keep verifying until cut-over.
 * A request under `/id` on any other host uses that host plus `/id`.
 */
export function publicIdentityBase(request: Request, env: Env): string {
  const url = new URL(request.url);
  if (LEGACY_ID_HOSTS.has(url.hostname)) return idOrigin(env);
  if (url.pathname === '/id' || url.pathname.startsWith('/id/')) return `${url.origin}/id`;
  return idOrigin(env);
}

/** Prefix a same-site path. Absolute URLs (the product's callback, Google) are left alone. */
export function prefixIdentityPath(request: Request, location: string): string {
  if (!location.startsWith('/') || location.startsWith('//')) return location;
  const prefix = identityPrefix(request);
  if (!prefix) return location;
  if (location === '/') return prefix;
  if (location === prefix || location.startsWith(`${prefix}/`) || location.startsWith(`${prefix}?`)) return location;
  return `${prefix}${location}`;
}
