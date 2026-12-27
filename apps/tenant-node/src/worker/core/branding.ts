import type { Context, Hono, MiddlewareHandler } from 'hono';
import { hasModulePermission } from '@chth/module-sdk';
import type { TenantBindings, TenantEnv, WorkspaceSurface } from '../env.ts';
import { bumpSyncVersion } from './db.ts';

export const BRANDING_PERMISSIONS = [
  'branding.edit',
  'branding.inbox.read',
  'branding.inbox.manage',
] as const;
export type BrandingPermission = (typeof BRANDING_PERMISSIONS)[number];

export interface BrandingHoursRow {
  weekday: number;
  open_time: string;
  close_time: string;
  is_closed: number;
  note_fa: string;
  note_en: string;
}

export interface BrandingInboxRow {
  id: string;
  kind: 'feedback' | 'partnership';
  subtype: string;
  sender_name: string;
  company_name: string;
  contact: string;
  rating: number | null;
  reference_code: string;
  links_json: string;
  message: string;
  attachment_url: string;
  consent_accepted: number;
  status: 'new' | 'in_progress' | 'resolved' | 'archived';
  assignee_id: string | null;
  internal_notes: string;
  ip_hash: string;
  created_at: string;
  updated_at: string;
  expires_at: string;
}

export interface EmailNotificationHook {
  send(input: { to: string; subject: string; text: string }): Promise<{ ok: boolean; error?: string }>;
}

export interface SmsNotificationHook {
  send(input: { to: string; message: string }): Promise<{ ok: boolean; error?: string }>;
}

export interface BrandingNotifier {
  notifySubmission(input: {
    tenantName: string;
    row: BrandingInboxRow;
    timeZone: string;
    quietStart: string;
    quietEnd: string;
  }): Promise<{ sent: boolean; skipped?: string; error?: string }>;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Safe Markdown sanitizer: strips raw HTML tags, javascript:/data: URIs,
 * and allows basic Markdown structure (headings, bold, italic, lists, safe links).
 */
export function sanitizeSafeMarkdown(input: unknown, maxLen = 8000): string {
  let s = String(input ?? '').replace(/\r\n/g, '\n').slice(0, maxLen);
  // Strip any raw HTML tags
  s = s.replace(/<[^>]*>/g, '');
  // Neutralize dangerous URI schemes inside Markdown links [label](url)
  s = s.replace(/\[([^\]]{1,200})\]\(\s*([^)]+)\s*\)/g, (_m, label: string, url: string) => {
    const cleanUrl = url.trim();
    if (/^(https?:\/\/|mailto:|tel:|\/)/i.test(cleanUrl)) {
      return `[${label.trim()}](${cleanUrl})`;
    }
    return label.trim();
  });
  return s.trim();
}

export function sanitizeText(input: unknown, maxLen: number): string {
  return String(input ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<[^>]*>/g, '')
    .trim()
    .slice(0, maxLen);
}

export function isValidSafeUrl(raw: string): boolean {
  if (!raw) return true;
  if (raw.startsWith('/api/media/')) return true;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}

export function isWithinQuietHours(now: Date, timeZone: string, quietStart: string, quietEnd: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(quietStart) || !/^\d{2}:\d{2}$/.test(quietEnd)) return false;
  if (quietStart === quietEnd) return false;
  let hhmm: string;
  try {
    hhmm = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timeZone || 'Asia/Tehran',
    }).format(now);
  } catch {
    hhmm = now.toISOString().slice(11, 16);
  }
  const toMin = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5));
  const cur = toMin(hhmm);
  const s = toMin(quietStart);
  const e = toMin(quietEnd);
  return s < e ? cur >= s && cur < e : cur >= s || cur < e;
}

export async function verifyTurnstileToken(
  token: unknown,
  opts: {
    secret?: string;
    expectedAction: string;
    expectedHostnames?: string;
    remoteIp?: string;
    fetchImpl?: typeof fetch;
  },
): Promise<{ ok: boolean; error?: string }> {
  const secret = (opts.secret || '').trim();
  if (!secret) {
    return { ok: true };
  }
  if (typeof token !== 'string' || token.length === 0 || token.length > 2048) {
    return { ok: false, error: 'missing_turnstile_token' };
  }
  const hostnames = new Set(
    (opts.expectedHostnames || '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean),
  );
  const body = new URLSearchParams({
    secret,
    response: token,
    ...(opts.remoteIp ? { remoteip: opts.remoteIp } : {}),
  });
  const doFetch = opts.fetchImpl ?? fetch;
  try {
    const res = await doFetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body,
    });
    if (!res.ok) return { ok: false, error: `turnstile_http_${res.status}` };
    const data = (await res.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };
    if (data.success !== true) return { ok: false, error: 'turnstile_rejected' };
    if (data.action && data.action !== opts.expectedAction) {
      return { ok: false, error: 'turnstile_action_mismatch' };
    }
    if (hostnames.size > 0 && (!data.hostname || !hostnames.has(data.hostname.toLowerCase()))) {
      return { ok: false, error: 'turnstile_hostname_mismatch' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'turnstile_verify_failed' };
  }
}

export async function checkBrandingRateLimit(
  kv: KVNamespace | undefined,
  ipHash: string,
  contactHash: string | null,
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  if (!kv) return { allowed: true };
  const windowSec = 900;
  const bucket = Math.floor(Date.now() / (windowSec * 1000));
  const ipKey = `branding:rl:ip:${bucket}:${ipHash}`;
  const ipCount = Number((await kv.get(ipKey)) || 0);
  if (ipCount >= 5) return { allowed: false, retryAfterSec: windowSec };

  let contactKey: string | null = null;
  let contactCount = 0;
  if (contactHash) {
    contactKey = `branding:rl:contact:${bucket}:${contactHash}`;
    contactCount = Number((await kv.get(contactKey)) || 0);
    if (contactCount >= 3) return { allowed: false, retryAfterSec: windowSec };
  }

  await kv.put(ipKey, String(ipCount + 1), { expirationTtl: windowSec });
  if (contactKey) {
    await kv.put(contactKey, String(contactCount + 1), { expirationTtl: windowSec });
  }
  return { allowed: true };
}

export function hasBrandingPermission(
  granted: readonly string[] | undefined,
  required: BrandingPermission,
): boolean {
  if (!granted || granted.length === 0) return false;
  if (granted.includes('branding')) return true;
  return hasModulePermission(granted, required);
}

export function requireBrandingPermission(
  required: BrandingPermission,
  allowedSurfaces: WorkspaceSurface[] = ['admin'],
): MiddlewareHandler<TenantEnv> {
  return async (c, next) => {
    if (!c.get('authed')) {
      return c.json({ success: false, message: 'Please sign in.' }, 401);
    }
    const surface = c.get('surface');
    if (!allowedSurfaces.includes(surface)) {
      return c.json({ success: false, message: `This action requires one of: ${allowedSurfaces.join(', ')}.` }, 403);
    }
    const perms = c.get('permissions');
    if (!hasBrandingPermission(perms, required)) {
      return c.json({ success: false, message: `Missing permission: ${required}` }, 403);
    }
    await next();
  };
}

export function createTelegramBrandingNotifier(
  env: TenantBindings,
  db: D1Database,
  fetchImpl: typeof fetch = fetch,
  nowFn: () => Date = () => new Date(),
): BrandingNotifier {
  return {
    async notifySubmission({ tenantName, row, timeZone, quietStart, quietEnd }) {
      const now = nowFn();
      if (isWithinQuietHours(now, timeZone, quietStart, quietEnd)) {
        return { sent: false, skipped: 'quiet_hours' };
      }
      const settings = await db
        .prepare('SELECT telegram_bot_token, telegram_chat_id FROM business_settings WHERE id = ?')
        .bind('business_config')
        .first<{ telegram_bot_token: string; telegram_chat_id: string }>()
        .catch(() => null);
      const token = settings?.telegram_bot_token || '';
      const chatId = settings?.telegram_chat_id || '';
      if (!token || !chatId) {
        return { sent: false, skipped: 'not_configured' };
      }
      const icon = row.kind === 'partnership' ? '🤝' : '💬';
      const title = row.kind === 'partnership' ? 'NEW PARTNERSHIP INQUIRY' : 'NEW FEEDBACK';
      const text = [
        `${icon} <b>${title}</b>`,
        `<b>Business:</b> ${escapeHtml(tenantName)}`,
        `<b>Type:</b> ${escapeHtml(row.subtype || row.kind)}`,
        row.sender_name ? `<b>From:</b> ${escapeHtml(row.sender_name)}` : '',
        row.company_name ? `<b>Company:</b> ${escapeHtml(row.company_name)}` : '',
        row.contact ? `<b>Contact:</b> ${escapeHtml(row.contact)}` : '',
        row.rating ? `<b>Rating:</b> ${row.rating}/5` : '',
        row.reference_code ? `<b>Ref:</b> ${escapeHtml(row.reference_code)}` : '',
        '',
        escapeHtml(row.message.slice(0, 800)),
      ]
        .filter(Boolean)
        .join('\n');

      try {
        const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          }),
        });
        if (!res.ok) return { sent: false, error: `telegram_http_${res.status}` };
        return { sent: true };
      } catch (err) {
        return { sent: false, error: err instanceof Error ? err.message : 'telegram_error' };
      }
    },
  };
}

export async function purgeExpiredBrandingInbox(db: D1Database, nowIso: string = new Date().toISOString()): Promise<number> {
  const res = await db
    .prepare('DELETE FROM branding_inbox WHERE expires_at <= ?')
    .bind(nowIso)
    .run();
  return Number(res.meta?.changes || 0);
}

function csvCell(value: unknown): string {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function exportInboxCsv(rows: readonly BrandingInboxRow[]): string {
  const header = ['id', 'kind', 'subtype', 'status', 'sender_name', 'company_name', 'contact', 'rating', 'reference_code', 'message', 'internal_notes', 'created_at', 'expires_at'];
  const lines = [header.map(csvCell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.kind,
        r.subtype,
        r.status,
        r.sender_name,
        r.company_name,
        r.contact,
        r.rating ?? '',
        r.reference_code,
        r.message,
        r.internal_notes,
        r.created_at,
        r.expires_at,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

const WEEKDAY_SCHEMA_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function buildLocalBusinessJsonLd(
  origin: string,
  settings: Record<string, any> | null,
  profile: Record<string, any> | null,
  hours: readonly BrandingHoursRow[],
  locale: 'fa' | 'en' = 'fa',
): Record<string, unknown> {
  const addr = (() => {
    try {
      return JSON.parse(String(profile?.address_json || '{}')) as Record<string, any>;
    } catch {
      return {};
    }
  })();
  const social = (() => {
    try {
      return JSON.parse(String(profile?.social_json || '{}')) as Record<string, string>;
    } catch {
      return {};
    }
  })();
  const sameAs = [social.instagram, social.telegram, social.website].filter((v) => typeof v === 'string' && /^https?:\/\//i.test(v));
  const openingHoursSpecification = hours
    .filter((h) => !h.is_closed)
    .map((h) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: WEEKDAY_SCHEMA_NAMES[h.weekday] || 'Saturday',
      opens: h.open_time,
      closes: h.close_time,
    }));

  const lat = Number(addr.lat);
  const lng = Number(addr.lng);

  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: String(settings?.business_name || 'CHTH Business'),
    description:
      locale === 'fa'
        ? String(profile?.about_fa || settings?.tagline || '')
        : String(profile?.about_en || settings?.tagline || ''),
    url: `${origin}/about`,
    ...(profile?.logo_url || settings?.logo_url ? { image: String(profile?.logo_url || settings?.logo_url) } : {}),
    ...(social.phone || settings?.contact_phone ? { telephone: String(social.phone || settings?.contact_phone) } : {}),
    address: {
      '@type': 'PostalAddress',
      streetAddress: String(locale === 'fa' ? addr.street_fa || addr.street_en || settings?.address || '' : addr.street_en || addr.street_fa || settings?.address || ''),
      addressLocality: String(locale === 'fa' ? addr.city_fa || addr.city_en || settings?.city || '' : addr.city_en || addr.city_fa || settings?.city || ''),
      addressRegion: String(locale === 'fa' ? addr.province_fa || addr.province_en || '' : addr.province_en || addr.province_fa || ''),
      postalCode: String(addr.postal_code || ''),
      addressCountry: String(settings?.country || 'IR'),
    },
    ...(Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
      ? { geo: { '@type': 'GeoCoordinates', latitude: lat, longitude: lng } }
      : {}),
    openingHoursSpecification,
    ...(sameAs.length ? { sameAs } : {}),
  };
}

export async function injectBrandingSeoHtml(
  html: string,
  c: Context<TenantEnv>,
  pathname: string,
): Promise<string> {
  if (!['/about', '/contact', '/feedback', '/partnership', '/journal'].includes(pathname)) return html;
  const langParam = c.req.query('lang');
  const locale: 'fa' | 'en' = langParam === 'en' ? 'en' : langParam === 'fa' ? 'fa' : 'fa';
  const settings = await c.env.DB?.prepare('SELECT business_name, tagline, logo_url, city, country, address, contact_phone FROM business_settings WHERE id = ?')
    .bind('business_config')
    .first<Record<string, any>>()
    .catch(() => null);
  const profile = await c.env.DB?.prepare('SELECT * FROM branding_profile WHERE id = ?')
    .bind('default')
    .first<Record<string, any>>()
    .catch(() => null);
  const hours = (
    await c.env.DB?.prepare('SELECT * FROM branding_hours ORDER BY weekday ASC')
      .all<BrandingHoursRow>()
      .catch(() => ({ results: [] as BrandingHoursRow[] }))
  ).results ?? [];

  const origin = new URL(c.req.url).origin;
  const jsonLd = buildLocalBusinessJsonLd(origin, settings, profile, hours, locale);
  const titleMap: Record<string, { fa: string; en: string }> = {
    '/about': { fa: 'درباره ما', en: 'About Us' },
    '/contact': { fa: 'تماس و آدرس', en: 'Contact & Address' },
    '/feedback': { fa: 'ثبت نظر و شکایت', en: 'Feedback & Complaints' },
    '/partnership': { fa: 'همکاری و مشارکت', en: 'Partnership & Careers' },
    '/journal': { fa: 'مجله', en: 'Journal' },
  };
  const pageTitle = `${settings?.business_name || 'CHTH Business'} — ${titleMap[pathname]?.[locale] || ''}`;
  const desc = (locale === 'fa' ? profile?.about_fa : profile?.about_en) || settings?.tagline || pageTitle;
  const ogImg = profile?.cover_url || profile?.logo_url || settings?.logo_url || '';

  const tags = [
    `<meta property="og:title" content="${escapeHtml(pageTitle)}" />`,
    `<meta property="og:description" content="${escapeHtml(String(desc).slice(0, 200))}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="${locale === 'fa' ? 'fa_IR' : 'en_US'}" />`,
    `<meta property="og:url" content="${escapeHtml(`${origin}${pathname}`)}" />`,
    ogImg ? `<meta property="og:image" content="${escapeHtml(String(ogImg))}" />` : '',
    `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>`,
  ]
    .filter(Boolean)
    .join('\n    ');

  return html.replace('</head>', `    ${tags}\n  </head>`);
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw !== 'string' || !raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function registerBrandingRoutes(
  app: Hono<TenantEnv>,
  options: { fetchImpl?: typeof fetch } = {},
) {
  const fetchImpl = options.fetchImpl ?? fetch;

  app.get('/api/branding', async (c) => {
    const profile = await c.env.DB.prepare('SELECT * FROM branding_profile WHERE id = ?')
      .bind('default')
      .first<Record<string, any>>();
    const hours = (
      await c.env.DB.prepare('SELECT * FROM branding_hours ORDER BY weekday ASC').all<BrandingHoursRow>()
    ).results ?? [];
    const settings = await c.env.DB.prepare(
      'SELECT business_name, vertical, tagline, logo_url, brand_primary, time_zone, contact_phone, address, city, country, calendar_system FROM business_settings WHERE id = ?',
    )
      .bind('business_config')
      .first<Record<string, any>>();

    const origin = new URL(c.req.url).origin;
    const lang = c.req.query('lang') === 'en' ? 'en' : 'fa';
    const turnstileSecret = c.env.TURNSTILE_SECRET_KEY || c.env.TURNSTILE_SECRET || '';
    const turnstileSiteKey = c.env.TURNSTILE_SITE_KEY || '';

    return c.json({
      profile: profile
        ? {
            about_fa: profile.about_fa,
            about_en: profile.about_en,
            story_fa: profile.story_fa,
            story_en: profile.story_en,
            values: parseJsonSafe(profile.values_json, []),
            team: parseJsonSafe(profile.team_json, []),
            logo_url: profile.logo_url || settings?.logo_url || '',
            cover_url: profile.cover_url || '',
            gallery: parseJsonSafe(profile.gallery_json, []),
            social: parseJsonSafe(profile.social_json, {}),
            address: parseJsonSafe(profile.address_json, {}),
            holiday_overrides: parseJsonSafe(profile.holiday_overrides_json, []),
            consent_fa: profile.consent_fa,
            consent_en: profile.consent_en,
            retention_days: Number(profile.retention_days || 365),
            quiet_hours_start: profile.quiet_hours_start || '',
            quiet_hours_end: profile.quiet_hours_end || '',
            updated_at: profile.updated_at,
          }
        : null,
      hours,
      turnstile: {
        enabled: Boolean(turnstileSecret && turnstileSiteKey),
        siteKey: turnstileSiteKey,
      },
      jsonLd: buildLocalBusinessJsonLd(origin, settings, profile, hours, lang),
    });
  });

  app.put('/api/branding', requireBrandingPermission('branding.edit', ['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, any>;
    const now = new Date().toISOString();
    const existing = await c.env.DB.prepare('SELECT * FROM branding_profile WHERE id = ?')
      .bind('default')
      .first<Record<string, any>>();

    const aboutFa = sanitizeSafeMarkdown(body.about_fa ?? existing?.about_fa ?? '');
    const aboutEn = sanitizeSafeMarkdown(body.about_en ?? existing?.about_en ?? '');
    const storyFa = sanitizeSafeMarkdown(body.story_fa ?? existing?.story_fa ?? '');
    const storyEn = sanitizeSafeMarkdown(body.story_en ?? existing?.story_en ?? '');

    const values = Array.isArray(body.values)
      ? body.values.slice(0, 12).map((v: any) => ({
          title_fa: sanitizeText(v?.title_fa, 80),
          title_en: sanitizeText(v?.title_en, 80),
          body_fa: sanitizeText(v?.body_fa, 280),
          body_en: sanitizeText(v?.body_en, 280),
        }))
      : parseJsonSafe(existing?.values_json, []);

    const team = Array.isArray(body.team)
      ? body.team.slice(0, 24).map((m: any) => ({
          name_fa: sanitizeText(m?.name_fa, 80),
          name_en: sanitizeText(m?.name_en, 80),
          role_fa: sanitizeText(m?.role_fa, 80),
          role_en: sanitizeText(m?.role_en, 80),
          avatar_url: isValidSafeUrl(String(m?.avatar_url || '')) ? String(m?.avatar_url || '').slice(0, 500) : '',
        }))
      : parseJsonSafe(existing?.team_json, []);

    const gallery = Array.isArray(body.gallery)
      ? body.gallery
          .slice(0, 12)
          .map((g: any) => ({
            url: isValidSafeUrl(String(g?.url || '')) ? String(g?.url || '').slice(0, 500) : '',
            caption_fa: sanitizeText(g?.caption_fa, 120),
            caption_en: sanitizeText(g?.caption_en, 120),
          }))
          .filter((g: any) => g.url)
      : parseJsonSafe(existing?.gallery_json, []);

    const logoUrl = body.logo_url !== undefined
      ? (isValidSafeUrl(String(body.logo_url || '')) ? String(body.logo_url || '').slice(0, 500) : '')
      : String(existing?.logo_url || '');
    const coverUrl = body.cover_url !== undefined
      ? (isValidSafeUrl(String(body.cover_url || '')) ? String(body.cover_url || '').slice(0, 500) : '')
      : String(existing?.cover_url || '');

    const socialRaw = body.social && typeof body.social === 'object' ? body.social : parseJsonSafe(existing?.social_json, {});
    const social = {
      phone: sanitizeText(socialRaw.phone, 40),
      whatsapp: sanitizeText(socialRaw.whatsapp, 120),
      telegram: sanitizeText(socialRaw.telegram, 120),
      instagram: sanitizeText(socialRaw.instagram, 120),
      website: isValidSafeUrl(String(socialRaw.website || '')) ? String(socialRaw.website || '').slice(0, 200) : '',
    };

    const addrRaw = body.address && typeof body.address === 'object' ? body.address : parseJsonSafe(existing?.address_json, {});
    const address = {
      province_fa: sanitizeText(addrRaw.province_fa, 80),
      province_en: sanitizeText(addrRaw.province_en, 80),
      city_fa: sanitizeText(addrRaw.city_fa, 80),
      city_en: sanitizeText(addrRaw.city_en, 80),
      street_fa: sanitizeText(addrRaw.street_fa, 240),
      street_en: sanitizeText(addrRaw.street_en, 240),
      postal_code: sanitizeText(addrRaw.postal_code, 20),
      lat: addrRaw.lat !== undefined && addrRaw.lat !== '' ? Number(addrRaw.lat) : null,
      lng: addrRaw.lng !== undefined && addrRaw.lng !== '' ? Number(addrRaw.lng) : null,
      directions_fa: sanitizeText(addrRaw.directions_fa, 400),
      directions_en: sanitizeText(addrRaw.directions_en, 400),
      parking_fa: sanitizeText(addrRaw.parking_fa, 300),
      parking_en: sanitizeText(addrRaw.parking_en, 300),
      map_provider: ['osm', 'neshan', 'balad'].includes(String(addrRaw.map_provider)) ? String(addrRaw.map_provider) : 'osm',
    };

    const holidayOverrides = Array.isArray(body.holiday_overrides)
      ? body.holiday_overrides.slice(0, 30).map((h: any) => ({
          date: sanitizeText(h?.date, 20),
          is_closed: Boolean(h?.is_closed),
          open_time: /^\d{2}:\d{2}$/.test(String(h?.open_time || '')) ? String(h.open_time) : '',
          close_time: /^\d{2}:\d{2}$/.test(String(h?.close_time || '')) ? String(h.close_time) : '',
          note_fa: sanitizeText(h?.note_fa, 100),
          note_en: sanitizeText(h?.note_en, 100),
        }))
      : parseJsonSafe(existing?.holiday_overrides_json, []);

    const retentionDays = Math.max(1, Math.min(3650, Math.round(Number(body.retention_days ?? existing?.retention_days ?? 365))));
    const consentFa = sanitizeText(body.consent_fa ?? existing?.consent_fa ?? '', 500);
    const consentEn = sanitizeText(body.consent_en ?? existing?.consent_en ?? '', 500);
    const quietStart = /^\d{2}:\d{2}$/.test(String(body.quiet_hours_start || '')) ? String(body.quiet_hours_start) : String(body.quiet_hours_start === '' ? '' : existing?.quiet_hours_start || '');
    const quietEnd = /^\d{2}:\d{2}$/.test(String(body.quiet_hours_end || '')) ? String(body.quiet_hours_end) : String(body.quiet_hours_end === '' ? '' : existing?.quiet_hours_end || '');

    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `INSERT INTO branding_profile (
          id, about_fa, about_en, story_fa, story_en, values_json, team_json,
          logo_url, cover_url, gallery_json, social_json, address_json,
          holiday_overrides_json, consent_fa, consent_en, retention_days,
          quiet_hours_start, quiet_hours_end, updated_at
        ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          about_fa = excluded.about_fa,
          about_en = excluded.about_en,
          story_fa = excluded.story_fa,
          story_en = excluded.story_en,
          values_json = excluded.values_json,
          team_json = excluded.team_json,
          logo_url = excluded.logo_url,
          cover_url = excluded.cover_url,
          gallery_json = excluded.gallery_json,
          social_json = excluded.social_json,
          address_json = excluded.address_json,
          holiday_overrides_json = excluded.holiday_overrides_json,
          consent_fa = excluded.consent_fa,
          consent_en = excluded.consent_en,
          retention_days = excluded.retention_days,
          quiet_hours_start = excluded.quiet_hours_start,
          quiet_hours_end = excluded.quiet_hours_end,
          updated_at = excluded.updated_at`,
      ).bind(
        aboutFa,
        aboutEn,
        storyFa,
        storyEn,
        JSON.stringify(values),
        JSON.stringify(team),
        logoUrl,
        coverUrl,
        JSON.stringify(gallery),
        JSON.stringify(social),
        JSON.stringify(address),
        JSON.stringify(holidayOverrides),
        consentFa,
        consentEn,
        retentionDays,
        quietStart,
        quietEnd,
        now,
      ),
    ];

    if (Array.isArray(body.hours)) {
      for (const h of body.hours) {
        const weekday = Number(h?.weekday);
        if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) continue;
        const openTime = /^\d{2}:\d{2}$/.test(String(h?.open_time || '')) ? String(h.open_time) : '09:00';
        const closeTime = /^\d{2}:\d{2}$/.test(String(h?.close_time || '')) ? String(h.close_time) : '21:00';
        stmts.push(
          c.env.DB.prepare(
            `INSERT INTO branding_hours (weekday, open_time, close_time, is_closed, note_fa, note_en)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(weekday) DO UPDATE SET
               open_time = excluded.open_time,
               close_time = excluded.close_time,
               is_closed = excluded.is_closed,
               note_fa = excluded.note_fa,
               note_en = excluded.note_en`,
          ).bind(weekday, openTime, closeTime, h?.is_closed ? 1 : 0, sanitizeText(h?.note_fa, 100), sanitizeText(h?.note_en, 100)),
        );
      }
    }

    await c.env.DB.batch(stmts);
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
  });

  app.post('/api/branding/attachments', async (c) => {
    const ip = c.req.header('CF-Connecting-IP') || 'local';
    const ipHash = await sha256Hex(ip);
    const rl = await checkBrandingRateLimit(c.env.KV, ipHash, null);
    if (!rl.allowed) {
      return c.json({ success: false, message: 'Too many requests.' }, 429, { 'Retry-After': String(rl.retryAfterSec || 900) });
    }
    if (!c.env.MEDIA_R2) {
      return c.json(
        {
          success: false,
          r2Enabled: false,
          error: 'r2_not_provisioned',
          message: 'R2 storage is not provisioned.',
        },
        501,
      );
    }
    const form = await c.req.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return c.json({ success: false, message: 'Missing file upload.' }, 400);
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return c.json({ success: false, message: 'Only JPEG, PNG, and WebP images are allowed.' }, 400);
    }
    if (file.size <= 0 || file.size > 2 * 1024 * 1024) {
      return c.json({ success: false, message: 'Image must be 2 MB or smaller.' }, 400);
    }
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const key = `branding/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;
    await c.env.MEDIA_R2.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
    return c.json({ success: true, url: `/api/media/${key}` }, 201);
  });

  async function handleSubmission(c: Context<TenantEnv>, kind: 'feedback' | 'partnership') {
    const body = (await c.req.json().catch(() => ({}))) as Record<string, any>;
    // Honeypot check: reject silently with fake success to avoid training bots
    if (typeof body.website_hp === 'string' && body.website_hp.trim().length > 0) {
      return c.json({ success: true, id: `bin_${crypto.randomUUID()}` }, 201);
    }

    const message = sanitizeText(body.message, 2000);
    if (message.length < 5) {
      return c.json({ success: false, message: 'Message must be at least 5 characters.' }, 400);
    }
    if (body.consent_accepted !== true) {
      return c.json({ success: false, message: 'Privacy consent is required.' }, 400);
    }

    const subtype = sanitizeText(body.subtype || (kind === 'feedback' ? 'suggestion' : 'collaboration'), 40);
    const allowedSubtypes =
      kind === 'feedback'
        ? ['suggestion', 'complaint', 'praise']
        : ['supplier', 'sponsor', 'collaboration', 'hiring'];
    if (!allowedSubtypes.includes(subtype)) {
      return c.json({ success: false, message: 'Invalid submission type.' }, 400);
    }

    const senderName = sanitizeText(body.sender_name, 100);
    const companyName = sanitizeText(body.company_name, 120);
    const contact = sanitizeText(body.contact, 120);
    if (kind === 'partnership' && (!senderName || !contact)) {
      return c.json({ success: false, message: 'Name and contact details are required for partnership inquiries.' }, 400);
    }

    let rating: number | null = null;
    if (kind === 'feedback' && body.rating !== undefined && body.rating !== null && body.rating !== '') {
      const n = Number(body.rating);
      if (!Number.isInteger(n) || n < 1 || n > 5) {
        return c.json({ success: false, message: 'Rating must be between 1 and 5.' }, 400);
      }
      rating = n;
    }

    const referenceCode = sanitizeText(body.reference_code, 60);
    const links = Array.isArray(body.links)
      ? body.links
          .slice(0, 5)
          .map((l: unknown) => String(l || '').trim())
          .filter((l: string) => isValidSafeUrl(l) && l.length > 0)
      : [];

    const attachmentUrl = typeof body.attachment_url === 'string' && isValidSafeUrl(body.attachment_url)
      ? body.attachment_url.slice(0, 500)
      : '';

    const ip = c.req.header('CF-Connecting-IP') || 'local';
    const ipHash = await sha256Hex(ip);
    const contactHash = contact ? await sha256Hex(contact.toLowerCase()) : null;

    const rl = await checkBrandingRateLimit(c.env.KV, ipHash, contactHash);
    if (!rl.allowed) {
      return c.json(
        { success: false, error: 'rate_limited', message: 'Too many submissions. Please try again later.' },
        429,
        { 'Retry-After': String(rl.retryAfterSec || 900) },
      );
    }

    const turnstile = await verifyTurnstileToken(body['cf-turnstile-response'] ?? body.turnstile_token, {
      secret: c.env.TURNSTILE_SECRET_KEY || c.env.TURNSTILE_SECRET,
      expectedAction: kind === 'feedback' ? 'branding_feedback' : 'branding_partnership',
      expectedHostnames: c.env.TURNSTILE_HOSTNAMES,
      remoteIp: ip,
      fetchImpl,
    });
    if (!turnstile.ok) {
      return c.json({ success: false, error: turnstile.error || 'turnstile_failed', message: 'Bot verification failed.' }, 403);
    }

    const profile = await c.env.DB.prepare('SELECT retention_days, quiet_hours_start, quiet_hours_end FROM branding_profile WHERE id = ?')
      .bind('default')
      .first<{ retention_days: number; quiet_hours_start: string; quiet_hours_end: string }>();
    const settings = await c.env.DB.prepare('SELECT business_name, time_zone FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ business_name: string; time_zone: string }>();

    const retentionDays = Math.max(1, Number(profile?.retention_days ?? 365));
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + retentionDays * 86_400_000).toISOString();
    const id = `bin_${crypto.randomUUID()}`;

    const row: BrandingInboxRow = {
      id,
      kind,
      subtype,
      sender_name: senderName,
      company_name: companyName,
      contact,
      rating,
      reference_code: referenceCode,
      links_json: JSON.stringify(links),
      message,
      attachment_url: attachmentUrl,
      consent_accepted: 1,
      status: 'new',
      assignee_id: null,
      internal_notes: '',
      ip_hash: ipHash,
      created_at: createdAt,
      updated_at: createdAt,
      expires_at: expiresAt,
    };

    await c.env.DB.prepare(
      `INSERT INTO branding_inbox (
        id, kind, subtype, sender_name, company_name, contact, rating,
        reference_code, links_json, message, attachment_url, consent_accepted,
        status, assignee_id, internal_notes, ip_hash, created_at, updated_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        row.id,
        row.kind,
        row.subtype,
        row.sender_name,
        row.company_name,
        row.contact,
        row.rating,
        row.reference_code,
        row.links_json,
        row.message,
        row.attachment_url,
        row.consent_accepted,
        row.status,
        row.assignee_id,
        row.internal_notes,
        row.ip_hash,
        row.created_at,
        row.updated_at,
        row.expires_at,
      )
      .run();

    const notifier = createTelegramBrandingNotifier(c.env, c.env.DB, fetchImpl);
    const notifyRes = await notifier.notifySubmission({
      tenantName: settings?.business_name || 'CHTH Business',
      row,
      timeZone: settings?.time_zone || 'Asia/Tehran',
      quietStart: profile?.quiet_hours_start || '',
      quietEnd: profile?.quiet_hours_end || '',
    });

    return c.json({ success: true, id, notified: notifyRes.sent }, 201);
  }

  app.post('/api/branding/feedback', (c) => handleSubmission(c, 'feedback'));
  app.post('/api/branding/partnership', (c) => handleSubmission(c, 'partnership'));

  app.get('/api/branding/inbox/unread', requireBrandingPermission('branding.inbox.read', ['admin', 'desk']), async (c) => {
    const row = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM branding_inbox WHERE status = 'new'").first<{ n: number }>();
    return c.json({ unread: Number(row?.n || 0) });
  });

  app.get('/api/branding/inbox', requireBrandingPermission('branding.inbox.read', ['admin', 'desk']), async (c) => {
    const kind = c.req.query('kind');
    const status = c.req.query('status');
    const q = (c.req.query('q') || '').trim();
    const where: string[] = [];
    const params: unknown[] = [];

    if (kind === 'feedback' || kind === 'partnership') {
      where.push('kind = ?');
      params.push(kind);
    }
    if (status && ['new', 'in_progress', 'resolved', 'archived'].includes(status)) {
      where.push('status = ?');
      params.push(status);
    }
    if (q) {
      where.push('(sender_name LIKE ? OR company_name LIKE ? OR contact LIKE ? OR message LIKE ? OR reference_code LIKE ?)');
      const pat = `%${q}%`;
      params.push(pat, pat, pat, pat, pat);
    }

    const sql = `SELECT * FROM branding_inbox${where.length ? ` WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC LIMIT 250`;
    const { results } = await c.env.DB.prepare(sql).bind(...params).all<BrandingInboxRow>();
    return c.json({ data: results ?? [] });
  });

  app.patch('/api/branding/inbox/:id', requireBrandingPermission('branding.inbox.manage', ['admin', 'desk']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as { status?: string; assignee_id?: string | null; internal_notes?: string };
    const existing = await c.env.DB.prepare('SELECT id FROM branding_inbox WHERE id = ?').bind(id).first();
    if (!existing) return c.json({ success: false, message: 'Submission not found.' }, 404);

    if (body.status !== undefined && !['new', 'in_progress', 'resolved', 'archived'].includes(body.status)) {
      return c.json({ success: false, message: 'Invalid status.' }, 400);
    }
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `UPDATE branding_inbox
       SET status = COALESCE(?, status),
           assignee_id = CASE WHEN ? THEN ? ELSE assignee_id END,
           internal_notes = COALESCE(?, internal_notes),
           updated_at = ?
       WHERE id = ?`,
    )
      .bind(
        body.status ?? null,
        body.assignee_id !== undefined ? 1 : 0,
        body.assignee_id ?? null,
        body.internal_notes !== undefined ? sanitizeText(body.internal_notes, 2000) : null,
        now,
        id,
      )
      .run();
    return c.json({ success: true });
  });

  app.get('/api/branding/inbox/export.csv', requireBrandingPermission('branding.inbox.read', ['admin']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM branding_inbox ORDER BY created_at DESC LIMIT 2000').all<BrandingInboxRow>();
    const csv = exportInboxCsv(results ?? []);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="branding-inbox.csv"',
      },
    });
  });

  app.post('/api/branding/retention/run', requireBrandingPermission('branding.inbox.manage', ['admin']), async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { now?: string };
    const nowIso = typeof body.now === 'string' && !Number.isNaN(Date.parse(body.now)) ? body.now : new Date().toISOString();
    const deleted = await purgeExpiredBrandingInbox(c.env.DB, nowIso);
    return c.json({ success: true, deleted });
  });
}
