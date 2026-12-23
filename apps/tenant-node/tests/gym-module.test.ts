import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

function setupEnv() {
  const db = createMemoryD1(new URL('../src/db/tenant-schema.sql', import.meta.url).pathname);
  const kv = createMemoryKv();
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_gym_test',
    TENANT_VERTICAL: 'gym',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_JWKS_URL: 'https://jwks.test/.well-known/jwks.json',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) },
  };
}

async function loginAs(app: ReturnType<typeof createTenantApp>, env: ReturnType<typeof setupEnv>, surface: 'admin' | 'desk') {
  const password = surface === 'admin' ? env.ADMIN_PASSWORD : env.DESK_PASSWORD;
  const res = await app.fetch(
    new Request(`https://${surface}.tenant.test/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': surface },
      body: JSON.stringify({ workspace: surface, password }),
    }),
    env,
  );
  assert.equal(res.status, 200);
  return res.headers.get('Set-Cookie')!.split(';')[0]!;
}

test('modules/gym end-to-end B1-B7 on D1 shim', async () => {
  const env = setupEnv();
  const app = createTenantApp();
  const adminCookie = await loginAs(app, env, 'admin');
  const deskCookie = await loginAs(app, env, 'desk');

  // Seed a customer (member) via core CRM
  const custRes = await app.fetch(
    new Request('https://admin.tenant.test/api/customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ id: 'cust_sara', name: 'سارا نمونه', phone: '09121112233' }),
    }),
    env,
  );
  assert.equal(custRes.status, 201);
  const { id: customerId } = (await custRes.json()) as { id: string };

  // B1: Membership plan & membership lifecycle (freeze/unfreeze/extend/remind)
  const planRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/plans', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ name: 'ماهانه ۱۲ جلسه', price_toman: 1800000, duration_days: 30, session_limit: 12 }),
    }),
    env,
  );
  assert.equal(planRes.status, 201);
  const { id: planId } = (await planRes.json()) as { id: string };

  const memRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/memberships', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ customer_id: customerId, plan_id: planId, external_payment_ref: 'POS-991' }),
    }),
    env,
  );
  assert.equal(memRes.status, 201);
  const mem = (await memRes.json()) as { id: string; checkin_code: string };
  assert.ok(mem.checkin_code.startsWith('GYM-'));

  // Freeze blocks check-in
  await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/gym/memberships/${mem.id}/freeze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'travel' }),
    }),
    env,
  );
  const frozenChk = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/gym/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ identifier: mem.checkin_code }),
    }),
    env,
  );
  assert.equal(frozenChk.status, 409);
  assert.equal(((await frozenChk.json()) as any).reason, 'membership_frozen');

  // Unfreeze + extend restores active check-in
  await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/gym/memberships/${mem.id}/unfreeze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
    }),
    env,
  );
  const extRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/gym/memberships/${mem.id}/extend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ days: 15 }),
    }),
    env,
  );
  assert.equal(extRes.status, 200);

  // B2: Check-in decrements sessions, anti-passback blocks duplicate 409, check-out works
  const chk1 = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/gym/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ identifier: '۰۹۱۲ ۱۱۱ ۲۲۳۳' }),
    }),
    env,
  );
  assert.equal(chk1.status, 201);
  const chk1Data = (await chk1.json()) as any;
  assert.equal(chk1Data.remaining_sessions, 11);
  assert.equal(chk1Data.streak, 1);
  assert.equal(chk1Data.capacity.active, 1);

  const chkDup = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/gym/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ identifier: mem.checkin_code }),
    }),
    env,
  );
  assert.equal(chkDup.status, 409);
  assert.equal(((await chkDup.json()) as any).reason, 'anti_passback');

  const outRes = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/gym/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ customer_id: customerId }),
    }),
    env,
  );
  assert.equal(outRes.status, 200);
  assert.equal(((await outRes.json()) as any).capacity.active, 0);

  // B3: Classes endpoint reuses modules/service booking_path
  const clsRes = await app.fetch(new Request('https://tenant.test/api/modules/gym/classes'), env);
  assert.equal(clsRes.status, 200);
  assert.equal(((await clsRes.json()) as any).booking_path, '/book');

  // B4: Exercise, program, assignment share token, comment, signed photo URL
  const exRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/exercises', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ name: 'اسکات هالتر', muscle_group: 'quadriceps', equipment: 'barbell' }),
    }),
    env,
  );
  assert.equal(exRes.status, 201);
  const { id: exId } = (await exRes.json()) as { id: string };

  const prgRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/programs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ title: 'قدرتی ۸ هفته‌ای', goal: 'strength', difficulty: 'intermediate', weeks: 8, exercises: [{ exercise_id: exId, target_sets: 4, target_reps: 8 }] }),
    }),
    env,
  );
  assert.equal(prgRes.status, 201);
  const { id: prgId } = (await prgRes.json()) as { id: string };

  const asgRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ customer_id: customerId, program_id: prgId, notes: 'تمرین با کنترل' }),
    }),
    env,
  );
  assert.equal(asgRes.status, 201);
  const { share_token } = (await asgRes.json()) as { share_token: string };

  const sharedRes = await app.fetch(new Request(`https://tenant.test/api/modules/gym/shared/${share_token}`), env);
  assert.equal(sharedRes.status, 200);
  assert.equal(((await sharedRes.json()) as any).data.exercises.length, 1);

  const photoRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/photos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ customer_id: customerId, caption: 'هفته اول' }),
    }),
    env,
  );
  assert.equal(photoRes.status, 201);
  const { signed_url, id: photoId } = (await photoRes.json()) as { signed_url: string; id: string };
  const okSigned = await app.fetch(new Request(`https://tenant.test${signed_url}`), env);
  assert.equal(okSigned.status, 200);
  assert.equal(okSigned.headers.get('Cache-Control'), 'private, no-store');

  const badSigned = await app.fetch(new Request(`https://tenant.test/api/modules/gym/photos/${photoId}/signed?exp=1&sig=bad`), env);
  assert.equal(badSigned.status, 403);

  // B5: Metrics & progress recap
  await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/metrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ customer_id: customerId, weight_kg: 62.5, body_fat_pct: 21 }),
    }),
    env,
  );
  const progRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/gym/progress/${customerId}`, {
      headers: { Cookie: adminCookie },
    }),
    env,
  );
  assert.equal(progRes.status, 200);
  const prog = (await progRes.json()) as any;
  assert.equal(prog.total_checkins, 1);
  assert.ok(prog.badges.some((b: any) => b.id === 'first_checkin' && b.earned));

  // B6: Nutrition lite flag-gated
  const nutOff = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/gym/nutrition', { headers: { Cookie: deskCookie } }),
    env,
  );
  assert.equal(nutOff.status, 403);
  await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ max_capacity: 50, anti_passback_minutes: 30, nutrition_lite_enabled: true, leaderboard_enabled: true }),
    }),
    env,
  );
  const nutOn = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/gym/nutrition', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ customer_id: customerId, water_liters: 2.5, protein_g: 110, calories: 1900 }),
    }),
    env,
  );
  assert.equal(nutOn.status, 201);

  // B7: Equipment & maintenance lifecycle
  const eqRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/gym/equipment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ name: 'تردمیل شماره ۱', zone: 'cardio' }),
    }),
    env,
  );
  assert.equal(eqRes.status, 201);
  const { id: eqId } = (await eqRes.json()) as { id: string };

  const mntRes = await app.fetch(
    new Request('https://desk.tenant.test/api/modules/gym/maintenance', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: deskCookie },
      body: JSON.stringify({ equipment_id: eqId, issue: 'لرزش تسمه' }),
    }),
    env,
  );
  assert.equal(mntRes.status, 201);
  const { id: mntId } = (await mntRes.json()) as { id: string };

  const resolveRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/modules/gym/maintenance/${mntId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'resolved' }),
    }),
    env,
  );
  assert.equal(resolveRes.status, 200);
  assert.ok(((await resolveRes.json()) as any).resolved_at);

  // Sitemap includes /gym
  const smRes = await app.fetch(new Request('https://tenant.test/sitemap.xml'), env);
  assert.ok((await smRes.text()).includes('/gym'));
});
