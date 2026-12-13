import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryD1 } from '../../tenant-node/tests/d1-shim.ts';
import { encryptCredentials, decryptCredentials } from '../src/provisioning/crypto.ts';
import { CloudflareClient } from '../src/provisioning/cf-client.ts';
import { deployTenantWorker } from '../src/provisioning/deployer.ts';
import { resolveLinkEndpoint } from '../src/links.ts';

const SCHEMA = new URL('../schema.sql', import.meta.url).pathname;

test('AES-GCM v2 credential encryption round-trips and is bound to the owner', async () => {
  const secret = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64');
  const aad = 'usr_owner1:cf_acct1';
  const sealed = await encryptCredentials(secret, aad, { kind: 'token', token: 'cf-secret-token' });
  assert.match(sealed, /^v2\.k1\./);
  assert.deepEqual(await decryptCredentials(secret, aad, sealed), { kind: 'token', token: 'cf-secret-token' });
  await assert.rejects(() => decryptCredentials(secret, 'usr_attacker:cf_acct1', sealed));
});

test('BYOC deployer provisions D1 and KV, skips R2 when it is off, and does not inject a licence', async () => {
  const calls = [];
  let metadata = null;
  const fakeFetch = async (url, init = {}) => {
    const u = new URL(String(url));
    calls.push(`${init.method || 'GET'} ${u.pathname}`);
    const ok = (result) => new Response(JSON.stringify({ success: true, result }), { status: 200 });
    if (u.pathname.endsWith('/workers/subdomain')) return ok({ subdomain: 'bobcloud' });
    if (u.pathname.endsWith('/d1/database') && (!init.method || init.method === 'GET')) return ok([]);
    if (u.pathname.endsWith('/d1/database') && init.method === 'POST') return ok({ uuid: 'd1-uuid-999' });
    if (u.pathname.endsWith('/storage/kv/namespaces') && (!init.method || init.method === 'GET')) return ok([]);
    if (u.pathname.endsWith('/storage/kv/namespaces') && init.method === 'POST') return ok({ id: 'kv-id-888' });
    if (u.pathname.includes('/r2/buckets')) {
      return new Response(JSON.stringify({ success: false, errors: [{ code: 10042, message: 'R2 is not enabled on this account' }] }), { status: 403 });
    }
    if (u.pathname.endsWith('/assets-upload-session')) return ok({ jwt: 'assets-jwt-1', buckets: [] });
    if (u.pathname.includes('/workers/scripts/') && init.method === 'PUT' && !u.pathname.endsWith('/schedules')) {
      metadata = JSON.parse(await init.body.get('metadata'));
      return ok({});
    }
    return ok({});
  };

  const client = new CloudflareClient('cf-token', 'https://api.cloudflare.com/client/v4', fakeFetch);
  const files = async (path) => {
    if (path === 'manifest.json') {
      return new Response(JSON.stringify({
        version: '2.0.0-test',
        mainModule: 'server.js',
        compatibilityDate: '2025-01-01',
        compatibilityFlags: ['nodejs_compat'],
        runWorkerFirst: true,
        crons: ['0 * * * *'],
        demoSql: 'demo.sql',
        assets: {},
      }));
    }
    if (path === 'server.js') return new Response('export default { fetch() { return new Response("ok"); } }');
    if (path === 'demo.sql') return new Response('SELECT 1;');
    return new Response('missing', { status: 404 });
  };

  const result = await deployTenantWorker(
    { ID_ORIGIN: 'https://id.chth.me', AD_SERVE_URL: 'https://chth.ad/serve' },
    client,
    {
      tenantId: 'tnt_2',
      ownerAccountId: 'usr_2',
      cfAccountId: 'cf_a2',
      name: 'Iron Gym',
      slug: 'iron-gym',
      vertical: 'gym',
      city: 'Austin',
      country: 'US',
      scriptName: 'chth-iron-gym',
      modules: ['gym', 'service'],
      setupToken: 'stp_test_123',
      demoData: true,
    },
    files,
  );

  assert.equal(result.d1DatabaseId, 'd1-uuid-999');
  assert.equal(result.kvNamespaceId, 'kv-id-888');
  assert.equal(result.r2Enabled, false);
  assert.equal(result.r2BucketName, null);
  assert.match(result.r2Warning ?? '', /URL media fallback/);
  assert.equal(result.url, 'https://chth-iron-gym.bobcloud.workers.dev');
  assert.equal(result.deskUrl, 'https://chth-iron-gym.bobcloud.workers.dev/desk');
  assert.equal(result.adminUrl, 'https://chth-iron-gym.bobcloud.workers.dev/admin');
  const names = metadata.bindings.map((b) => b.name);
  assert.ok(names.includes('CHTH_ID_ORIGIN'));
  assert.equal(names.includes('LICENSE_JWT'), false);
  assert.equal(calls.some((c) => c.includes('/licenses')), false);
});

test('smart link resolution forwards table QR parameters', async () => {
  const db = createMemoryD1(SCHEMA);
  db.raw.prepare("INSERT INTO accounts (id, display_name, created_at) VALUES ('usr_3', 'Cara', 1000)").run();
  db.raw.prepare(
    "INSERT INTO short_links (code, owner_account_id, kind, target_url, metadata_json, clicks, active, created_at, updated_at) VALUES ('t4', 'usr_3', 'table_qr', 'https://mycafe.example/', '{\"loc\":\"patio\"}', 0, 1, 1000, 1000)",
  ).run();

  const res = await resolveLinkEndpoint(new Request('https://chth.app/l/t4?table=A4'), { DB: db }, 't4');
  assert.equal(res.status, 200);
  const body = await res.json();
  const loc = new URL(body.targetUrl);
  assert.equal(loc.origin, 'https://mycafe.example');
  assert.equal(loc.searchParams.get('table'), 'A4');
  assert.equal(loc.searchParams.get('loc'), 'patio');
});
