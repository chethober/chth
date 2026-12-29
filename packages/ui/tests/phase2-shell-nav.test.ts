import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const UI_ROOT = new URL('..', import.meta.url).pathname;
const REPO_ROOT = new URL('../../..', import.meta.url).pathname;

test('WorkspaceShell replaces sidebar and mobile drawer with ChthNavbar, tab-bar/rail dock, and More drawer', () => {
  const src = readFileSync(join(UI_ROOT, 'src/react/WorkspaceShell.tsx'), 'utf8');
  assert.doesNotMatch(src, /\bws-sidebar\b/);
  assert.doesNotMatch(src, /data-drawer/);
  assert.doesNotMatch(src, /\bPanelLeftClose\b|\bPanelLeftOpen\b|\bws-topbar\b/);
  assert.match(src, /<ChthNavbar\b/);
  assert.match(src, /<ChthTabs\b/);
  assert.match(src, /className="ws-dock"/);
  assert.match(src, /<HeroDrawer\b/);
  assert.match(src, /tr\('More'\)/);
  assert.match(src, /<Globe\b/);
});

test('public.css animates .sf-tabs, .ws-tabs, and .sf-cart-fab smoothly between 3.75rem and 3rem', () => {
  const css = readFileSync(join(UI_ROOT, 'src/styles/public.css'), 'utf8');
  assert.match(css, /\.sf-dock,\s*\.ws-dock\s*\{[^}]*--tabbar-h:\s*3\.75rem;/);
  assert.match(css, /\.sf-dock,\s*\.ws-dock\s*\{[^}]*contain:\s*layout style;/);
  assert.match(css, /\.sf-dock:has\(\.chth-tabs--min\),\s*\.ws-dock:has\(\.chth-tabs--min\)\s*\{\s*--tabbar-h:\s*3rem;\s*\}/);
  assert.match(css, /\.sf-tabs,\s*\.ws-tabs\s*\{[^}]*transition:\s*block-size var\(--tabbar-dur\)/);
  assert.match(css, /\.sf-cart-fab\s*\{[^}]*transition:\s*inline-size var\(--tabbar-dur\)[^;]*block-size var\(--tabbar-dur\)/);
  assert.match(css, /@media \(min-width:\s*1024px\)\s*\{[\s\S]*?\.sf-dock,\s*\.ws-dock\s*\{/);
  assert.match(css, /@media \(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.sf-tabs,[\s\S]*?\.ws-tabs,[\s\S]*?\.sf-cart-fab/);
});

test('workspace.css gives .ws-card visible fallbacks outside .ws and removes obsolete sidebar rules', () => {
  const css = readFileSync(join(UI_ROOT, 'src/styles/workspace.css'), 'utf8');
  assert.match(css, /\.ws-card\s*\{[^}]*var\(--ws-surface,\s*var\(--chth-surface-card\)\)/);
  assert.match(css, /\.ws-card\s*\{[^}]*var\(--chth-ink-border-strong/);
  assert.doesNotMatch(css, /\.ws-sidebar\b/);
  assert.doesNotMatch(css, /\.ws-topbar\b/);
  assert.match(css, /var\(--tabbar-h,\s*3\.75rem\)/);
});

test('Segmented, Chips, and WorkspaceTabs use HeroUI Tabs with localized counts', () => {
  const src = readFileSync(join(UI_ROOT, 'src/react/hero-workspace.tsx'), 'utf8');
  assert.doesNotMatch(src, /ToggleButton/);
  assert.equal((src.match(/<Tabs(?![.\w])/g) ?? []).length, 3, 'Expected Segmented, Chips, and WorkspaceTabs on HeroUI Tabs');
  assert.match(src, /formatNumber\(tab\.count,\s*locale\)/);
  assert.match(src, /formatNumber\(option\.count,\s*locale\)/);

  const herouiCss = readFileSync(join(UI_ROOT, 'src/styles/heroui.css'), 'utf8');
  assert.match(herouiCss, /body:has\([^)]*\)\s*\.ws-dock/);
  assert.match(herouiCss, /\.chth-id-gate\s+\.chth-id-gate__card\s*\{/);
});

test('DeskSurface and DeskChecklistSection replace inline filter bars with Segmented Tabs', () => {
  const desk = readFileSync(join(REPO_ROOT, 'apps/tenant-node/src/web/surfaces/desk/DeskSurface.tsx'), 'utf8');
  assert.match(desk, /<Segmented[\s\S]*?label=\{tr\('Recent Orders'\)\}/);
  assert.match(desk, /<Segmented[\s\S]*?label=\{bt\.deskInboxTab\}/);
  assert.doesNotMatch(desk, /className="ws-filter-bar"/);

  const checklist = readFileSync(
    join(REPO_ROOT, 'apps/tenant-node/src/web/surfaces/desk/sections/DeskChecklistSection.tsx'),
    'utf8',
  );
  assert.match(checklist, /<Segmented[\s\S]*?label=\{tr\('Daily Checklist'\)\}/);
  assert.doesNotMatch(checklist, /filterStatus === st/);
});

test('Landing hero domain placeholder follows document direction and keeps typed domains LTR', () => {
  const landing = readFileSync(join(REPO_ROOT, 'apps/chth-app/src/web/Landing.tsx'), 'utf8');
  const inputMatch = landing.match(/<input[\s\S]*?placeholder=\{t\('Your domain[\s\S]*?\/>/);
  assert.ok(inputMatch, 'Expected hero domain input in Landing.tsx');
  assert.match(inputMatch[0], /dir=\{domainInput\.length > 0 \? 'ltr' : undefined\}/);
  assert.doesNotMatch(inputMatch[0], /dir="ltr"/);

  const css = readFileSync(join(REPO_ROOT, 'packages/ui/src/styles/marketing.css'), 'utf8');
  assert.match(css, /\.ld-console-form input\[data-has-value='true'\][\s\S]*?direction:\s*ltr;/);
  assert.match(css, /\.ld-console-form input::placeholder\s*\{[^}]*font-family:\s*var\(--chth-font-sans\);/);
});
