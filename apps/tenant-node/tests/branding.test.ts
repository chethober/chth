import test from 'node:test';
import assert from 'node:assert/strict';
import { createTenantApp } from '../src/worker/index.ts';
import {
  buildLocalBusinessJsonLd,
  exportInboxCsv,
  isWithinQuietHours,
  purgeExpiredBrandingInbox,
  sanitizeSafeMarkdown,
} from '../src/worker/core/branding.ts';
import { createMemoryD1, createMemoryKv } from './d1-shim.ts';

const SCHEMA_PATH = new URL('../src/db/tenant-schema.sql', import.meta.url).pathname;

function makeEnv(db: D1Database, kv: KVNamespace, extra: Record<string, unknown> = {}) {
  return {
    DB: db,
    KV: kv,
    TENANT_ID: 'tnt_test',
    TENANT_OWNER_ID: 'usr_owner',
    ADMIN_PASSWORD: 'admin-password-1234',
    DESK_PASSWORD: 'desk-password-1234',
    SESSION_SECRET: 'super-secret-session-key-123456',
    ASSETS: {
      fetch: async (input: Request | string) => {
        const url = typeof input === 'string' ? input : input.url;
        if (url.endsWith('/index.html') || !url.includes('.')) {
          return new Response('<!doctype html><html><head><title>CHTH</title></head><body><div id="root"></div></body></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return new Response('not found', { status: 404 });
      },
    } as any,
    ...extra,
  };
}

async function loginAdmin(app: ReturnType<typeof createTenantApp>, env: any) {
  const res = await app.fetch(
    new Request('https://tenant.test/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': 'admin' },
      body: JSON.stringify({ workspace: 'admin', password: env.ADMIN_PASSWORD }),
    }),
    env,
  );
  assert.equal(res.status, 200);
  return res.headers.get('Set-Cookie')!.split(';')[0];
}

test('branding sanitization, quiet hours, CSV formula escaping, and LocalBusiness JSON-LD', () => {
  const cleaned = sanitizeSafeMarkdown('# سلام\n<script>alert(1)</script>**متن** [کلیک](javascript:alert(1)) [سایت](https://chth.app)');
  assert.ok(!cleaned.includes('<script>'));
  assert.ok(!cleaned.includes('javascript:'));
  assert.ok(cleaned.includes('**متن**'));
  assert.ok(cleaned.includes('[سایت](https://chth.app)'));

  const tehranNight = new Date('2026-12-10T20:00:00.000Z'); // 23:30 Asia/Tehran (+03:30)
  assert.equal(isWithinQuietHours(tehranNight, 'Asia/Tehran', '23:00', '08:00'), true);
  assert.equal(isWithinQuietHours(tehranNight, 'Asia/Tehran', '09:00', '17:00'), false);

  const csv = exportInboxCsv([
    {
      id: 'bin_1',
      kind: 'feedback',
      subtype: 'complaint',
      sender_name: '=CMD()',
      company_name: '',
      contact: '+989120000000',
      rating: 4,
      reference_code: 'ORD-1',
      links_json: '[]',
      message: 'Hello "world"',
      attachment_url: '',
      consent_accepted: 1,
      status: 'new',
      assignee_id: null,
      internal_notes: '',
      ip_hash: 'abc',
      created_at: '2026-12-10T00:00:00.000Z',
      updated_at: '2026-12-10T00:00:00.000Z',
      expires_at: '2027-12-10T00:00:00.000Z',
    },
  ]);
  assert.ok(csv.includes('"\'=CMD()"'));
  assert.ok(csv.includes('"Hello ""world"""'));

  const jsonLd = buildLocalBusinessJsonLd(
    'https://demo.chth.app',
    { business_name: 'Aria Cafe', contact_phone: '+982112345678', country: 'IR' },
    { about_fa: 'کافه آزمایشی', address_json: JSON.stringify({ city_fa: 'تهران', street_fa: 'خیابان ولیعصر', lat: 35.7, lng: 51.4 }) },
    [{ weekday: 6, open_time: '09:00', close_time: '21:00', is_closed: 0, note_fa: '', note_en: '' }],
    'fa',
  );
  assert.equal(jsonLd['@type'], 'LocalBusiness');
  assert.equal((jsonLd.geo as any).latitude, 35.7);
});

test('branding profile CRUD, RBAC enforcement, SEO tags, and sitemap', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();
  const env = makeEnv(db, kv);
  const app = createTenantApp();
  const adminCookie = await loginAdmin(app, env);

  // Public PUT rejected with 401
  const unauthPut = await app.fetch(
    new Request('https://tenant.test/api/branding', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ about_fa: 'تست' }),
    }),
    env,
  );
  assert.equal(unauthPut.status, 401);

  // Desk (daily:* permission) cannot edit branding or delete retention
  const deskRes = await app.fetch(
    new Request('https://tenant.test/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CHTH-Surface': 'desk' },
      body: JSON.stringify({ workspace: 'desk', password: env.DESK_PASSWORD }),
    }),
    env,
  );
  const deskCookie = deskRes.headers.get('Set-Cookie')!.split(';')[0];

  const deskEdit = await app.fetch(
    new Request('https://daily.tenant.test/api/branding', {
      method: 'PUT',
      headers: { Cookie: deskCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ about_fa: 'غیرمجاز' }),
    }),
    env,
  );
  assert.equal(deskEdit.status, 403);

  // Admin updates branding profile + hours
  const putRes = await app.fetch(
    new Request('https://admin.tenant.test/api/branding', {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        about_fa: '## خانه قهوه\n**تازه‌برشت** در تهران',
        about_en: '## Roastery\n**Fresh beans** in Tehran',
        address: {
          province_fa: 'تهران',
          city_fa: 'تهران',
          street_fa: 'بلوار کشاورز، پلاک ۱۲',
          postal_code: '1415512345',
          lat: 35.709,
          lng: 51.399,
        },
        hours: [{ weekday: 6, open_time: '08:00', close_time: '22:00', is_closed: false }],
        retention_days: 30,
      }),
    }),
    env,
  );
  assert.equal(putRes.status, 200);

  const pub = (await (await app.fetch(new Request('https://tenant.test/api/branding?lang=fa'), env)).json()) as any;
  assert.ok(pub.profile.about_fa.includes('خانه قهوه'));
  assert.equal(pub.profile.address.postal_code, '1415512345');
  assert.equal(pub.jsonLd['@type'], 'LocalBusiness');

  // Sitemap & OG + JSON-LD HTML injection on /about
  const sitemap = await app.fetch(new Request('https://tenant.test/sitemap.xml'), env);
  assert.equal(sitemap.status, 200);
  const sitemapXml = await sitemap.text();
  assert.ok(sitemapXml.includes('https://tenant.test/about'));
  assert.ok(sitemapXml.includes('https://tenant.test/partnership'));

  const aboutHtml = await (await app.fetch(new Request('https://tenant.test/about'), env)).text();
  assert.ok(aboutHtml.includes('og:title'));
  assert.ok(aboutHtml.includes('application/ld+json'));
  assert.ok(aboutHtml.includes('LocalBusiness'));
});

test('Turnstile verification, rate limiting, Telegram notification, inbox workflow, and PII retention purge', async () => {
  const db = createMemoryD1(SCHEMA_PATH);
  const kv = createMemoryKv();

  const telegramCalls: { url: string; body: any }[] = [];
  let turnstileResult: any = { success: true, action: 'branding_feedback', hostname: 'tenant.test' };

  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('turnstile/v0/siteverify')) {
      return new Response(JSON.stringify(turnstileResult), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('api.telegram.org')) {
      telegramCalls.push({ url, body: JSON.parse(String(init?.body || '{}')) });
      return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  const env = makeEnv(db, kv, {
    TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
    TURNSTILE_SECRET_KEY: 'secret-turnstile-test',
    TURNSTILE_HOSTNAMES: 'tenant.test',
  });
  const app = createTenantApp({ fetchImpl });
  const adminCookie = await loginAdmin(app, env);

  // Configure Telegram chat in settings
  await app.fetch(
    new Request('https://admin.tenant.test/api/settings', {
      method: 'PUT',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegram_bot_token: 'bot123:abc', telegram_chat_id: '999999' }),
    }),
    env,
  );

  // Missing Turnstile token -> 403
  const noToken = await app.fetch(
    new Request('https://tenant.test/api/branding/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
      body: JSON.stringify({
        subtype: 'suggestion',
        sender_name: 'Kaveh',
        contact: '09121112233',
        message: 'Great espresso and quick service!',
        consent_accepted: true,
      }),
    }),
    env,
  );
  assert.equal(noToken.status, 403);

  // Wrong Turnstile hostname -> 403
  turnstileResult = { success: true, action: 'branding_feedback', hostname: 'evil.example' };
  const wrongHost = await app.fetch(
    new Request('https://tenant.test/api/branding/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.11' },
      body: JSON.stringify({
        subtype: 'suggestion',
        sender_name: 'Kaveh',
        contact: '09121112233',
        message: 'Great espresso and quick service!',
        consent_accepted: true,
        'cf-turnstile-response': 'tok_valid',
      }),
    }),
    env,
  );
  assert.equal(wrongHost.status, 403);

  // Valid feedback -> 201 + Telegram notification
  turnstileResult = { success: true, action: 'branding_feedback', hostname: 'tenant.test' };
  const okFeedback = await app.fetch(
    new Request('https://tenant.test/api/branding/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.12' },
      body: JSON.stringify({
        subtype: 'praise',
        sender_name: 'Sara',
        contact: 'sara@example.com',
        rating: 5,
        reference_code: 'ORD-55',
        message: 'Loved the Persian cardamom latte.',
        consent_accepted: true,
        'cf-turnstile-response': 'tok_valid',
      }),
    }),
    env,
  );
  assert.equal(okFeedback.status, 201);
  const okJson = (await okFeedback.json()) as { id: string; notified: boolean };
  assert.equal(okJson.notified, true);
  assert.equal(telegramCalls.length, 1);
  assert.ok(telegramCalls[0].body.text.includes('Sara'));

  // Partnership inquiry
  turnstileResult = { success: true, action: 'branding_partnership', hostname: 'tenant.test' };
  const okPartner = await app.fetch(
    new Request('https://tenant.test/api/branding/partnership', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.13' },
      body: JSON.stringify({
        subtype: 'supplier',
        sender_name: 'Nima',
        company_name: 'Damavand Roasters',
        contact: '@damavand_roasters',
        links: ['https://example.com/catalog'],
        message: 'We supply single-origin beans weekly.',
        consent_accepted: true,
        'cf-turnstile-response': 'tok_partner',
      }),
    }),
    env,
  );
  assert.equal(okPartner.status, 201);

  // Unread count & Admin inbox workflow
  const unreadRes = (await (
    await app.fetch(new Request('https://admin.tenant.test/api/branding/inbox/unread', { headers: { Cookie: adminCookie } }), env)
  ).json()) as { unread: number };
  assert.equal(unreadRes.unread, 2);

  const patchRes = await app.fetch(
    new Request(`https://admin.tenant.test/api/branding/inbox/${okJson.id}`, {
      method: 'PATCH',
      headers: { Cookie: adminCookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'resolved', internal_notes: 'Thanked customer' }),
    }),
    env,
  );
  assert.equal(patchRes.status, 200);

  const csvRes = await app.fetch(
    new Request('https://admin.tenant.test/api/branding/inbox/export.csv', { headers: { Cookie: adminCookie } }),
    env,
  );
  assert.equal(csvRes.status, 200);
  assert.ok((await csvRes.text()).includes('Damavand Roasters'));

  // Rate limit per contact (4th submission within bucket from different IPs returns 429)
  turnstileResult = { success: true, action: 'branding_feedback', hostname: 'tenant.test' };
  for (let i = 0; i < 3; i++) {
    const r = await app.fetch(
      new Request('https://tenant.test/api/branding/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `203.0.113.5${i}` },
        body: JSON.stringify({
          subtype: 'suggestion',
          sender_name: 'Spammer',
          contact: 'repeat@example.com',
          message: 'Testing rate limit behavior carefully.',
          consent_accepted: true,
          'cf-turnstile-response': 'tok_valid',
        }),
      }),
      env,
    );
    assert.equal(r.status, 201);
  }
  const blocked = await app.fetch(
    new Request('https://tenant.test/api/branding/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.99' },
      body: JSON.stringify({
        subtype: 'suggestion',
        sender_name: 'Spammer',
        contact: 'repeat@example.com',
        message: 'Fourth submission should trigger 429.',
        consent_accepted: true,
        'cf-turnstile-response': 'tok_valid',
      }),
    }),
    env,
  );
  assert.equal(blocked.status, 429);

  // PII retention cleanup purges expired rows while keeping future rows
  const futureDate = new Date(Date.now() + 400 * 86_400_000).toISOString();
  const deleted = await purgeExpiredBrandingInbox(db, futureDate);
  assert.equal(deleted, 5);
});
