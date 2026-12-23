import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const asJson = (res: Response): Promise<any> => res.json();

function makeEnv(db: D1Database, kv: KVNamespace) {
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_daily_ops',
    TENANT_OWNER_ID: 'usr_owner',
    TENANT_VERTICAL: 'cafe',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_ID_ORIGIN: 'https://id.example',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) } as any,
  };
}

async function login(app: ReturnType<typeof createTenantApp>, env: any, workspace: 'admin' | 'desk') {
  const res = await app.fetch(
    new Request('https://tenant.test/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': workspace },
      body: JSON.stringify({
        workspace,
        password: workspace === 'admin' ? env.ADMIN_PASSWORD : env.DESK_PASSWORD,
      }),
    }),
    env,
  );
  assert.equal(res.status, 200);
  return res.headers.get('Set-Cookie')!.split(';')[0];
}

function req(path: string, cookie: string, init: RequestInit = {}, surface: 'admin' | 'desk' | 'public' = 'desk') {
  const host = surface === 'admin' ? 'admin.tenant.test' : surface === 'desk' ? 'daily.tenant.test' : 'tenant.test';
  return new Request(`https://${host}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CHTH-Surface': surface,
      ...(init.headers || {}),
    },
  });
}

test('Daily ops: tasks CRUD/toggle, shift clock-in/duplicate-409/clock-out, and branding inbox workflow', async () => {
  const db = createMemoryD1();
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
  const app = createTenantApp();

  assert.equal((await app.fetch(new Request('https://tenant.test/api/health'), env)).status, 200);
  const adminCookie = await login(app, env, 'admin');
  const deskCookie = await login(app, env, 'desk');

  // 1. Staff created by admin, then clocked in/out from Daily
  const stf = await asJson(
    await app.fetch(
      req('/api/staff', adminCookie, {
        method: 'POST',
        body: JSON.stringify({ name: 'Mina', role: 'Barista', hourly_rate: 100000 }),
      }, 'admin'),
      env,
    ),
  );
  assert.ok(stf.id);

  const in1 = await app.fetch(
    req('/api/staff/clock-in', deskCookie, {
      method: 'POST',
      body: JSON.stringify({ staff_id: stf.id, notes: 'Morning shift' }),
    }),
    env,
  );
  assert.equal(in1.status, 201);
  const shiftData = await asJson(in1);

  // Duplicate clock-in must return 409
  const inDup = await app.fetch(
    req('/api/staff/clock-in', deskCookie, {
      method: 'POST',
      body: JSON.stringify({ staff_id: stf.id }),
    }),
    env,
  );
  assert.equal(inDup.status, 409);

  // Clock out succeeds
  const out = await app.fetch(
    req('/api/staff/clock-out', deskCookie, {
      method: 'POST',
      body: JSON.stringify({ shift_id: shiftData.id }),
    }),
    env,
  );
  assert.equal(out.status, 200);

  // After clock-out, clocking in again succeeds
  const in2 = await app.fetch(
    req('/api/staff/clock-in', deskCookie, {
      method: 'POST',
      body: JSON.stringify({ staff_id: stf.id }),
    }),
    env,
  );
  assert.equal(in2.status, 201);

  // 2. Tasks checklist CRUD & status toggle
  const tCreate = await asJson(
    await app.fetch(
      req('/api/tasks', deskCookie, {
        method: 'POST',
        body: JSON.stringify({
          title: 'Calibrate espresso grinder',
          category: 'Opening',
          priority: 'high',
          assigned_staff_id: stf.id,
        }),
      }),
      env,
    ),
  );
  assert.ok(tCreate.id);

  assert.equal(
    (await app.fetch(
      req(`/api/tasks/${tCreate.id}`, deskCookie, {
        method: 'PUT',
        body: JSON.stringify({ title: 'Calibrate both grinders', priority: 'medium' }),
      }),
      env,
    )).status,
    200,
  );

  assert.equal(
    (await app.fetch(
      req(`/api/tasks/${tCreate.id}/status`, deskCookie, {
        method: 'PUT',
        body: JSON.stringify({ status: 'completed' }),
      }),
      env,
    )).status,
    200,
  );

  const taskList = await asJson(await app.fetch(req('/api/tasks', deskCookie), env));
  const updatedTask = taskList.data.find((t: any) => t.id === tCreate.id);
  assert.equal(updatedTask.title, 'Calibrate both grinders');
  assert.equal(updatedTask.status, 'completed');
  assert.ok(updatedTask.completed_at);

  assert.equal(
    (await app.fetch(req(`/api/tasks/${tCreate.id}`, deskCookie, { method: 'DELETE' }), env)).status,
    200,
  );

  // 3. Branding inbox filter & status transition from Daily
  const fb = await app.fetch(
    req('/api/branding/feedback', '', {
      method: 'POST',
      body: JSON.stringify({
        subtype: 'complaint',
        sender_name: 'Guest',
        contact: 'guest@example.com',
        message: 'Latte was lukewarm',
        consent_accepted: true,
      }),
    }, 'public'),
    env,
  );
  assert.equal(fb.status, 201);
  const fbData = await asJson(fb);

  const inboxNew = await asJson(await app.fetch(req('/api/branding/inbox?status=new', deskCookie), env));
  assert.ok(inboxNew.data.some((i: any) => i.id === fbData.id));

  assert.equal(
    (await app.fetch(
      req(`/api/branding/inbox/${fbData.id}`, deskCookie, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'resolved' }),
      }),
      env,
    )).status,
    200,
  );

  const unreadAfter = await asJson(await app.fetch(req('/api/branding/inbox/unread', deskCookie), env));
  assert.equal(Number(unreadAfter.unread), 0);
});
