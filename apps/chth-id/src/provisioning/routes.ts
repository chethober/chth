import type { Env } from '../env';
import { internalRequest, parseBody } from '../internal-auth';
import { json, rand } from '../util';
import { CloudflareClient } from './cf-client';
import { decryptCredentials, encryptCredentials, sha256B64 } from './crypto';
import { deployTenantWorker, generateSetupToken, pushTenantLicenseSecret } from './deployer';
import {
  cfAuthorizeUrl,
  cfOauthConfigured,
  exchangeCfCode,
  newCfVerifier,
  refreshCfToken,
  revokeCfCredentials,
  type CloudflareCredentials,
} from './oauth';

function encryptionSecret(env: Env): string {
  if (!env.ENCRYPTION_KEY) throw new Error('ENCRYPTION_KEY is not configured.');
  return env.ENCRYPTION_KEY;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'tenant'
  );
}

async function getConnection(env: Env, ownerAccountId: string, cfAccountId?: string) {
  if (cfAccountId) {
    return env.DB.prepare(
      'SELECT * FROM cf_connections WHERE account_id = ? AND cf_account_id = ? AND revoked_at IS NULL',
    )
      .bind(ownerAccountId, cfAccountId)
      .first<Record<string, any>>();
  }
  return env.DB.prepare(
    'SELECT * FROM cf_connections WHERE account_id = ? AND revoked_at IS NULL ORDER BY updated_at DESC LIMIT 1',
  )
    .bind(ownerAccountId)
    .first<Record<string, any>>();
}

async function clientForConnection(env: Env, conn: Record<string, any>): Promise<CloudflareClient> {
  const aad = `${conn.account_id}:${conn.cf_account_id}`;
  const creds = await decryptCredentials<CloudflareCredentials>(
    encryptionSecret(env),
    aad,
    conn.credentials_enc,
  );
  if (creds.kind === 'token') return new CloudflareClient(creds.token);
  if (Date.now() < creds.expiresAt - 60_000) return new CloudflareClient(creds.accessToken);
  const refreshed = await refreshCfToken(env, creds);
  const sealed = await encryptCredentials(encryptionSecret(env), aad, refreshed);
  await env.DB.prepare('UPDATE cf_connections SET credentials_enc = ?, updated_at = ? WHERE id = ?')
    .bind(sealed, new Date().toISOString(), conn.id)
    .run();
  return new CloudflareClient(refreshed.accessToken);
}

async function writeAudit(env: Env, actorAccountId: string, tenantId: string | null, action: string, detail: unknown = {}) {
  await env.DB.prepare(
    'INSERT INTO audit_log (actor_account_id, tenant_id, action, detail_json, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(actorAccountId, tenantId, action, JSON.stringify(detail), new Date().toISOString())
    .run();
}

export async function handleProvisionRoute(request: Request, env: Env, path: string): Promise<Response | null> {
  if (!path.startsWith('/internal/provision/')) return null;

  const sig = await internalRequest(request, env, ['app']);
  if (sig instanceof Response) return sig;
  const body = parseBody<Record<string, any>>(sig.body) ?? {};

  if (path === '/internal/provision/connect-token') {
    const ownerAccountId = String(body.ownerAccountId || '');
    const token = String(body.token || '').trim();
    const requestedCfAccountId = body.cfAccountId ? String(body.cfAccountId) : undefined;
    if (!ownerAccountId || !token) return json({ ok: false, error: 'invalid_request' }, 400);

    const tempClient = new CloudflareClient(token);
    const accounts = await tempClient.listAccounts();
    const chosen = requestedCfAccountId
      ? accounts.find((a) => a.id === requestedCfAccountId)
      : accounts[0];
    if (!chosen) return json({ ok: false, error: 'no_cf_account_found' }, 400);

    const caps = await tempClient.verifyAccess(chosen.id);
    const now = new Date().toISOString();
    const connId = `cf_${rand(12)}`;
    const sealed = await encryptCredentials(
      encryptionSecret(env),
      `${ownerAccountId}:${chosen.id}`,
      { kind: 'token', token } satisfies CloudflareCredentials,
    );

    await env.DB.prepare(
      `INSERT INTO cf_connections (id, account_id, cf_account_id, cf_account_name, method, credentials_enc, key_version, scopes_json, r2_capable, created_at, updated_at, revoked_at)
       VALUES (?1, ?2, ?3, ?4, 'token', ?5, 'v2', '[]', ?6, ?7, ?7, NULL)
       ON CONFLICT(account_id, cf_account_id) DO UPDATE SET
         cf_account_name = excluded.cf_account_name,
         method = 'token',
         credentials_enc = excluded.credentials_enc,
         r2_capable = excluded.r2_capable,
         updated_at = excluded.updated_at,
         revoked_at = NULL`,
    )
      .bind(connId, ownerAccountId, chosen.id, chosen.name, sealed, caps.r2 ? 1 : 0, now)
      .run();

    await writeAudit(env, ownerAccountId, null, 'cf.connect.token', { cfAccountId: chosen.id, r2: caps.r2 });
    return json({ ok: true, cfAccountId: chosen.id, cfAccountName: chosen.name, r2Capable: caps.r2, accounts });
  }

  if (path === '/internal/provision/oauth/start') {
    if (!cfOauthConfigured(env)) return json({ ok: false, error: 'cf_oauth_not_configured' }, 501);
    const ownerAccountId = String(body.ownerAccountId || '');
    const redirectUri = String(body.redirectUri || '');
    if (!ownerAccountId || !redirectUri) return json({ ok: false, error: 'invalid_request' }, 400);

    const state = rand(24);
    const verifier = newCfVerifier();
    await env.DB.prepare('INSERT INTO cf_oauth_states (state_hash, account_id, verifier, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await sha256B64(state), ownerAccountId, verifier, Date.now() + 10 * 60_000)
      .run();

    return json({
      ok: true,
      authorizeUrl: await cfAuthorizeUrl(env, redirectUri, state, verifier),
      state,
    });
  }

  if (path === '/internal/provision/oauth/callback') {
    const ownerAccountId = String(body.ownerAccountId || '');
    const state = String(body.state || '');
    const code = String(body.code || '');
    const redirectUri = String(body.redirectUri || '');
    if (!ownerAccountId || !state || !code || !redirectUri) return json({ ok: false, error: 'invalid_request' }, 400);

    const stateHash = await sha256B64(state);
    const row = await env.DB.prepare(
      'SELECT verifier, account_id, expires_at FROM cf_oauth_states WHERE state_hash = ?',
    )
      .bind(stateHash)
      .first<{ verifier: string; account_id: string; expires_at: number }>();
    await env.DB.prepare('DELETE FROM cf_oauth_states WHERE state_hash = ?').bind(stateHash).run();

    if (!row || row.account_id !== ownerAccountId || row.expires_at < Date.now()) {
      return json({ ok: false, error: 'invalid_oauth_state' }, 400);
    }

    const creds = await exchangeCfCode(env, code, row.verifier, redirectUri);
    const client = new CloudflareClient(creds.accessToken);
    const accounts = await client.listAccounts();
    const chosen = accounts[0];
    if (!chosen) return json({ ok: false, error: 'no_cf_account_found' }, 400);
    const caps = await client.verifyAccess(chosen.id);
    const sealed = await encryptCredentials(encryptionSecret(env), `${ownerAccountId}:${chosen.id}`, creds);
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO cf_connections (id, account_id, cf_account_id, cf_account_name, method, credentials_enc, key_version, scopes_json, r2_capable, created_at, updated_at, revoked_at)
       VALUES (?1, ?2, ?3, ?4, 'oauth', ?5, 'v2', ?6, ?7, ?8, ?8, NULL)
       ON CONFLICT(account_id, cf_account_id) DO UPDATE SET
         cf_account_name = excluded.cf_account_name,
         method = 'oauth',
         credentials_enc = excluded.credentials_enc,
         scopes_json = excluded.scopes_json,
         r2_capable = excluded.r2_capable,
         updated_at = excluded.updated_at,
         revoked_at = NULL`,
    )
      .bind(`cf_${rand(12)}`, ownerAccountId, chosen.id, chosen.name, sealed, JSON.stringify(creds.scope.split(/\s+/)), caps.r2 ? 1 : 0, now)
      .run();

    await writeAudit(env, ownerAccountId, null, 'cf.connect.oauth', { cfAccountId: chosen.id, r2: caps.r2 });
    return json({ ok: true, cfAccountId: chosen.id, cfAccountName: chosen.name, r2Capable: caps.r2, accounts });
  }

  if (path === '/internal/provision/connections') {
    const ownerAccountId = String(body.ownerAccountId || '');
    if (!ownerAccountId) return json({ ok: false, error: 'invalid_request' }, 400);
    const { results } = await env.DB.prepare(
      'SELECT id, cf_account_id AS cfAccountId, cf_account_name AS cfAccountName, method, r2_capable AS r2Capable, created_at AS createdAt, updated_at AS updatedAt FROM cf_connections WHERE account_id = ? AND revoked_at IS NULL',
    )
      .bind(ownerAccountId)
      .all();
    return json({ ok: true, connections: results ?? [], oauthAvailable: cfOauthConfigured(env) });
  }

  if (path === '/internal/provision/disconnect') {
    const ownerAccountId = String(body.ownerAccountId || '');
    const cfAccountId = body.cfAccountId ? String(body.cfAccountId) : undefined;
    const conn = await getConnection(env, ownerAccountId, cfAccountId);
    if (conn) {
      try {
        const creds = await decryptCredentials<CloudflareCredentials>(
          encryptionSecret(env),
          `${conn.account_id}:${conn.cf_account_id}`,
          conn.credentials_enc,
        );
        await revokeCfCredentials(env, creds);
      } catch { /* best effort */ }
      await env.DB.prepare('UPDATE cf_connections SET revoked_at = ? WHERE id = ?')
        .bind(new Date().toISOString(), conn.id)
        .run();
      await writeAudit(env, ownerAccountId, null, 'cf.disconnect', { cfAccountId: conn.cf_account_id });
    }
    return json({ ok: true });
  }

  if (path === '/internal/provision/tenants/list') {
    const ownerAccountId = String(body.ownerAccountId || '');
    if (!ownerAccountId) return json({ ok: false, error: 'invalid_request' }, 400);
    const { results } = await env.DB.prepare(
      `SELECT t.*, l.plan_tier AS planTier, l.modules_json AS modulesJson, l.status AS licenseStatus, l.expires_at AS licenseExpiresAt
       FROM tenants t LEFT JOIN licenses l ON l.tenant_id = t.id
       WHERE t.owner_account_id = ? ORDER BY t.created_at DESC`,
    )
      .bind(ownerAccountId)
      .all();
    return json({ ok: true, tenants: results ?? [] });
  }

  if (path === '/internal/provision/tenants/create') {
    const ownerAccountId = String(body.ownerAccountId || '');
    const name = String(body.name || '').trim();
    const vertical = String(body.vertical || 'cafe');
    const planTier = String(body.planTier || 'free');
    const modules = Array.isArray(body.modules) ? body.modules.map(String) : ['cafe-menu', 'inventory'];
    if (!ownerAccountId || !name) return json({ ok: false, error: 'invalid_request' }, 400);

    const conn = await getConnection(env, ownerAccountId, body.cfAccountId ? String(body.cfAccountId) : undefined);
    if (!conn) return json({ ok: false, error: 'cf_not_connected' }, 409);

    const tenantId = `tnt_${rand(12)}`;
    const slug = slugify(String(body.slug || name));
    const scriptName = `chth-${slug}-${rand(3).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`;
    const setupToken = generateSetupToken();
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO tenants (id, owner_account_id, cf_connection_id, cf_account_id, name, slug, vertical, city, country, script_name, custom_domain, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'provisioning', ?, ?)`,
    )
      .bind(
        tenantId,
        ownerAccountId,
        conn.id,
        conn.cf_account_id,
        name,
        slug,
        vertical,
        String(body.city || ''),
        String(body.country || ''),
        scriptName,
        body.customDomain ? String(body.customDomain).trim() : null,
        now,
        now,
      )
      .run();

    try {
      const cfClient = await clientForConnection(env, conn);
      const deployed = await deployTenantWorker(env, cfClient, {
        tenantId,
        ownerAccountId,
        cfAccountId: conn.cf_account_id,
        name,
        slug,
        vertical,
        city: String(body.city || ''),
        country: String(body.country || ''),
        scriptName,
        customDomain: body.customDomain ? String(body.customDomain).trim() : null,
        planTier,
        modules,
        setupToken,
        demoData: body.demoData !== false,
      });

      const doneAt = new Date().toISOString();
      await env.DB.batch([
        env.DB.prepare(
          `UPDATE tenants SET d1_database_id = ?, kv_namespace_id = ?, r2_bucket_name = ?, r2_enabled = ?, url = ?, desk_url = ?, admin_url = ?, deployed_version = ?, status = 'live', last_error = NULL, updated_at = ? WHERE id = ?`,
        ).bind(
          deployed.d1DatabaseId,
          deployed.kvNamespaceId,
          deployed.r2BucketName,
          deployed.r2Enabled ? 1 : 0,
          deployed.url,
          deployed.deskUrl,
          deployed.adminUrl,
          deployed.deployedVersion,
          doneAt,
          tenantId,
        ),
        env.DB.prepare(
          `INSERT INTO tenant_deployments (id, tenant_id, release_version, action, status, detail_json, started_at, finished_at) VALUES (?, ?, ?, 'create', 'succeeded', ?, ?, ?)`,
        ).bind(`dep_${rand(10)}`, tenantId, deployed.deployedVersion, JSON.stringify({ r2Warning: deployed.r2Warning }), now, doneAt),
      ]);
      await writeAudit(env, ownerAccountId, tenantId, 'tenant.create', { scriptName, vertical, modules, r2Enabled: deployed.r2Enabled });
      return json({ ok: true, ...deployed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await env.DB.prepare("UPDATE tenants SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?")
        .bind(msg.slice(0, 500), new Date().toISOString(), tenantId)
        .run();
      return json({ ok: false, tenantId, error: msg }, 502);
    }
  }

  if (path === '/internal/provision/tenants/push-license') {
    const ownerAccountId = String(body.ownerAccountId || '');
    const tenantId = String(body.tenantId || '');
    const planTier = String(body.planTier || 'pro');
    const modules = Array.isArray(body.modules) ? body.modules.map(String) : [];
    const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ? AND owner_account_id = ?')
      .bind(tenantId, ownerAccountId)
      .first<Record<string, any>>();
    if (!tenant) return json({ ok: false, error: 'tenant_not_found' }, 404);
    const conn = await getConnection(env, ownerAccountId, tenant.cf_account_id);
    if (!conn) return json({ ok: false, error: 'cf_not_connected' }, 409);

    const client = await clientForConnection(env, conn);
    const issued = await pushTenantLicenseSecret(
      env,
      client,
      {
        id: tenant.id,
        owner_account_id: tenant.owner_account_id,
        cf_account_id: tenant.cf_account_id,
        script_name: tenant.script_name,
        vertical: tenant.vertical,
      },
      planTier,
      modules,
    );
    await writeAudit(env, ownerAccountId, tenantId, 'tenant.push_license', { planTier, modules });
    return json({ ok: true, ...issued });
  }

  if (path === '/internal/provision/tenants/attach-domain') {
    const ownerAccountId = String(body.ownerAccountId || '');
    const tenantId = String(body.tenantId || '');
    const hostname = String(body.customDomain || '').trim().toLowerCase();
    if (!hostname) return json({ ok: false, error: 'invalid_domain' }, 400);
    const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ? AND owner_account_id = ?')
      .bind(tenantId, ownerAccountId)
      .first<Record<string, any>>();
    if (!tenant) return json({ ok: false, error: 'tenant_not_found' }, 404);
    const conn = await getConnection(env, ownerAccountId, tenant.cf_account_id);
    if (!conn) return json({ ok: false, error: 'cf_not_connected' }, 409);

    const client = await clientForConnection(env, conn);
    await client.attachSingleCustomDomain(tenant.cf_account_id, tenant.script_name, hostname);
    const url = `https://${hostname}`;
    await env.DB.prepare(
      'UPDATE tenants SET custom_domain = ?, url = ?, desk_url = ?, admin_url = ?, updated_at = ? WHERE id = ?',
    )
      .bind(hostname, url, `${url}/desk`, `${url}/admin`, new Date().toISOString(), tenantId)
      .run();
    await writeAudit(env, ownerAccountId, tenantId, 'tenant.attach_domain', { hostname });
    return json({ ok: true, url, deskUrl: `${url}/desk`, adminUrl: `${url}/admin` });
  }

  if (path === '/internal/provision/tenants/delete') {
    const ownerAccountId = String(body.ownerAccountId || '');
    const tenantId = String(body.tenantId || '');
    const deleteCloudflare = body.deleteCloudflare === true;
    const tenant = await env.DB.prepare('SELECT * FROM tenants WHERE id = ? AND owner_account_id = ?')
      .bind(tenantId, ownerAccountId)
      .first<Record<string, any>>();
    if (!tenant) return json({ ok: false, error: 'tenant_not_found' }, 404);

    if (deleteCloudflare) {
      const conn = await getConnection(env, ownerAccountId, tenant.cf_account_id);
      if (conn) {
        const client = await clientForConnection(env, conn);
        await client.deleteTenantResources(tenant.cf_account_id, {
          scriptName: tenant.script_name,
          d1DatabaseId: tenant.d1_database_id,
          kvNamespaceId: tenant.kv_namespace_id,
          r2BucketName: tenant.r2_bucket_name,
        });
      }
    }
    await env.DB.prepare('DELETE FROM tenants WHERE id = ?').bind(tenantId).run();
    await writeAudit(env, ownerAccountId, tenantId, 'tenant.delete', { deleteCloudflare });
    return json({ ok: true });
  }

  return json({ ok: false, error: 'not_found' }, 404);
}
