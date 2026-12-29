import test from 'node:test';
import assert from 'node:assert/strict';
import { Hono } from 'hono';
import { setSignedCookie } from 'hono/cookie';
import { hasModulePermission } from '@chth/module-sdk';
import { cookieDomainFor } from '../src/worker/core/auth.ts';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/tenant-schema.sql', import.meta.url).pathname;

test('the unified session cookie is shared on a custom domain and host-only on chth.app', () => {
  assert.equal(cookieDomainFor('https://cafe.example/'), '.cafe.example');
  assert.equal(cookieDomainFor('https://daily.cafe.example/daily'), '.cafe.example');
  assert.equal(cookieDomainFor('https://admin.cafe.example/admin'), '.cafe.example');
  assert.equal(cookieDomainFor('https://desk.cafe.example/desk'), '.cafe.example');
  assert.equal(cookieDomainFor('https://www.cafe.example/'), '.cafe.example');
  assert.equal(cookieDomainFor('https://beans.chth.app/'), undefined);
  assert.equal(cookieDomainFor('https://chth.app/id'), undefined);
  assert.equal(cookieDomainFor('https://shop.workers.dev/'), undefined);
  assert.equal(cookieDomainFor('http://localhost:8787/'), undefined);
});

test('RBAC roles gate admin, daily and public surfaces', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const secret = 'super-secret-session-key-123456';
  const env = {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_test',
    TENANT_OWNER_ID: 'usr_owner',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: secret,
    CHTH_ID_ORIGIN: 'https://chth.app/id',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) },
  };
  const now = new Date().toISOString();
  for (const row of [
    ['usr_admin', 'admin', '["public","daily","admin"]', '["*"]'],
    ['usr_manager', 'manager', '["daily"]', '["service"]'],
    ['usr_staff', 'staff', '["daily"]', '["orders"]'],
    ['usr_guest', 'customer', '["public"]', '[]'],
  ]) {
    db.prepare(
      `INSERT INTO tenant_users (chth_user_id, name, email, avatar_url, role, surfaces_json, permissions_json, created_at, last_seen_at)
       VALUES (?, ?, '', '', ?, ?, ?, ?, ?)`,
    ).bind(row[0], row[0], row[1], row[2], row[3], now, now).run();
  }

  const signer = new Hono();
  signer.get('/:id', async (c) => {
    const exp = Date.now() + 3_600_000;
    await setSignedCookie(c, 'chth_unified_session', `${c.req.param('id')}:${exp}`, secret, { path: '/' });
    return c.text('ok');
  });
  async function cookieFor(id: string) {
    const res = await signer.request(`https://sign.test/${id}`);
    return (res.headers.get('set-cookie') ?? '').split(';')[0];
  }

  const app = createTenantApp();
  async function session(host: string, id?: string) {
    const headers: Record<string, string> = {};
    if (id) headers.Cookie = await cookieFor(id);
    const res = await app.fetch(new Request(`https://${host}/api/auth/session`, { headers }), env);
    assert.equal(res.status, 200, host);
    return res.json() as Promise<{
      authenticated: boolean;
      role: string | null;
      permissions: string[];
      surfaces: string[];
      access: { daily: boolean; admin: boolean };
    }>;
  }

  const loggedOut = await session('cafe.example');
  assert.equal(loggedOut.authenticated, false);
  assert.deepEqual(loggedOut.access, { daily: false, admin: false });

  const owner = await session('admin.cafe.example', 'usr_owner');
  assert.equal(owner.authenticated, true);
  assert.equal(owner.role, 'owner');
  assert.deepEqual(owner.permissions, ['*']);
  assert.deepEqual(owner.access, { daily: true, admin: true });

  const ownerPublic = await session('cafe.example', 'usr_owner');
  assert.equal(ownerPublic.authenticated, true);
  assert.deepEqual(ownerPublic.access, { daily: true, admin: true });

  const admin = await session('admin.cafe.example', 'usr_admin');
  assert.equal(admin.authenticated, true);
  assert.equal(admin.role, 'admin');
  const adminPublic = await session('cafe.example', 'usr_admin');
  assert.deepEqual(adminPublic.access, { daily: true, admin: true });

  const managerOnDaily = await session('daily.cafe.example', 'usr_manager');
  assert.equal(managerOnDaily.authenticated, true);
  assert.equal(managerOnDaily.role, 'manager');
  const managerOnAdmin = await session('admin.cafe.example', 'usr_manager');
  assert.equal(managerOnAdmin.authenticated, false);
  const managerPublic = await session('cafe.example', 'usr_manager');
  assert.deepEqual(managerPublic.access, { daily: true, admin: false });

  const staffOnDesk = await session('desk.cafe.example', 'usr_staff');
  assert.equal(staffOnDesk.authenticated, true);
  assert.equal(staffOnDesk.role, 'staff');
  const staffOnAdmin = await session('admin.cafe.example', 'usr_staff');
  assert.equal(staffOnAdmin.authenticated, false);
  const staffPublic = await session('cafe.example', 'usr_staff');
  assert.deepEqual(staffPublic.access, { daily: true, admin: false });

  const guestPublic = await session('cafe.example', 'usr_guest');
  assert.equal(guestPublic.authenticated, true);
  assert.equal(guestPublic.role, 'customer');
  assert.deepEqual(guestPublic.access, { daily: false, admin: false });
  const guestAdmin = await session('admin.cafe.example', 'usr_guest');
  assert.equal(guestAdmin.authenticated, false);

  assert.equal(hasModulePermission(owner.permissions, 'cafe.tables'), true);
  assert.equal(hasModulePermission(managerOnDaily.permissions, 'service.calendar'), true);
  assert.equal(hasModulePermission(managerOnDaily.permissions, 'book.calendar'), true);
  assert.equal(hasModulePermission(staffOnDesk.permissions, 'orders'), true);
  assert.equal(hasModulePermission(staffOnDesk.permissions, 'cafe.tables'), false);
  assert.equal(hasModulePermission(guestPublic.permissions, 'cafe.tables'), false);

  // Logout from public surface clears unified and workspace session cookies.
  const logoutRes = await app.fetch(
    new Request('https://cafe.example/api/auth/logout', {
      method: 'POST',
      headers: { Cookie: await cookieFor('usr_owner') },
    }),
    env,
  );
  assert.equal(logoutRes.status, 200);
  const setCookies = logoutRes.headers.getSetCookie();
  assert.ok(setCookies.some((c) => c.startsWith('chth_unified_session=;')));
  assert.ok(setCookies.some((c) => c.startsWith('chth_admin_session=;')));
  assert.ok(setCookies.some((c) => c.startsWith('chth_desk_session=;')));
});
