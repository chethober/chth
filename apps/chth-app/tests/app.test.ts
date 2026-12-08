import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppControlPlane } from '../src/worker/index.ts';
import { calculateMonthlyTotalCents } from '../src/worker/verticals.ts';
import { createMemoryD1, createMemoryKv } from '../../tenant-node/tests/d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/schema.sql', import.meta.url).pathname;

test('chth.app health, vertical presets (Cafe & Gym), and pricing calculator', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const app = createAppControlPlane();
  const env = {
    DB: db,
    KV: kv,
    APP_ORIGIN: 'https://chth.app',
    SESSION_SECRET: 'app-session-secret-123456',
  };

  const health = await app.fetch(new Request('https://chth.app/api/health'), env);
  assert.equal(health.status, 200);

  const vertsRes = await app.fetch(new Request('https://chth.app/api/verticals'), env);
  assert.equal(vertsRes.status, 200);
  const verts = (await vertsRes.json()) as { verticals: { id: string; defaultModules: string[] }[]; modules: { id: string }[] };
  assert.ok(verts.verticals.some((v) => v.id === 'cafe' && v.defaultModules.includes('cafe-menu')));
  assert.ok(verts.verticals.some((v) => v.id === 'gym' && v.defaultModules.includes('gym')));
  assert.equal(verts.modules.length, 6);

  assert.equal(calculateMonthlyTotalCents([], 'free'), 0);
  assert.equal(calculateMonthlyTotalCents(['cafe-menu', 'inventory'], 'starter'), 1600);
  assert.equal(calculateMonthlyTotalCents(['gym', 'booking', 'loyalty'], 'pro'), 2520);
});

test('chth.app works in KV-only mode (without DB) and redirects public_pkce SSO to id.chth.wtf', async () => {
  const kv = createMemoryKv();
  const app = createAppControlPlane();
  const env = {
    KV: kv,
    APP_ORIGIN: 'https://chth.xyz',
    CHTH_ID_ORIGIN: 'https://id.chth.wtf',
    AUTH_MODE: 'public_pkce' as const,
    SESSION_SECRET: 'app-session-secret-123456',
  };

  const health = await app.fetch(new Request('https://chth.xyz/api/health'), env);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true, service: 'chth-app' });

  const vertsRes = await app.fetch(new Request('https://chth.xyz/api/verticals'), env);
  assert.equal(vertsRes.status, 200);

  const startRes = await app.fetch(new Request('https://chth.xyz/api/auth/chth/start'), env);
  assert.equal(startRes.status, 302);
  const location = startRes.headers.get('location') || '';
  assert.ok(location.startsWith('https://id.chth.wtf/authorize?'), `Unexpected Location: ${location}`);
  assert.ok(location.includes('client_id=cafe_origin%3Ahttps%3A%2F%2Fchth.xyz'));
});
