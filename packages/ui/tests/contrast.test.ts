import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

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

const tokensCss = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const workspaceCss = readFileSync(new URL('../src/styles/workspace.css', import.meta.url), 'utf8');
const herouiCss = readFileSync(new URL('../src/styles/heroui.css', import.meta.url), 'utf8');

function extractVar(block: string, name: string): string {
  const re = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`);
  const m = block.match(re);
  assert.ok(m, `Expected ${name} hex value`);
  return m[1]!;
}

test('workspace.css uses dark-safe --chth-surface and AA --chth-accent-text fallbacks', () => {
  assert.match(workspaceCss, /--ws-bg:\s*var\(--menu-paper,\s*var\(--chth-surface\)\);/);
  assert.match(workspaceCss, /--ws-surface:\s*var\(--menu-sheet,\s*var\(--chth-surface-raised\)\);/);
  assert.match(workspaceCss, /--ws-accent:\s*var\(--menu-accent,\s*var\(--chth-accent-text\)\);/);
  assert.match(workspaceCss, /--ws-accent-fill:\s*var\(--menu-accent,\s*var\(--chth-accent\)\);/);
  assert.doesNotMatch(workspaceCss, /--ws-bg:\s*var\(--menu-paper,\s*var\(--chth-paper\)\);/);
});

test('dark and light workspace token pairs meet WCAG AA contrast (>= 4.5:1)', () => {
  const darkBlock = tokensCss.slice(0, tokensCss.indexOf(':root[data-theme="light"]'));
  const lightStart = tokensCss.indexOf(':root[data-theme="light"]');
  const lightBlock = tokensCss.slice(lightStart, tokensCss.indexOf('@media (prefers-color-scheme: light)'));

  const dark = {
    bg: extractVar(darkBlock, '--chth-surface'),
    surface: extractVar(darkBlock, '--chth-surface-raised'),
    fg: extractVar(darkBlock, '--chth-fg'),
    muted: extractVar(darkBlock, '--chth-muted'),
    accentText: extractVar(darkBlock, '--chth-accent-text'),
    accentFill: extractVar(darkBlock, '--chth-amber'),
    onAccent: extractVar(darkBlock, '--chth-on-accent'),
  };

  for (const bg of [dark.bg, dark.surface]) {
    assert.ok(contrastRatio(dark.fg, bg) >= 4.5, `dark fg on ${bg}`);
    assert.ok(contrastRatio(dark.muted, bg) >= 4.5, `dark muted on ${bg}`);
    assert.ok(contrastRatio(dark.accentText, bg) >= 4.5, `dark accentText on ${bg}`);
  }
  assert.ok(contrastRatio(dark.onAccent, dark.accentFill) >= 4.5, 'dark onAccent on accentFill');
  assert.ok(contrastRatio(dark.bg, dark.fg) >= 4.5, 'dark active nav & primary button');

  const light = {
    bg: extractVar(lightBlock, '--chth-surface-raised'),
    surface: '#ffffff',
    fg: extractVar(lightBlock, '--chth-fg'),
    muted: extractVar(lightBlock, '--chth-muted'),
    accentText: '#7a4e00',
    accentFill: extractVar(lightBlock, '--chth-accent'),
    onAccent: extractVar(lightBlock, '--chth-on-accent'),
  };

  for (const bg of [light.bg, light.surface]) {
    assert.ok(contrastRatio(light.fg, bg) >= 4.5, `light fg on ${bg}`);
    assert.ok(contrastRatio(light.muted, bg) >= 4.5, `light muted on ${bg}`);
    assert.ok(contrastRatio(light.accentText, bg) >= 4.5, `light accentText on ${bg}`);
  }
  assert.ok(contrastRatio(light.onAccent, light.accentFill) >= 4.5, 'light onAccent on accentFill');
  assert.ok(contrastRatio(light.bg, light.fg) >= 4.5, 'light active nav & primary button');
});

test('HeroUI accent pills keep espresso ink on amber in both themes', () => {
  assert.match(herouiCss, /--accent-foreground:\s*#1c1208;/);
  assert.match(herouiCss, /\.sf-rail \.toggle-button\[data-selected="true"\]/);
  assert.match(herouiCss, /color:\s*#1c1208;/);
  assert.ok(contrastRatio('#1c1208', '#f5b83d') >= 4.5, 'espresso ink on amber');
});

test('dark HeroUI soft buttons and badges use cream ink', () => {
  const darkBlock = herouiCss.slice(0, herouiCss.indexOf('[data-theme="light"]'));
  assert.match(darkBlock, /--accent-soft-foreground:\s*#f8f2e7;/);
  assert.match(herouiCss, /\[data-theme="dark"\] \.button--secondary/);
  assert.ok(contrastRatio('#f8f2e7', '#221b16') >= 4.5, 'cream on dark raised surface');
});

test('HeroUI overlays stack above the public dock', () => {
  assert.match(herouiCss, /\.modal__backdrop[\s\S]*z-index:\s*100000;/);
  assert.match(herouiCss, /body:has\(\.modal__backdrop/);
});
