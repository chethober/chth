import test from 'node:test';
import assert from 'node:assert/strict';
import { expireStaleServiceHolds, sendDueServiceReminders } from '@chth/module-service';
import { createTenantApp } from '../src/worker/index.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/tenant-schema.sql', import.meta.url).pathname;
const asJson = (res: Response): Promise<any> => res.json();

function makeEnv(db: D1Database, kv: KVNamespace) {
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_service_test',
    TENANT_OWNER_ID: 'usr_owner',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    CHTH_ID_ORIGIN: 'https://id.example',
    GYM_CDN_BASE_URL: 'https://cdn.chth.me/gym-gifs',
    ASSETS: { fetch: async () => new Response('html', { status: 200 }) } as any,
  };
}

async function loginCookie(app: ReturnType<typeof createTenantApp>, env: any, workspace: 'admin' | 'desk') {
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

function futureIsoDay(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().slice(0, 10);
}

test('Service booking atomic race, hold expiry, manage reschedule/cancel policy, waitlist, classes, ICS, reminders, and alias parity', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
  const app = createTenantApp();

  const adminCookie = await loginCookie(app, env, 'admin');
  const adminHdrs = { Cookie: adminCookie, 'X-CHTH-Surface': 'admin', 'Content-Type': 'application/json' };

  // Seed category, staff, bookable service, resource, config, weekly schedules
  await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/categories', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ id: 'cat_svc', name: 'Beauty & Wellness' }),
    }),
    env,
  );

  const stfRes = await app.fetch(
    new Request('https://admin.tenant.test/api/staff', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ name: 'نیلوفر', role: 'Stylist', commission_type: 'percent_revenue', commission_rate: 15, hourly_rate: 25 }),
    }),
    env,
  );
  const { id: staffId } = await asJson(stfRes);

  const svcStaffRes = await app.fetch(
    new Request('https://tenant.test/api/modules/service/staff'),
    env,
  );
  assert.equal(svcStaffRes.status, 200);
  const svcStaffJson = await asJson(svcStaffRes);
  assert.ok(svcStaffJson.data.some((s: any) => s.id === staffId && s.name === 'نیلوفر'));

  const itmRes = await app.fetch(
    new Request('https://admin.tenant.test/api/catalog/items', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ id: 'svc_hair', category_id: 'cat_svc', item_type: 'bookable', name: 'اصلاح و حالت‌دهی', base_price: 50, duration_minutes: 60 }),
    }),
    env,
  );
  assert.equal(itmRes.status, 201);

  const resCreate = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/service/resources', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ name_fa: 'اتاق VIP', name_en: 'VIP Room', resource_type: 'room', capacity: 1 }),
    }),
    env,
  );
  assert.equal(resCreate.status, 201);
  const { id: resourceId } = await asJson(resCreate);

  await app.fetch(
    new Request('https://admin.tenant.test/api/modules/service/configs/svc_hair', {
      method: 'PUT',
      headers: adminHdrs,
      body: JSON.stringify({
        buffer_before_minutes: 0,
        buffer_after_minutes: 0,
        min_notice_minutes: 30,
        max_horizon_days: 60,
        slot_granularity_minutes: 60,
        cancel_window_hours: 24,
        requires_resource_id: resourceId,
      }),
    }),
    env,
  );

  const targetDay = futureIsoDay(10);
  const targetWeekday = new Date(`${targetDay}T12:00:00Z`).getUTCDay();
  await app.fetch(
    new Request('https://admin.tenant.test/api/modules/service/schedules', {
      method: 'PUT',
      headers: adminHdrs,
      body: JSON.stringify({ staff_id: staffId, weekday: targetWeekday, start_time: '09:00', end_time: '18:00', is_off: false }),
    }),
    env,
  );

  // Route alias parity (/service, /book, /booking)
  for (const prefix of ['service', 'book', 'booking']) {
    const av = await app.fetch(
      new Request(`https://tenant.test/api/modules/${prefix}/availability?catalog_item_id=svc_hair&date=${targetDay}&staff_id=${staffId}`),
      env,
    );
    assert.equal(av.status, 200, prefix);
    const avData = await asJson(av);
    assert.ok(avData.slots.some((s: any) => s.available === true), `Expected open slots via ${prefix}`);
  }

  // 1. Atomic concurrent booking race -> strictly 1 x 201 and 1 x 409
  const slot10 = `${targetDay}T10:00:00.000Z`;
  const [raceA, raceB] = await Promise.all([
    app.fetch(
      new Request('https://tenant.test/api/modules/service/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ catalog_item_id: 'svc_hair', staff_id: staffId, customer_name: 'سارا', customer_phone: '+989121111111', start_at: slot10 }),
      }),
      env,
    ),
    app.fetch(
      new Request('https://tenant.test/api/modules/service/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ catalog_item_id: 'svc_hair', staff_id: staffId, customer_name: 'مریم', customer_phone: '+989122222222', start_at: slot10 }),
      }),
      env,
    ),
  ]);
  const statuses = [raceA.status, raceB.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409]);

  const winnerPayload = raceA.status === 201 ? await asJson(raceA) : await asJson(raceB);
  assert.ok(winnerPayload.manage_token);

  // 2. ICS calendar invite download
  const icsRes = await app.fetch(
    new Request(`https://tenant.test/api/modules/service/appointments/${winnerPayload.id}/ics`),
    env,
  );
  assert.equal(icsRes.status, 200);
  assert.match(icsRes.headers.get('Content-Type') || '', /text\/calendar/);
  const icsBody = await icsRes.text();
  assert.match(icsBody, /BEGIN:VCALENDAR/);
  assert.match(icsBody, /END:VCALENDAR/);

  // 3. Soft hold blocks booking, and expiry clears locks so booking succeeds
  const slot14 = `${targetDay}T14:00:00.000Z`;
  const holdRes = await app.fetch(
    new Request('https://tenant.test/api/modules/service/holds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ catalog_item_id: 'svc_hair', staff_id: staffId, start_at: slot14 }),
    }),
    env,
  );
  assert.equal(holdRes.status, 201);
  const holdJson = await asJson(holdRes);

  const dupHold = await app.fetch(
    new Request('https://tenant.test/api/modules/service/holds', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ catalog_item_id: 'svc_hair', staff_id: staffId, start_at: slot14 }),
    }),
    env,
  );
  assert.equal(dupHold.status, 409);

  // Expire holds using timestamp 2 hours from now
  const expiredCount = await expireStaleServiceHolds(db, new Date(Date.now() + 2 * 3600_000).toISOString());
  assert.equal(expiredCount, 1);

  const holdRemovedRes = await app.fetch(
    new Request('https://tenant.test/api/modules/service/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ catalog_item_id: 'svc_hair', staff_id: staffId, customer_name: 'حانیه', start_at: slot14 }),
    }),
    env,
  );
  assert.equal(holdRemovedRes.status, 201);
  assert.ok(holdJson.id);

  // 4. Waitlist join + manage token reschedule & cancel auto-offer
  const wlRes = await app.fetch(
    new Request('https://tenant.test/api/modules/service/waitlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        catalog_item_id: 'svc_hair',
        preferred_date: targetDay,
        staff_id: staffId,
        customer_name: 'زهرا منتظر',
        customer_phone: '+989123333333',
      }),
    }),
    env,
  );
  assert.equal(wlRes.status, 201);
  const { id: wlId } = await asJson(wlRes);

  const manageView = await app.fetch(
    new Request(`https://tenant.test/api/modules/service/manage/${winnerPayload.manage_token}`),
    env,
  );
  assert.equal(manageView.status, 200);
  const manageData = await asJson(manageView);
  assert.equal(manageData.policy.can_cancel, true);

  const slot12 = `${targetDay}T12:00:00.000Z`;
  const reschedRes = await app.fetch(
    new Request(`https://tenant.test/api/modules/service/manage/${winnerPayload.manage_token}/reschedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ start_at: slot12 }),
    }),
    env,
  );
  assert.equal(reschedRes.status, 200);

  const cancelRes = await app.fetch(
    new Request(`https://tenant.test/api/modules/service/manage/${winnerPayload.manage_token}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'تغییر برنامه' }),
    }),
    env,
  );
  assert.equal(cancelRes.status, 200);
  const cancelJson = await asJson(cancelRes);
  assert.equal(cancelJson.waitlist_offered, true);

  const wlRow = await db
    .prepare('SELECT status, offered_slot_start, offer_expires_at FROM service_waitlist WHERE id = ?')
    .bind(wlId)
    .first<{ status: string; offered_slot_start: string; offer_expires_at: string }>();
  assert.equal(wlRow?.status, 'offered');
  assert.ok(wlRow?.offered_slot_start);
  assert.ok(wlRow?.offer_expires_at);

  // 5. Cutoff policy rejects cancellation inside 24h window
  const tooCloseStart = new Date(Date.now() + 90 * 60_000).toISOString();
  const nearRes = await app.fetch(
    new Request('https://tenant.test/api/modules/service/appointments', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ catalog_item_id: 'svc_hair', staff_id: staffId, customer_name: 'نگار', start_at: tooCloseStart }),
    }),
    env,
  );
  assert.equal(nearRes.status, 201);
  const nearJson = await asJson(nearRes);
  const blockedCancel = await app.fetch(
    new Request(`https://tenant.test/api/modules/service/manage/${nearJson.manage_token}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }),
    env,
  );
  assert.equal(blockedCancel.status, 409);

  // 6. Group class series, scheduled session, credit pack & capacity limit
  const clsSeries = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/service/classes/series', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ title_fa: 'یوگا صبحگاهی', title_en: 'Morning Yoga', weekday: 6, start_time: '08:00', duration_minutes: 60, capacity: 1, price: 20 }),
    }),
    env,
  );
  assert.equal(clsSeries.status, 201);
  const { id: seriesId } = await asJson(clsSeries);

  const clsSession = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/service/classes/sessions', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ series_id: seriesId, start_at: `${targetDay}T08:00:00.000Z`, capacity: 1 }),
    }),
    env,
  );
  assert.equal(clsSession.status, 201);
  const { id: sessionId } = await asJson(clsSession);

  const packRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/service/packs', {
      method: 'POST',
      headers: adminHdrs,
      body: JSON.stringify({ customer_name: 'آزاده', title: 'پکیج ۱۰ جلسه', total_credits: 3 }),
    }),
    env,
  );
  assert.equal(packRes.status, 201);
  const { id: packId } = await asJson(packRes);

  const enrollOk = await app.fetch(
    new Request(`https://tenant.test/api/modules/service/classes/sessions/${sessionId}/enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'آزاده', pack_id: packId }),
    }),
    env,
  );
  assert.equal(enrollOk.status, 201);

  const packAfter = await db.prepare('SELECT remaining_credits FROM service_packs WHERE id = ?').bind(packId).first<{ remaining_credits: number }>();
  assert.equal(packAfter?.remaining_credits, 2);

  const enrollFull = await app.fetch(
    new Request(`https://tenant.test/api/modules/service/classes/sessions/${sessionId}/enroll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_name: 'لیلا' }),
    }),
    env,
  );
  assert.equal(enrollFull.status, 409);

  // 7. Telegram reminder cron triggers once for 24h & 2h windows
  await db
    .prepare("UPDATE business_settings SET telegram_bot_token = 'bot123:ABC', telegram_chat_id = '-10099' WHERE id = 'business_config'")
    .run()
    .catch(() => {});
  const sentUrls: string[] = [];
  const sentBodies: string[] = [];
  const mockFetch: typeof fetch = async (input, init) => {
    sentUrls.push(String(input));
    sentBodies.push(String(init?.body || ''));
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const remResult = await sendDueServiceReminders(db, new Date().toISOString(), mockFetch);
  assert.ok(remResult.sent24h >= 1);
  assert.ok(remResult.sent2h >= 1);
  assert.ok(sentUrls.some((u) => u.includes('api.telegram.org/botbot123:ABC/sendMessage')));
  assert.ok(sentBodies.some((b) => b.includes('REMINDER')));

  // Second run immediately afterward is idempotent (no duplicate alerts)
  const remSecond = await sendDueServiceReminders(db, new Date().toISOString(), mockFetch);
  assert.equal(remSecond.sent24h, 0);
  assert.equal(remSecond.sent2h, 0);

  // 8. Reports & embed snippet
  const reportsRes = await app.fetch(
    new Request('https://admin.tenant.test/api/modules/service/reports', { headers: adminHdrs }),
    env,
  );
  assert.equal(reportsRes.status, 200);
  const reportsJson = await asJson(reportsRes);
  assert.ok(reportsJson.summary.total >= 2);
  assert.ok(Array.isArray(reportsJson.by_service));

  const embedRes = await app.fetch(new Request('https://tenant.test/api/modules/service/embed.js'), env);
  assert.equal(embedRes.status, 200);
  assert.match(await embedRes.text(), /\/book\?embed=1/);
});
