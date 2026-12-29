import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const read = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), 'utf8');

test('DataTable uses @tanstack/react-table without HeroUI PRO imports', () => {
  const hw = read('packages/ui/src/react/hero-workspace.tsx');
  assert.match(hw, /@tanstack\/react-table/);
  assert.match(hw, /useReactTable/);
  assert.doesNotMatch(hw, /heroui-pro|@heroui\/pro/i);

  const pkg = JSON.parse(read('packages/ui/package.json')) as { dependencies?: Record<string, string> };
  assert.ok(pkg.dependencies?.['@tanstack/react-table']);
  assert.ok(pkg.dependencies?.['qrcode-generator']);
  assert.equal(pkg.dependencies?.['qrcode'], undefined);
  assert.equal(pkg.dependencies?.['recharts'], undefined);
});

test('SortableList uses React Aria useDragAndDrop and keeps up/down buttons', () => {
  const manage = read('packages/ui/src/react/manage.tsx');
  assert.match(manage, /useDragAndDrop/);
  assert.match(manage, /DropIndicator/);
  assert.match(manage, /ArrowUp/);
  assert.match(manage, /ArrowDown/);
  assert.doesNotMatch(manage, /onDragStart=/);
});

test('Phase 6 admin views use DataTable, StatGrid, BarList, SortableList, and QrCodeSvg', () => {
  assert.match(read('apps/tenant-node/src/web/surfaces/admin/sections/CrmAdminSection.tsx'), /<DataTable/);
  const storeAdmin = read('modules/store/web/admin.tsx');
  assert.match(storeAdmin, /<DataTable/);
  assert.match(storeAdmin, /<StatGrid/);
  assert.match(storeAdmin, /<BarList/);

  const serviceAdmin = read('modules/service/web/admin.tsx');
  assert.match(serviceAdmin, /<StatGrid/);
  assert.match(serviceAdmin, /<BarList/);

  const cafeAdmin = read('modules/cafe/web/admin.tsx');
  assert.match(cafeAdmin, /<SortableList/);
  assert.match(cafeAdmin, /<QrCodeSvg/);

  const adApp = read('apps/chth-ad/src/web/App.tsx');
  assert.match(adApp, /<DataTable/);
  assert.match(adApp, /<StatGrid/);
});

test('QrCodeSvg renders inline SVG on high-contrast white quiet zone', () => {
  const qr = read('packages/ui/src/react/QrCodeSvg.tsx');
  assert.match(qr, /qrcode-generator/);
  assert.match(qr, /fill="#ffffff"/);
  assert.match(qr, /fill="#000000"/);
  assert.match(qr, /dir="ltr"/);
});
