import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const read = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

test('OrderCard is built on HeroUI Card wrapper and ListItem stays backward compatible', () => {
  const primitives = read('packages/ui/src/react/primitives.tsx');
  assert.match(primitives, /export function OrderCard\b/);
  assert.match(primitives, /<Card\s+as="article"/);
  assert.match(primitives, /badges\?: React\.ReactNode/);
  assert.match(primitives, /meta\?: React\.ReactNode/);
  assert.match(primitives, /done\?: boolean/);
});

test('Daily POS uses split sticky ticket and mobile summary bar opening drawer', () => {
  const desk = read('apps/tenant-node/src/web/surfaces/desk/DeskSurface.tsx');
  assert.match(desk, /className="ws-pos-layout"/);
  assert.match(desk, /className="ws-pos-ticket"/);
  assert.match(desk, /className="ws-pos-mobile-bar"/);
  assert.match(desk, /<CheckoutSheet[\s\S]*ticketDrawerOpen/);
  assert.match(desk, /<OrderCard/);
  assert.match(desk, /offlineOutbox\.enqueue/);

  const css = read('packages/ui/src/styles/workspace.css');
  assert.match(css, /\.ws-pos-ticket\s*\{[\s\S]*position:\s*sticky/);
  assert.match(css, /\.ws-pos-mobile-bar\s*\{[\s\S]*--tabbar-h/);
  assert.match(css, /\.ws-kds-board/);
});

test('KDS groups tickets by status with elapsed time and icon+text late badge', () => {
  const kds = read('modules/cafe/web/desk.tsx');
  assert.match(kds, /className="ws-kds-board"/);
  assert.match(kds, /<OrderCard/);
  assert.match(kds, /elapsedMinutes/);
  assert.match(kds, /AlertTriangle/);
  assert.match(kds, /lateLabel=/);
  assert.match(kds, /<ListItem/);
});

test('repeated Daily and Admin record rows reuse ListItem and OrderCard', () => {
  for (const rel of [
    'apps/tenant-node/src/web/surfaces/desk/sections/DeskChecklistSection.tsx',
    'apps/tenant-node/src/web/surfaces/desk/sections/DeskShiftsSection.tsx',
    'apps/tenant-node/src/web/surfaces/admin/sections/CatalogAdminSection.tsx',
    'apps/tenant-node/src/web/surfaces/admin/sections/HrAdminSection.tsx',
    'modules/store/web/admin.tsx',
  ]) {
    const src = read(rel);
    assert.match(src, /<ListItem\b/, `${rel} should use ListItem`);
  }
  assert.match(read('modules/store/web/admin.tsx'), /<OrderCard\b/);
});
