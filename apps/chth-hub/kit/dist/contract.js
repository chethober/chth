// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.
// The one contract every kit component follows: (locale, opts), plus variant, tone, size and state.
// Old call shapes keep working. buttonHtml({ variant: 'primary' }) is unchanged; buttonHtml('fa', { variant: 'solid', tone: 'accent' }) is the same button in the new names.

import { DEFAULT_LOCALE, isLocale } from './locales.js';

/** @typedef {'solid'|'soft'|'outline'|'ghost'} Variant */
/** @typedef {'neutral'|'accent'|'danger'|'success'|'warning'|'info'} Tone */
/** @typedef {'sm'|'md'|'lg'} Size */

export const VARIANTS = Object.freeze(['solid', 'soft', 'outline', 'ghost']);
export const TONES = Object.freeze(['neutral', 'accent', 'danger', 'success', 'warning', 'info']);
export const SIZES = Object.freeze(['sm', 'md', 'lg']);

// Names already in the wild. Cafe also says accent, tonal and danger-ghost.
const LEGACY = {
  primary: { variant: 'solid', tone: 'accent', className: 'primary' },
  secondary: { variant: 'outline', tone: 'neutral', className: 'secondary' },
  ghost: { variant: 'ghost', tone: 'neutral', className: 'ghost' },
  danger: { variant: 'solid', tone: 'danger', className: 'danger' },
  accent: { variant: 'solid', tone: 'accent', className: 'accent' },
  tonal: { variant: 'soft', tone: 'accent', className: 'tonal' },
  'danger-ghost': { variant: 'ghost', tone: 'danger', className: 'danger-ghost' },
};

const LEGACY_CLASS = {
  'solid accent': 'primary',
  'outline neutral': 'secondary',
  'ghost neutral': 'ghost',
  'solid danger': 'danger',
  'soft accent': 'tonal',
  'ghost danger': 'danger-ghost',
};

/**
 * First argument is a locale, or the options object (the old shape). A locale stuck on `opts.locale` counts too.
 * @param {unknown} a
 * @param {unknown} [b]
 * @returns {{ locale: string, opts: Record<string, unknown> }}
 */
export function take(a, b) {
  if (typeof a === 'string' && isLocale(a)) return { locale: a, opts: b && typeof b === 'object' ? /** @type {Record<string, unknown>} */ (b) : {} };
  const opts = a && typeof a === 'object' ? /** @type {Record<string, unknown>} */ (a) : {};
  const locale = typeof opts.locale === 'string' && isLocale(opts.locale) ? opts.locale : DEFAULT_LOCALE;
  return { locale, opts };
}

/**
 * Resolves variant + tone. A legacy variant with no tone keeps its single class (`primary`), so markup
 * that sites already match does not grow new classes. The new names add `chth-btn--solid chth-btn--accent`
 * and the legacy class as well, so old stylesheets still hit.
 * @param {{ variant?: string, tone?: string, size?: string }} opts
 * @param {{ defaultVariant?: string, defaultTone?: string, legacyDefault?: string }} [fallback]
 */
export function paint(opts = {}, fallback = {}) {
  const asked = opts.variant ?? fallback.defaultVariant ?? 'secondary';
  const legacy = !opts.tone && Object.hasOwn(LEGACY, asked) ? LEGACY[asked] : null;
  // primary/secondary/ghost/danger keep a single class, so existing markup matches byte for byte.
  // Cafe's accent/tonal/danger-ghost also keep that class, and gain the shared variant and tone.
  const preserved = new Set(['primary', 'secondary', 'ghost', 'danger']);
  if (legacy && preserved.has(asked)) {
    return { variant: legacy.variant, tone: legacy.tone, legacy: legacy.className, fresh: false, size: sizeOf(opts.size) };
  }
  if (legacy) {
    return { variant: legacy.variant, tone: legacy.tone, legacy: legacy.className, fresh: true, size: sizeOf(opts.size) };
  }
  const variant = VARIANTS.includes(asked) ? asked : (fallback.defaultVariant && VARIANTS.includes(fallback.defaultVariant) ? fallback.defaultVariant : 'solid');
  const tone = TONES.includes(opts.tone) ? opts.tone : (fallback.defaultTone ?? 'accent');
  return { variant, tone, legacy: LEGACY_CLASS[`${variant} ${tone}`] ?? null, fresh: true, size: sizeOf(opts.size) };
}

export function sizeOf(size, allowed = SIZES, fallback = 'md') {
  return allowed.includes(size) ? size : fallback;
}

/** Class string for a button. Legacy calls stay byte-for-byte what they were. */
export function buttonClasses(opts = {}) {
  const p = paint(opts, { defaultVariant: 'secondary', defaultTone: 'neutral' });
  const extra = [opts.iconOnly ? 'chth-btn--icon' : '', opts.block ? 'chth-btn--block' : '', opts.loading ? 'is-loading' : ''].filter(Boolean);
  if (!p.fresh) return ['chth-btn', `chth-btn--${p.legacy}`, `chth-btn--${p.size}`, ...extra].filter(Boolean).join(' ');
  const names = ['chth-btn', `chth-btn--${p.variant}`, `chth-btn--${p.tone}`];
  if (p.legacy && p.legacy !== p.variant && p.legacy !== p.tone) names.push(`chth-btn--${p.legacy}`);
  names.push(`chth-btn--${p.size}`, ...extra);
  return names.join(' ');
}

/** First-strong isolate, so a Latin fragment keeps its order inside Persian or Arabic. */
export const isolate = (s) => `\u2068${s}\u2069`;

/** Isolate when the string mixes a Latin run into an RTL locale. English is left untouched. */
export function bidi(s, locale) {
  const text = String(s ?? '');
  if ((locale === 'fa' || locale === 'ar') && /[A-Za-z0-9]/.test(text)) return isolate(text);
  return text;
}

/** Digits for the locale (Persian digits in fa). */
export function digits(n, locale, options) {
  return new Intl.NumberFormat(locale || 'en', options).format(n);
}

/** "18:30" as the locale writes a time: 24-hour, the locale's digits, no AM/PM. */
export function formatTime(value, locale = 'en') {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ''));
  if (!m) return '';
  const t = Date.UTC(2020, 0, 1, Math.min(23, +m[1]), Math.min(59, +m[2]));
  try {
    return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(new Date(t));
  } catch {
    return `${m[1].padStart(2, '0')}:${m[2]}`;
  }
}
