import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const repoRoot = path.resolve(import.meta.dirname, '../../..');

function walkSourceFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git' || entry.name === 'tests') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkSourceFiles(full));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('replaced Phase 4 components have zero remaining references in source', () => {
  const replaced = ['StorefrontItemCard', 'ItemDetailSheet', 'StoreProductCard', 'StoreProductDetailSheet'];
  const dirs = ['apps/tenant-node/src', 'apps/chth-app/src', 'apps/chth-ad/src', 'modules', 'packages/ui/src'];
  const hits: string[] = [];
  for (const relDir of dirs) {
    for (const file of walkSourceFiles(path.join(repoRoot, relDir))) {
      const text = fs.readFileSync(file, 'utf8');
      for (const name of replaced) {
        if (new RegExp(`\\b${name}\\b`).test(text)) {
          hits.push(`${path.relative(repoRoot, file)} -> ${name}`);
        }
      }
    }
  }
  assert.deepEqual(hits, []);
});

test('all three public storefront surfaces use unified Phase 4 components', () => {
  const surfaces = [
    'apps/tenant-node/src/web/surfaces/public/PublicSurface.tsx',
    'modules/cafe/web/public.tsx',
    'modules/store/web/public.tsx',
  ];
  for (const rel of surfaces) {
    const src = fs.readFileSync(path.join(repoRoot, rel), 'utf8');
    assert.match(src, /\bCatalogItemCard\b/, `${rel} should use CatalogItemCard`);
    assert.match(src, /\bCatalogItemDrawer\b/, `${rel} should use CatalogItemDrawer`);
  }
  const storeComponents = fs.readFileSync(path.join(repoRoot, 'packages/ui/src/store/components.tsx'), 'utf8');
  assert.match(storeComponents, /\bCartLineItem\b/);
  assert.match(storeComponents, /\bCartSummary\b/);

  const pubCss = fs.readFileSync(path.join(repoRoot, 'packages/ui/src/styles/public.css'), 'utf8');
  assert.match(pubCss, /\.sf-cart-bar\s*\{[\s\S]*--tabbar-h/, 'StickyCartBar must track --tabbar-h');
  assert.match(pubCss, /\.chth-drawer-backdrop,\s*\.chth-drawer-content\s*\{[\s\S]*z-index:\s*100000/, 'Drawer must sit above tab-bar');
});
