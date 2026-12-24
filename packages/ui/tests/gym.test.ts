import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BODY_PATHS } from '../src/gym/bodyPaths.ts';
import { formatProgressionSuggestion, suggestNextSet } from '../src/gym/types.ts';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function extractVar(block: string, name: string): string {
  const re = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`);
  const m = block.match(re);
  assert.ok(m, `Expected ${name} hex value`);
  return m[1]!;
}

test('suggestNextSet implements double progression accurately', () => {
  assert.equal(suggestNextSet([]), null);

  // Heavy barbell >= 20kg hitting target reps -> +2.5kg
  assert.deepEqual(
    suggestNextSet([{ reps: 10, weight_kg: 60 }, { reps: 12, weight_kg: 60 }], 10),
    { weight_kg: 62.5, reps: 10, reason: 'increase' },
  );

  // Light dumbbell < 20kg hitting target reps -> +1kg
  assert.deepEqual(
    suggestNextSet([{ reps: 12, weight_kg: 12 }, { reps: 12, weight_kg: 12 }], 12),
    { weight_kg: 13, reps: 12, reason: 'increase' },
  );

  // Below target reps -> keep weight and add +1 rep
  assert.deepEqual(
    suggestNextSet([{ reps: 8, weight_kg: 50 }, { reps: 9, weight_kg: 50 }], 10),
    { weight_kg: 50, reps: 9, reason: 'repeat' },
  );

  // Bodyweight -> add +1 rep, capped at 100
  assert.deepEqual(
    suggestNextSet([{ reps: 15, weight_kg: 0 }], 12),
    { weight_kg: 0, reps: 16, reason: 'reps' },
  );
  assert.deepEqual(
    suggestNextSet([{ reps: 100, weight_kg: 0 }], 12),
    { weight_kg: 0, reps: 100, reason: 'reps' },
  );
});

test('formatProgressionSuggestion formats Persian digits in fa and Western digits in en', () => {
  const inc = { weight_kg: 62.5, reps: 10, reason: 'increase' as const };
  assert.equal(formatProgressionSuggestion(inc, 'fa'), 'پیشنهاد امروز: ۶۲.۵ کیلو × ۱۰ ↑');
  assert.equal(formatProgressionSuggestion(inc, 'en'), "Today's target: 62.5 kg × 10 ↑");

  const bw = { weight_kg: 0, reps: 16, reason: 'reps' as const };
  assert.equal(formatProgressionSuggestion(bw, 'fa'), 'پیشنهاد امروز: ۱۶ تکرار');
  assert.equal(formatProgressionSuggestion(bw, 'en'), "Today's target: 16 reps");
});

test('BODY_PATHS exposes front and back anatomy views with expected muscle keys', () => {
  assert.ok(BODY_PATHS.front.outline.length > 0);
  assert.ok(BODY_PATHS.back.outline.length > 0);
  for (const key of ['chest', 'abs', 'quadriceps', 'deltoids', 'biceps']) {
    assert.ok(Array.isArray(BODY_PATHS.front.muscles[key]) && BODY_PATHS.front.muscles[key]!.length > 0, `front.${key}`);
  }
  for (const key of ['upper-back', 'lower-back', 'gluteal', 'hamstring', 'calves']) {
    assert.ok(Array.isArray(BODY_PATHS.back.muscles[key]) && BODY_PATHS.back.muscles[key]!.length > 0, `back.${key}`);
  }
});

test('gym.css uses logical properties only, reduced motion, and WCAG AA token contrast', () => {
  const css = readFileSync(new URL('../src/styles/gym.css', import.meta.url), 'utf8');

  // Strip comments before checking for physical directional properties
  const code = css.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(
    code,
    /(^|[\s;{])(left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:/m,
    'gym.css must use logical properties instead of physical left/right',
  );
  assert.doesNotMatch(
    code,
    /text-align\s*:\s*(left|right)\b/,
    'gym.css must use logical text-align: start/end',
  );
  assert.match(code, /prefers-reduced-motion:\s*reduce/);
  assert.match(code, /html\[data-motion="reduce"\]/);

  const splitIdx = css.indexOf(':root[data-theme="dark"]');
  assert.ok(splitIdx > 0);
  const lightBlock = css.slice(0, splitIdx);
  const darkBlock = css.slice(splitIdx);

  for (const [label, block] of [['light', lightBlock], ['dark', darkBlock]] as const) {
    const surface = extractVar(block, '--gym-surface');
    const ink = extractVar(block, '--gym-ink');
    const muted = extractVar(block, '--gym-muted');
    const accent = extractVar(block, '--gym-accent');
    const accentInk = extractVar(block, '--gym-accent-ink');
    const highlight = extractVar(block, '--gym-highlight');
    const highlightSoft = extractVar(block, '--gym-highlight-soft');
    const positive = extractVar(block, '--gym-positive');
    const positiveSoft = extractVar(block, '--gym-positive-soft');
    const danger = extractVar(block, '--gym-danger');
    const dangerSoft = extractVar(block, '--gym-danger-soft');

    assert.ok(contrastRatio(ink, surface) >= 4.5, `${label} ink on surface`);
    assert.ok(contrastRatio(muted, surface) >= 4.5, `${label} muted on surface`);
    assert.ok(contrastRatio(accentInk, accent) >= 4.5, `${label} accentInk on accent`);
    assert.ok(contrastRatio(highlight, surface) >= 4.5, `${label} highlight on surface`);
    assert.ok(contrastRatio(highlight, highlightSoft) >= 4.5, `${label} highlight on highlightSoft`);
    assert.ok(contrastRatio(positive, positiveSoft) >= 4.5, `${label} positive on positiveSoft`);
    assert.ok(contrastRatio(danger, dangerSoft) >= 4.5, `${label} danger on dangerSoft`);
  }
});
