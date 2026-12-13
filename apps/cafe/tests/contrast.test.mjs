import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function colorMix(hex1, pct1, hex2) {
  const w = pct1 / 100;
  const parts = [1, 3, 5].map(i => Math.round(
    parseInt(hex1.slice(i, i + 2), 16) * w + parseInt(hex2.slice(i, i + 2), 16) * (1 - w)
  ));
  return `#${parts.map(n => n.toString(16).padStart(2, '0')).join('')}`;
}

const appearanceSrc = await readFile(new URL('../src/utils/appearance.ts', import.meta.url), 'utf8');
const designCss = await readFile(new URL('../src/styles/design-system.css', import.meta.url), 'utf8');
const datavizCss = await readFile(new URL('../src/styles/dataviz.css', import.meta.url), 'utf8');
const workspaceCss = await readFile(new URL('../src/styles/workspace.css', import.meta.url), 'utf8');
const publicMenuCss = await readFile(new URL('../src/styles/public-menu.css', import.meta.url), 'utf8');
const modalTsx = await readFile(new URL('../src/components/Modal.tsx', import.meta.url), 'utf8');
const chartKitTsx = await readFile(new URL('../src/components/charts/ChartKit.tsx', import.meta.url), 'utf8');

const toneBlock = appearanceSrc.slice(appearanceSrc.indexOf('const PAPER_TONES = {'));
const toneRegex = /(\w+):\s*\{\s*light:\s*'(#[0-9a-f]+)',\s*lightSheet:\s*'(#[0-9a-f]+)',\s*lightInk:\s*'(#[0-9a-f]+)',\s*lightMuted:\s*'(#[0-9a-f]+)',\s*lightRule:\s*'(#[0-9a-f]+)',\s*dark:\s*'(#[0-9a-f]+)',\s*darkSheet:\s*'(#[0-9a-f]+)',\s*darkInk:\s*'(#[0-9a-f]+)',\s*darkMuted:\s*'(#[0-9a-f]+)',/g;

let toneCount = 0;
for (const m of toneBlock.matchAll(toneRegex)) {
  toneCount++;
  const [, name, light, lightSheet, lightInk, lightMuted, , dark, darkSheet, darkInk, darkMuted] = m;
  for (const bg of [light, lightSheet]) {
    assert.ok(contrastRatio(lightInk, bg) >= 4.5, `${name} light ink fails AA on ${bg}`);
    assert.ok(contrastRatio(lightMuted, bg) >= 4.5, `${name} light muted fails AA on ${bg}`);
    assert.ok(contrastRatio('#7a4e00', bg) >= 4.5, `${name} kit --chth-accent-text fails AA on ${bg}`);
    const publicMixed = colorMix('#f5b83d', 30, lightInk);
    assert.ok(contrastRatio(publicMixed, bg) >= 4.5, `${name} public mixed accent fails AA on ${bg}`);
    for (const st of ['#356741', '#9d3937', '#355b73']) {
      assert.ok(contrastRatio(st, bg) >= 4.5, `${name} light status ${st} fails AA on ${bg}`);
    }
  }
  for (const bg of [dark, darkSheet]) {
    assert.ok(contrastRatio(darkInk, bg) >= 4.5, `${name} dark ink fails AA on ${bg}`);
    assert.ok(contrastRatio(darkMuted, bg) >= 4.5, `${name} dark muted fails AA on ${bg}`);
    assert.ok(contrastRatio('#f5b83d', bg) >= 4.5, `${name} kit dark --chth-accent-text fails AA on ${bg}`);
    for (const st of ['#9ac89e', '#edaaa0', '#a7c6db']) {
      assert.ok(contrastRatio(st, bg) >= 4.5, `${name} dark status ${st} fails AA on ${bg}`);
    }
  }
}
assert.equal(toneCount, 10);

// Validate chart series colors against oat light & dark surfaces (>= 3.0 WCAG 1.4.11 non-text contrast)
for (const [varName, fallback] of [
  ['--chth-viz-s1-light', '#2a78d6'],
  ['--chth-viz-s2-light', '#c84d1e'],
  ['--chth-viz-s3-light', '#15845c'],
  ['--chth-viz-s4-light', '#a16a00'],
  ['--chth-viz-neg-light', '#c63636'],
]) {
  assert.ok(designCss.includes(`${varName}: ${fallback}`), `design-system.css missing ${varName}`);
  assert.ok(datavizCss.includes(`var(${varName}`), `dataviz.css must consume ${varName}`);
  assert.ok(contrastRatio(fallback, '#faf6eb') >= 3.0, `${varName} under 3:1 on light sheet`);
  assert.ok(contrastRatio(fallback, '#f3eddf') >= 3.0, `${varName} under 3:1 on light paper`);
}
for (const [varName, fallback] of [
  ['--chth-viz-s1', '#3987e5'],
  ['--chth-viz-s2', '#eb6d3a'],
  ['--chth-viz-s3', '#1fb582'],
  ['--chth-viz-s4', '#d99814'],
  ['--chth-viz-neg', '#eb6e6e'],
]) {
  assert.ok(designCss.includes(`${varName}: ${fallback}`), `design-system.css missing ${varName}`);
  assert.ok(datavizCss.includes(`var(${varName}`), `dataviz.css must consume ${varName}`);
  assert.ok(contrastRatio(fallback, '#2b251e') >= 3.0, `${varName} under 3:1 on dark sheet`);
  assert.ok(contrastRatio(fallback, '#241f19') >= 3.0, `${varName} under 3:1 on dark paper`);
}

// Verify kit surface token mapping and logical CSS compliance
assert.ok(designCss.includes('--chth-accent-text'), 'design-system.css must reference --chth-accent-text');
assert.ok(designCss.includes('--chth-surface: var(--menu-paper)'), 'design-system.css must map --chth-surface');
assert.ok(!/text-align:\s*(left|right)/.test(workspaceCss), 'workspace.css must not use physical text-align');
assert.ok(!/text-align:\s*(left|right)|\bbleft:|\bright:/.test(publicMenuCss), 'public-menu.css must not use physical positioning or text-align');
assert.ok(!/\bleft:|\bright:/.test(modalTsx), 'Modal.tsx must use logical inset positioning');
assert.ok(!/\{\s*(left|right):/.test(chartKitTsx), 'ChartKit.tsx must use logical insetInlineStart/insetInlineEnd');

console.log('contrast.test.mjs: all 10 themes, chart tokens, and logical CSS checks passed');
