// Checks the kit's text/background pairs against WCAG. Tokens are the source of the colours;
// this fails the build when a pair that the components actually paint drops under AA
// (4.5:1 for text, 3:1 for a focus ring or other non-text UI).
//
//   node scripts/contrast.mjs

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TOKENS = join(dirname(fileURLToPath(import.meta.url)), '../kit/brand/tokens.json');

function channel(hex) {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  return [0, 2, 4].map((i) => Number.parseInt(n.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
}
function luminance(hex) {
  const [r, g, b] = channel(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** Contrast ratio of two #rrggbb colours. */
export function contrast(a, b) {
  const L1 = luminance(a);
  const L2 = luminance(b);
  const [hi, lo] = L1 > L2 ? [L1, L2] : [L2, L1];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Pairs the kit paints. `fg`/`bg` name keys on `color` (light theme uses colorLight when that
 * key is overridden). `min` is 4.5 for text and 3 for non-text UI such as the focus ring.
 */
export const PAIRS = [
  { name: 'text on danger fill', fg: 'onDanger', bg: 'dangerFill', min: 4.5 },
  { name: 'danger text on surface', fg: 'dangerText', bg: 'surface', min: 4.5 },
  { name: 'danger text on raised surface', fg: 'dangerText', bg: 'surfaceRaised', min: 4.5 },
  { name: 'success text on surface', fg: 'successText', bg: 'surface', min: 4.5 },
  { name: 'text on success fill', fg: 'onSuccess', bg: 'successFill', min: 4.5 },
  { name: 'warning text on surface', fg: 'warningText', bg: 'surface', min: 4.5 },
  { name: 'text on warning fill', fg: 'onWarning', bg: 'warningFill', min: 4.5 },
  { name: 'info text on surface', fg: 'infoText', bg: 'surface', min: 4.5 },
  { name: 'text on telegram fill', fg: 'onTelegram', bg: 'telegramFill', min: 4.5 },
  { name: 'text on accent', fg: 'onAccent', bg: 'accent', min: 4.5 },
  { name: 'accent text on surface', fg: 'accentText', bg: 'surface', min: 4.5 },
  { name: 'accent text on raised surface', fg: 'accentText', bg: 'surfaceRaised', min: 4.5 },
  { name: 'body text on surface', fg: 'fg', bg: 'surface', min: 4.5 },
  { name: 'muted text on raised surface', fg: 'muted', bg: 'surfaceRaised', min: 4.5 },
  { name: 'muted text on surface', fg: 'muted', bg: 'surface', min: 4.5 },
  { name: 'disabled text', fg: 'disabledFg', bg: 'disabledBg', min: 4.5 },
  { name: 'focus ring on surface', fg: 'focus', bg: 'surface', min: 3 },
];

export function themeColors(tokens, theme) {
  return theme === 'light' ? { ...tokens.color, ...tokens.colorLight } : { ...tokens.color };
}

/** @returns {{ theme: string, name: string, fg: string, bg: string, ratio: number, min: number }[]} */
export function contrastFailures(tokens, pairs = PAIRS) {
  const out = [];
  for (const theme of ['dark', 'light']) {
    const bag = themeColors(tokens, theme);
    for (const pair of pairs) {
      const fg = bag[pair.fg];
      const bg = bag[pair.bg];
      if (!fg?.startsWith('#') || !bg?.startsWith('#')) continue;
      const ratio = contrast(fg, bg);
      if (ratio + 1e-6 < pair.min) out.push({ theme, name: pair.name, fg, bg, ratio, min: pair.min });
    }
  }
  return out;
}

function main() {
  const tokens = JSON.parse(readFileSync(TOKENS, 'utf8'));
  const bad = contrastFailures(tokens);
  if (!bad.length) {
    console.log(`contrast: ${PAIRS.length} pairs × dark/light pass`);
    return;
  }
  for (const f of bad) console.error(`${f.theme} ${f.name}: ${f.fg} on ${f.bg} = ${f.ratio.toFixed(2)}:1 (need ${f.min})`);
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
