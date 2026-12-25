import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppControlPlane } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from '../../tenant-node/tests/d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/schema.sql', import.meta.url).pathname;

test('chth.app health and vertical presets (Cafe & Gym) with no paid plan', async () => {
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
  assert.ok(verts.verticals.some((v) => v.id === 'cafe' && v.defaultModules.includes('cafe')));
  assert.ok(verts.verticals.some((v) => v.id === 'gym' && v.defaultModules.includes('gym')));
  assert.equal(verts.modules.length, 4);
  assert.equal('monthlyPriceCents' in verts.modules[0], false);
  assert.equal('recommendedTier' in verts.verticals[0], false);

  const billing = await app.fetch(new Request('https://chth.app/api/billing/checkout', { method: 'POST' }), env);
  assert.equal(billing.status, 404);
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

test('chth.app defaults identity to the app host /id path', async () => {
  const kv = createMemoryKv();
  const app = createAppControlPlane();
  const env = {
    KV: kv,
    APP_ORIGIN: 'https://chth.xyz',
    AUTH_MODE: 'public_pkce' as const,
    SESSION_SECRET: 'app-session-secret-123456',
  };
  const startRes = await app.fetch(new Request('https://chth.xyz/api/auth/chth/start'), env);
  assert.equal(startRes.status, 302);
  const location = startRes.headers.get('location') || '';
  assert.ok(location.startsWith('https://chth.xyz/id/authorize?'), `Unexpected Location: ${location}`);
});

test('chth.app mounts identity under /id and sends new clients there', async () => {
  const kv = createMemoryKv();
  const seen: string[] = [];
  const app = createAppControlPlane();
  const env = {
    KV: kv,
    APP_ORIGIN: 'https://chth.app',
    CHTH_ID_ORIGIN: 'https://chth.app/id',
    AUTH_MODE: 'public_pkce' as const,
    SESSION_SECRET: 'app-session-secret-123456',
    ID: {
      fetch: async (input: RequestInfo | URL) => {
        seen.push(String(input instanceof Request ? input.url : input));
        return new Response('identity', { status: 200, headers: { 'Content-Type': 'text/plain' } });
      },
    },
  };

  const health = await app.fetch(new Request('https://chth.app/id/health'), env);
  assert.equal(health.status, 200);
  assert.equal(await health.text(), 'identity');
  assert.equal(seen[0], 'https://chth.app/id/health');

  const root = await app.fetch(new Request('https://chth.app/id'), env);
  assert.equal(root.status, 200);
  assert.equal(seen[1], 'https://chth.app/id');

  const start = await app.fetch(new Request('https://chth.app/api/auth/chth/start'), env);
  assert.equal(start.status, 302);
  const location = start.headers.get('location') || '';
  assert.ok(location.startsWith('https://chth.app/id/authorize?'), location);
  assert.ok(location.includes('redirect_uri=https%3A%2F%2Fchth.app%2Fapi%2Fauth%2Fchth%2Fcallback'));

  const dashboard = await app.fetch(new Request('https://chth.app/api/health'), env);
  assert.equal(dashboard.status, 200);
  assert.deepEqual(await dashboard.json(), { ok: true, service: 'chth-app' });
});
