import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto as crypto } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalModuleId } from '@chth/module-sdk';
import { createTenantApp } from '../src/worker/index.ts';
import { verticalModules } from '../src/worker/modules/verticals.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const modulesRoot = fileURLToPath(new URL('../../../modules/', import.meta.url));

test('module migration files match the manifests', () => {
  for (const module of verticalModules) {
    const dir = join(modulesRoot, module.id, 'migrations');
    const files = readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();
    const ids = module.migrations.map((migration) => migration.id).sort();
    assert.deepEqual(files.map((name) => name.replace(/\.sql$/, '')), ids, module.id);
    for (const file of files) {
      const id = file.replace(/\.sql$/, '');
      const declared = module.migrations.find((migration) => migration.id === id);
      assert.equal(declared?.sql, readFileSync(join(dir, file), 'utf8'));
    }
  }
});

test('service is mounted on /api/modules/service and the book alias', async () => {
  assert.equal(canonicalModuleId('book'), 'service');
  const key = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const priv = (await crypto.subtle.exportKey('jwk', key.privateKey)) as { x: string };
  const db = createMemoryD1(new URL('../src/db/tenant-schema.sql', import.meta.url).pathname);
  const kv = createMemoryKv();
  await kv.put('chth:jwks', JSON.stringify([{ kty: 'OKP', crv: 'Ed25519', x: priv.x, kid: 'k' }]));
  const env = {
    DB: db,
    KV: kv,
    LICENSE_JWT: '',
    TENANT_ID: 'tnt_test',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_JWKS_URL: 'https://jwks.test/.well-known/jwks.json',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) },
  };
  const app = createTenantApp();
  const login = await app.fetch(
    new Request('https://tenant.test/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': 'admin' },
      body: JSON.stringify({ workspace: 'admin', password: env.ADMIN_PASSWORD }),
    }),
    env,
  );
  assert.equal(login.status, 200);
  const cookie = login.headers.get('Set-Cookie')!.split(';')[0];
  for (const path of ['/api/modules/service/availability?catalog_item_id=x', '/api/modules/book/availability?catalog_item_id=x', '/api/modules/booking/availability?catalog_item_id=x']) {
    const res = await app.fetch(new Request(`https://admin.tenant.test${path}`, { headers: { Cookie: cookie } }), env);
    assert.equal(res.status, 200, path);
  }
  const ledger = await db.prepare("SELECT name FROM sqlite_master WHERE name = 'chth_module_migrations'").first<{ name: string }>();
  assert.equal(ledger?.name, 'chth_module_migrations');
});
