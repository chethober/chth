// Puts a site's CSS on the kit's tokens, and reports what's left.
//
//   node scripts/tokens.mjs audit <file|dir>...   counts raw values per kind, and the most common ones
//   node scripts/tokens.mjs apply <file|dir>...   replaces raw values with the kit's tokens
//   … --exact                                      only values exactly on a step, nothing moves
//
// `apply` swaps spacing, font sizes, corners and durations for the token of the same size
// (8px → var(--chth-space-8), 0.875rem → var(--chth-text-14), 200ms → var(--chth-dur-200), the
// kit's easing curves), reading the scales from kit/brand/tokens.json. A value off the scale moves
// to the nearest step within 1px (20% for durations), so the page looks the same; hairlines under
// 2px, 1ms reduced-motion tricks, and values inside calc()/clamp() stay as written. Lengths in px
// and rem compare at the default 16px. What's left is a person's call: a new step, or the site's
// own look. It reads CSS, and CSS inside .ts/.tsx/.js files (template strings and style objects).
// It skips files whose CSS no page with brand.css reads (see skipReason): generated or vendored
// files, Satori images, and anything marked `chth-tokens: off`.

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HUB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Which properties each kind covers. */
const KINDS = {
  motion: /^(transition|transition-duration|transition-timing-function|transition-delay|animation|animation-duration|animation-timing-function|animation-delay)$/,
  radius: /^border(-(top|bottom|start|end)-(left|right|start|end))?-radius$/,
  text: /^font-size$/,
  space: /^(padding|margin|gap|row-gap|column-gap)(-(top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?$/,
};

const num = (v) => Number.parseFloat(v);
/** px for a length (rem at the default 16px), ms for a duration; null for anything else. */
function measure(word) {
  const m = /^(-?\d*\.?\d+)(ms|s|px|rem)$/.exec(word);
  if (!m) return null;
  const n = num(m[1]);
  return { n: m[2] === 's' ? n * 1000 : m[2] === 'rem' ? n * 16 : n, unit: m[2] === 's' || m[2] === 'ms' ? 'ms' : 'px' };
}
const easing = (s) => s.replace(/\s+/g, '').replace(/(^|[(,])0\./g, '$1.');

/**
 * The scales from tokens.json as sorted [size, var] steps per kind, and the rules for snapping:
 * a value moves to the nearest step within `tol` (px, or a share of the duration), ties to the
 * smaller step; values under `min` (hairlines, reduced-motion 1ms) and over `max` stay as written.
 */
export function tokenTable(tokens, { exact = false } = {}) {
  const steps = (entries) => entries.map(([v, name]) => [measure(v).n, name]).sort((a, b) => a[0] - b[0]);
  const named = Object.entries(tokens.radius).map(([k, v]) => [v, `var(--chth-radius-${k})`]);
  const t = {
    ease: new Map(Object.entries(tokens.motion).filter(([k]) => k.startsWith('ease')).map(([k, v]) => [easing(v), `var(--chth-${kebab(k)})`])),
    space: { steps: steps(Object.entries(tokens.space).map(([k, v]) => [v, `var(--chth-space-${k})`])), tol: 1, min: 2 },
    text: { steps: steps(Object.entries(tokens.text).map(([k, v]) => [v, `var(--chth-text-${k})`])), tol: 1, min: 0 },
    // Named corners (sm, md…) win over the numbered ones; 999px is a pill too.
    radius: { steps: steps([...named.filter(([v]) => v !== '9999px'), ['999px', 'var(--chth-radius-full)'], ['9999px', 'var(--chth-radius-full)']]), tol: 1, min: 2 },
    motion: { steps: steps(Object.entries(tokens.duration).map(([k, v]) => [v, `var(--chth-dur-${k})`])), tol: 0.2, min: 10, max: 3000, share: true },
  };
  // --exact: lengths only when already on a step (a pixel-art skin whose odd pixels are the look);
  // durations still move, as nobody sees 160ms become 150ms.
  if (exact) for (const k of ['space', 'text', 'radius']) t[k].tol = 0;
  return t;
}

function snap(scale, n) {
  const a = Math.abs(n);
  if (a < scale.min || (scale.max && a > scale.max)) return null;
  let best = null;
  for (const [size, name] of scale.steps) {
    const d = Math.abs(size - a);
    if (d > (scale.share ? scale.tol * a : scale.tol) + 1e-9) continue;
    if (!best || d < best.d - 1e-9) best = { d, name };
  }
  if (!best) return null;
  return { name: n < 0 ? `calc(-1 * ${best.name})` : best.name, exact: best.d < 1e-9 };
}

// A value runs to the end of the declaration; in a style object, a quoted value ends at its quote.
const DECL = /(^|[{;\s"'`(,])(-?[a-zA-Z-]+)(\s*:\s*)('[^'\n]*'|"[^"\n]*"|[^;{}\n]+)/g;
const kindOf = (prop) => {
  const p = kebab(prop);
  if (p === 'font') return 'text';
  return Object.keys(KINDS).find((k) => KINDS[k].test(p)) ?? null;
};

/**
 * Rewrites one declaration's value. Only whole words outside var()/calc() are swapped, so a
 * value the site already computes is never touched.
 */
function rewriteValue(kind, value, table, tally) {
  if (/\b(calc|clamp|min|max|env)\(/.test(value) && kind !== 'motion') return value;
  let out = value;
  if (kind === 'motion') {
    out = out.replace(/cubic-bezier\([^)]*\)/g, (c) => {
      const v = table.ease.get(easing(c));
      tally(kind, c, !!v);
      return v ?? c;
    });
  }
  const scale = table[kind];
  const swap = (chunk) => chunk.replace(/(^|[\s,'"`])(-?\d*\.?\d+(?:ms|s|px|rem))(?=$|[\s,;'"`!/])/g, (all, pre, word) => {
    const m = measure(word);
    if (!m || m.n === 0) return all;
    if ((kind === 'motion') !== (m.unit === 'ms')) return all;
    const v = snap(scale, m.n);
    tally(kind, word, !!v, v && !v.exact ? v.name : null);
    return v ? pre + v.name : all;
  });
  // Only words outside parentheses: a var() fallback or a function's argument stays as written.
  let res = '', depth = 0, chunk = '';
  for (const ch of out) {
    if (ch === '(') { if (depth === 0) { res += swap(chunk); chunk = ''; } depth++; res += ch; continue; }
    if (depth > 0) { if (ch === ')') depth--; res += ch; continue; }
    chunk += ch;
  }
  return res + swap(chunk);
}

/** Rewrites a file's text; returns { text, counts } where counts[kind] = { token, swapped, raw: Map }. */
export function rewrite(text, table, { apply = true } = {}) {
  const counts = {};
  const tally = (kind, word, ok, snapped) => {
    const c = counts[kind] ??= { token: 0, raw: new Map(), swapped: 0 };
    c.snaps ??= new Map();
    if (ok) c.swapped++;
    else c.raw.set(word, (c.raw.get(word) ?? 0) + 1);
    if (snapped) { const k = `${word} → ${snapped.replace(/^var\(--chth-|\)$/g, '')}`; c.snaps.set(k, (c.snaps.get(k) ?? 0) + 1); }
  };
  const next = text.replace(DECL, (all, pre, prop, sep, value, offset) => {
    const kind = kindOf(prop);
    if (!kind) return all;
    // Options for scroll observers look like CSS but are read by JavaScript (no var() there)
    if (/(useInView|useScroll|IntersectionObserver|rootMargin)\b[^;]{0,160}$/.test(text.slice(Math.max(0, offset - 200), offset))) return all;
    const c = counts[kind] ??= { token: 0, raw: new Map(), swapped: 0, snaps: new Map() };
    c.token += (value.match(/var\(--chth-/g) ?? []).length;
    const v = rewriteValue(kind, value, table, tally);
    return apply ? pre + prop + sep + v : all;
  });
  return { text: next, counts };
}

const EXT = new Set(['.css', '.ts', '.tsx', '.js', '.mjs']);

/**
 * Files whose CSS isn't read by a browser page with brand.css loaded, so var(--chth-*) would mean
 * nothing there: generated or vendored files ("Generated … do not edit"), images drawn by Satori
 * (next/og, ImageResponse), and any file marked `chth-tokens: off` (an Office export, an email).
 */
export function skipReason(text) {
  if (/chth-tokens:\s*off/.test(text)) return 'marked chth-tokens: off';
  if (/generated[^\n]{0,120}(do not|don't) edit/i.test(text.slice(0, 400))) return 'generated';
  if (/\b(ImageResponse|from ['"](next\/og|@vercel\/og|satori)['"])/.test(text)) return 'drawn by Satori';
  return null;
}
function files(paths) {
  const out = [];
  const walk = (p) => {
    const s = statSync(p);
    if (s.isDirectory()) {
      for (const n of readdirSync(p)) if (!/^(node_modules|dist|release|\.next|out|chth-kit|\.git)$/.test(n)) walk(join(p, n));
    } else if (EXT.has(extname(p)) && !/\.(test|spec|d)\.[a-z]+$/.test(p)) out.push(p);
  };
  for (const p of paths) walk(resolve(p));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const exact = args.includes('--exact');
  const [cmd, ...paths] = args.filter((a) => a !== '--exact');
  if (!['audit', 'apply'].includes(cmd) || !paths.length) {
    console.error('Usage: node scripts/tokens.mjs audit|apply [--exact] <file|dir>...');
    process.exit(2);
  }
  const tokens = JSON.parse(readFileSync(join(HUB, 'kit/brand/tokens.json'), 'utf8'));
  const table = tokenTable(tokens, { exact });
  const total = {};
  let changed = 0;
  for (const f of files(paths)) {
    const src = readFileSync(f, 'utf8');
    const why = skipReason(src);
    if (why) { if (rewrite(src, table, { apply: false }).text && /var\(|\d(px|rem|ms)/.test(src)) console.log(`skip ${relative(process.cwd(), f)} (${why})`); continue; }
    const { text, counts } = rewrite(src, table, { apply: cmd === 'apply' });
    if (cmd === 'apply' && text !== src) { writeFileSync(f, text); changed++; }
    for (const [k, c] of Object.entries(counts)) {
      const t = total[k] ??= { token: 0, swapped: 0, raw: new Map(), snaps: new Map() };
      t.token += c.token; t.swapped += c.swapped;
      for (const [w, n] of c.raw) t.raw.set(w, (t.raw.get(w) ?? 0) + n);
      for (const [w, n] of c.snaps ?? []) t.snaps.set(w, (t.snaps.get(w) ?? 0) + n);
    }
  }
  for (const [k, t] of Object.entries(total)) {
    const raw = [...t.raw.values()].reduce((a, b) => a + b, 0);
    const top = [...t.raw].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w, n]) => `${w}×${n}`).join(' ');
    const label = cmd === 'apply' ? `tokens ${String(t.token + t.swapped).padStart(4)} (+${t.swapped})` : `tokens ${String(t.token).padStart(4)}  could be ${String(t.swapped).padStart(4)}`;
    console.log(`${k.padEnd(6)} ${label}   raw ${String(raw).padStart(4)}   ${top}`);
    if (t.snaps.size) console.log(`       moved to the nearest step: ${[...t.snaps].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w}×${n}`).join('  ')}`);
  }
  if (cmd === 'apply') console.log(`${changed} file(s) changed${paths.length ? ` under ${paths.map((p) => relative(process.cwd(), resolve(p)) || '.').join(', ')}` : ''}.`);
}
