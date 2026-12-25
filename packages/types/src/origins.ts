/** Staging base domain. Switch to `chth.app` by changing this one value (or CHTH_BASE_DOMAIN). */
export const DEFAULT_BASE_DOMAIN = 'chth.xyz';

export interface PlatformOrigins {
  baseDomain: string;
  app: string;
  ad: string;
  /** Identity is a path on the app host (ADR-007). Never an `id.*` hostname. */
  id: string;
  adServe: string;
}

export function normalizeBaseDomain(value?: string | null): string {
  const raw = String(value || DEFAULT_BASE_DOMAIN).trim().toLowerCase();
  return raw.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/\.$/, '') || DEFAULT_BASE_DOMAIN;
}

export function platformOrigins(baseDomain?: string | null): PlatformOrigins {
  const base = normalizeBaseDomain(baseDomain);
  const app = `https://${base}`;
  return {
    baseDomain: base,
    app,
    ad: `https://ad.${base}`,
    id: `${app}/id`,
    adServe: `https://ad.${base}/serve`,
  };
}

export function identityOriginFromApp(appOrigin: string): string {
  return `${appOrigin.replace(/\/$/, '')}/id`;
}
