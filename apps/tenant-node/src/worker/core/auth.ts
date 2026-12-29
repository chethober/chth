import type { Context, Hono, MiddlewareHandler } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import { createTenantSso, hashPassword, safeEqual, verifyPassword } from '@chth/auth-sdk';
import type { TenantBindings, TenantEnv, WorkspaceSurface } from '../env.ts';
import { ensureTenantSeeds, normalizeTenantVertical } from './db.ts';

const MIN_PASSWORD = 10;
const SESSION_HOURS = 12;

async function ensureSessionSecret(env: TenantBindings): Promise<string> {
  if (env.SESSION_SECRET && env.SESSION_SECRET.length >= 16) return env.SESSION_SECRET;
  const cached = await env.KV.get('tenant:session_secret');
  if (cached) return cached;
  const generated = crypto.randomUUID() + crypto.randomUUID();
  await env.KV.put('tenant:session_secret', generated);
  return generated;
}

export function cookieDomainFor(urlStr: string): string | undefined {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === 'chth.app' ||
      host.endsWith('.chth.app') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host.endsWith('.workers.dev')
    ) {
      return undefined;
    }
    const bare = host.replace(/^(admin|daily|desk|www)\./, '');
    return bare.includes('.') ? `.${bare}` : undefined;
  } catch {
    return undefined;
  }
}

export function detectSurface(c: Context<TenantEnv>): WorkspaceSurface {
  const header = c.req.header('X-CHTH-Surface');
  if (header === 'admin') return 'admin';
  if (header === 'desk' || header === 'daily') return 'desk';

  try {
    const reqUrl = new URL(c.req.url);
    const host = reqUrl.hostname.toLowerCase();
    if (host.startsWith('admin.')) return 'admin';
    if (host.startsWith('daily.') || host.startsWith('desk.')) return 'desk';
    const p = reqUrl.pathname;
    if (p.startsWith('/admin')) return 'admin';
    if (p.startsWith('/daily') || p.startsWith('/desk') || p.startsWith('/panel')) return 'desk';
  } catch { /* ignore */ }

  const referer = c.req.header('Referer');
  if (referer) {
    try {
      const ref = new URL(referer);
      const rHost = ref.hostname.toLowerCase();
      if (rHost.startsWith('admin.')) return 'admin';
      if (rHost.startsWith('daily.') || rHost.startsWith('desk.')) return 'desk';
      const p = ref.pathname;
      if (p.startsWith('/admin')) return 'admin';
      if (p.startsWith('/daily') || p.startsWith('/desk') || p.startsWith('/panel')) return 'desk';
    } catch { /* ignore */ }
  }
  return 'public';
}

async function storedHash(db: D1Database, workspace: 'admin' | 'desk'): Promise<string | null> {
  const row = await db
    .prepare('SELECT password_hash FROM workspace_credentials WHERE workspace = ?')
    .bind(workspace)
    .first<{ password_hash: string }>();
  return row?.password_hash ?? null;
}

export async function isSetupRequired(env: TenantBindings): Promise<boolean> {
  if (env.ADMIN_PASSWORD && env.DESK_PASSWORD) return false;
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM workspace_credentials').first<{ n: number }>();
  return !row || row.n < 2;
}

async function throttled(c: Context<TenantEnv>, action: string, scope: string) {
  const key = `throttle:${action}:${scope}:${c.req.header('CF-Connecting-IP') || 'local'}`;
  const attempts = Number((await c.env.KV.get(key)) || 0);
  return {
    blocked: attempts >= 10,
    fail: () => c.env.KV.put(key, String(attempts + 1), { expirationTtl: 900 }),
    clear: () => c.env.KV.delete(key),
  };
}

export async function startWorkspaceSession(c: Context<TenantEnv>, workspace: 'admin' | 'desk', actorId: string = workspace) {
  const secret = await ensureSessionSecret(c.env);
  const sessionId = crypto.randomUUID();
  const expires = String(Date.now() + SESSION_HOURS * 3600_000);
  await c.env.KV.put(`session:${workspace}:${sessionId}`, `${expires}:${actorId}`, {
    expirationTtl: SESSION_HOURS * 3600,
  });
  await setSignedCookie(c, `chth_${workspace}_session`, `${sessionId}:${expires}`, secret, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Strict',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  });
}

export function canAccessAdmin(role?: string | null, surfaces: string[] = []): boolean {
  return surfaces.includes('admin') || role === 'owner' || role === 'admin';
}

export function canAccessDaily(role?: string | null, surfaces: string[] = []): boolean {
  return (
    surfaces.includes('daily') ||
    surfaces.includes('desk') ||
    surfaces.includes('admin') ||
    role === 'owner' ||
    role === 'admin' ||
    role === 'manager' ||
    role === 'staff'
  );
}

async function readWorkspaceCookie(
  c: Context<TenantEnv>,
  secret: string,
  workspace: 'admin' | 'desk',
): Promise<string | null> {
  const cookie = await getSignedCookie(c, secret, `chth_${workspace}_session`);
  if (typeof cookie !== 'string') return null;
  const [sessionId, expires] = cookie.split(':');
  if (!sessionId || !expires || Number(expires) <= Date.now()) return null;
  const stored = await c.env.KV.get(`session:${workspace}:${sessionId}`);
  if (!stored || !stored.startsWith(`${expires}:`)) return null;
  return stored.slice(expires.length + 1);
}

export const authContextMiddleware: MiddlewareHandler<TenantEnv> = async (c, next) => {
  const surface = detectSurface(c);
  c.set('surface', surface);
  c.set('authed', false);

  const secret = await ensureSessionSecret(c.env);

  // 1. Check unified chth.id cross-subdomain session first
  const unified = await getSignedCookie(c, secret, 'chth_unified_session');
  if (typeof unified === 'string') {
    const [chthUserId, expires] = unified.split(':');
    if (chthUserId && expires && Number(expires) > Date.now()) {
      const isOwner = Boolean(c.env.TENANT_OWNER_ID && chthUserId === c.env.TENANT_OWNER_ID);
      const user = await c.env.DB.prepare(
        'SELECT role, surfaces_json, permissions_json FROM tenant_users WHERE chth_user_id = ?',
      )
        .bind(chthUserId)
        .first<{ role: string; surfaces_json: string; permissions_json: string }>()
        .catch(() => null);

      const role = (isOwner ? 'owner' : user?.role || 'customer') as TenantEnv['Variables']['role'];
      const surfaces: string[] = isOwner
        ? ['public', 'daily', 'admin']
        : (() => { try { return JSON.parse(user?.surfaces_json || '["public"]'); } catch { return ['public']; } })();
      const permissions: string[] = isOwner
        ? ['*']
        : (() => { try { return JSON.parse(user?.permissions_json || '[]'); } catch { return []; } })();

      const adminAccess = canAccessAdmin(role, surfaces);
      const dailyAccess = canAccessDaily(role, surfaces);

      c.set('chthUserId', chthUserId);
      c.set('role', role);
      c.set('permissions', permissions);
      c.set('surfaces', surfaces);
      c.set('surfaceAccess', { daily: dailyAccess, admin: adminAccess });

      const allowedForSurface =
        surface === 'public' ||
        (surface === 'admin' && adminAccess) ||
        (surface === 'desk' && dailyAccess);

      if (allowedForSurface) {
        c.set('authed', true);
        c.set('actorId', chthUserId);
      }
    }
  }

  // 2. Fallback to surface-specific password / PIN session
  if (!c.get('authed') && (surface === 'admin' || surface === 'desk')) {
    const actor = await readWorkspaceCookie(c, secret, surface);
    if (actor) {
      c.set('authed', true);
      c.set('actorId', actor);
      c.set('role', surface === 'admin' ? 'admin' : 'staff');
      c.set('permissions', surface === 'admin' ? ['*'] : ['daily:*']);
      c.set('surfaces', surface === 'admin' ? ['public', 'admin'] : ['public', 'daily']);
      c.set('surfaceAccess', { daily: surface === 'desk', admin: surface === 'admin' });
    }
  } else if (!c.get('authed') && surface === 'public') {
    const [adminActor, deskActor] = await Promise.all([
      readWorkspaceCookie(c, secret, 'admin'),
      readWorkspaceCookie(c, secret, 'desk'),
    ]);
    if (adminActor || deskActor) {
      c.set('authed', true);
      c.set('actorId', adminActor || deskActor!);
      c.set('role', adminActor ? 'admin' : 'staff');
      c.set('permissions', adminActor ? ['*'] : ['daily:*']);
      c.set('surfaces', ['public', ...(deskActor ? ['daily'] : []), ...(adminActor ? ['admin'] : [])]);
      c.set('surfaceAccess', { daily: Boolean(deskActor), admin: Boolean(adminActor) });
    }
  }
  await next();
};

export function requireAuth(allowedSurfaces: WorkspaceSurface[] = ['admin', 'desk']): MiddlewareHandler<TenantEnv> {
  return async (c, next) => {
    if (!c.get('authed')) {
      return c.json({ success: false, message: 'Please sign in.' }, 401);
    }
    const surface = c.get('surface');
    if (!allowedSurfaces.includes(surface)) {
      return c.json({ success: false, message: `This action requires one of: ${allowedSurfaces.join(', ')}.` }, 403);
    }
    await next();
  };
}

export function registerAuthRoutes(app: Hono<TenantEnv>) {
  app.get('/api/auth/session', async (c) => {
    const setupRequired = await isSetupRequired(c.env);
    const authenticated = c.get('authed') === true;
    return c.json({
      authenticated,
      surface: c.get('surface'),
      actorId: c.get('actorId') ?? null,
      chthUserId: c.get('chthUserId') ?? null,
      role: c.get('role') ?? null,
      permissions: c.get('permissions') ?? [],
      surfaces: c.get('surfaces') ?? [],
      access: authenticated ? (c.get('surfaceAccess') ?? { daily: false, admin: false }) : { daily: false, admin: false },
      setupRequired,
    });
  });

  app.post('/api/auth/setup', async (c) => {
    if (!(await isSetupRequired(c.env))) {
      return c.json({ success: false, message: 'Setup is already complete. Sign in instead.' }, 409);
    }
    const body = (await c.req.json()) as {
      token?: string;
      businessName?: string;
      adminPassword?: string;
      deskPassword?: string;
    };
    if (c.env.SETUP_TOKEN) {
      const limit = await throttled(c, 'setup', 'admin');
      if (limit.blocked) return c.json({ success: false, message: 'Too many attempts.' }, 429);
      if (typeof body.token !== 'string' || !(await safeEqual(body.token.trim(), c.env.SETUP_TOKEN))) {
        await limit.fail();
        return c.json({ success: false, message: 'Invalid setup token.' }, 401);
      }
      await limit.clear();
    }

    const adminPw = String(body.adminPassword || '');
    const deskPw = String(body.deskPassword || '');
    if (adminPw.length < MIN_PASSWORD || deskPw.length < MIN_PASSWORD) {
      return c.json({ success: false, message: `Passwords must be at least ${MIN_PASSWORD} characters.` }, 400);
    }
    if (adminPw === deskPw) {
      return c.json({ success: false, message: 'Admin and Desk passwords must differ.' }, 400);
    }

    const now = new Date().toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO workspace_credentials (workspace, password_hash, updated_at) VALUES (?, ?, ?)')
        .bind('admin', await hashPassword(adminPw), now),
      c.env.DB.prepare('INSERT INTO workspace_credentials (workspace, password_hash, updated_at) VALUES (?, ?, ?)')
        .bind('desk', await hashPassword(deskPw), now),
    ]);

    await ensureTenantSeeds(c.env.DB, c.env);

    if (body.businessName?.trim()) {
      await c.env.DB.prepare(
        `INSERT INTO business_settings (id, business_name, vertical, currency, updated_at)
         VALUES ('business_config', ?, ?, 'IRT', ?)
         ON CONFLICT(id) DO UPDATE SET business_name = excluded.business_name, updated_at = excluded.updated_at`,
      )
        .bind(body.businessName.trim().slice(0, 120), normalizeTenantVertical(c.env.TENANT_VERTICAL), now)
        .run();
    }

    await startWorkspaceSession(c, 'admin', 'owner');
    return c.json({ success: true });
  });

  app.post('/api/auth/login', async (c) => {
    const body = (await c.req.json()) as { password?: string; workspace?: 'admin' | 'desk' };
    const workspace: 'admin' | 'desk' = body.workspace === 'desk' ? 'desk' : c.get('surface') === 'desk' ? 'desk' : 'admin';
    const limit = await throttled(c, 'login', workspace);
    if (limit.blocked) return c.json({ success: false, message: 'Too many attempts. Try again later.' }, 429);

    const password = String(body.password || '');
    const envSecret = workspace === 'desk' ? c.env.DESK_PASSWORD : c.env.ADMIN_PASSWORD;
    let valid = false;

    if (envSecret) {
      valid = await safeEqual(password, envSecret);
    } else {
      const hash = await storedHash(c.env.DB, workspace);
      if (!hash) {
        return c.json({ success: false, setupRequired: true, message: 'Finish setup in /admin first.' }, 409);
      }
      valid = await verifyPassword(password, hash);
    }

    if (!valid) {
      await limit.fail();
      return c.json({ success: false, message: 'Incorrect password.' }, 401);
    }
    await limit.clear();
    await startWorkspaceSession(c, workspace, workspace);
    return c.json({ success: true, workspace });
  });

  app.post('/api/auth/pin', async (c) => {
    const body = (await c.req.json()) as { pin?: string };
    const pin = String(body.pin || '').trim();
    if (!pin) return c.json({ success: false, message: 'PIN required.' }, 400);
    const staff = await c.env.DB.prepare("SELECT id, name, role, role_scope FROM staff WHERE pin = ? AND status = 'active'")
      .bind(pin)
      .first<{ id: string; name: string; role: string; role_scope: 'admin' | 'desk' }>();
    if (!staff) return c.json({ success: false, message: 'Invalid staff PIN.' }, 401);
    await startWorkspaceSession(c, 'desk', staff.id);
    return c.json({ success: true, staff });
  });

  app.post('/api/auth/logout', async (c) => {
    const secret = await ensureSessionSecret(c.env);
    for (const workspace of ['admin', 'desk'] as const) {
      const cookie = await getSignedCookie(c, secret, `chth_${workspace}_session`);
      if (typeof cookie === 'string') {
        await c.env.KV.delete(`session:${workspace}:${cookie.split(':')[0]}`);
      }
      deleteCookie(c, `chth_${workspace}_session`, { path: '/' });
    }
    deleteCookie(c, 'chth_unified_session', { path: '/', domain: cookieDomainFor(c.req.url) });
    return c.json({ success: true });
  });

  // Unified CHTH ID SSO across public, daily, and admin surfaces
  app.get('/api/auth/chth/start', async (c) => {
    const origin = new URL(c.req.url).origin;
    const invite = String(c.req.query('invite') || '').trim();
    const next = String(c.req.query('next') || '/').trim();
    const clientId = c.env.TENANT_ID ? `tenant_cloud:${c.env.TENANT_ID}` : `tenant_origin:${origin}`;
    const sso = createTenantSso({ clientId, idOrigin: c.env.CHTH_ID_ORIGIN });
    const flow = await sso.start(`${origin}/api/auth/chth/callback`, {
      scope: ['profile', 'email', 'phone'],
    });
    const secret = await ensureSessionSecret(c.env);
    await setSignedCookie(
      c,
      'chth_customer_flow',
      JSON.stringify({ state: flow.state, verifier: flow.verifier, nonce: flow.nonce, invite, next }),
      secret,
      { httpOnly: true, secure: origin.startsWith('https:'), sameSite: 'Lax', path: '/', maxAge: 600 },
    );
    return c.redirect(flow.authorizeUrl, 302);
  });

  app.get('/api/auth/chth/callback', async (c) => {
    const secret = await ensureSessionSecret(c.env);
    const raw = await getSignedCookie(c, secret, 'chth_customer_flow');
    deleteCookie(c, 'chth_customer_flow', { path: '/' });
    if (typeof raw !== 'string') return c.text('Missing login state', 400);
    const flow = JSON.parse(raw) as { state: string; verifier: string; nonce: string; invite?: string; next?: string };
    const code = c.req.query('code');
    const state = c.req.query('state');
    if (!code || state !== flow.state) return c.text('Invalid OAuth callback', 400);

    const origin = new URL(c.req.url).origin;
    const clientId = c.env.TENANT_ID ? `tenant_cloud:${c.env.TENANT_ID}` : `tenant_origin:${origin}`;
    const sso = createTenantSso({ clientId, idOrigin: c.env.CHTH_ID_ORIGIN });
    const { claims } = await sso.exchangeAndVerify({
      code,
      codeVerifier: flow.verifier,
      redirectUri: `${origin}/api/auth/chth/callback`,
      audience: origin,
      nonce: flow.nonce,
    });

    const chthUserId = String(claims.sub);
    const name = String(claims.name || 'User').slice(0, 100);
    const email = String(claims.email || '');
    const avatarUrl = String(claims.picture || '');
    const phone = claims.phone ? String(claims.phone) : `chth:${chthUserId}`;
    const now = new Date().toISOString();

    let customer = await c.env.DB.prepare('SELECT customer_id FROM customer_chth WHERE chth_user_id = ?')
      .bind(chthUserId)
      .first<{ customer_id: string }>();

    if (!customer) {
      const custId = `cust_${crypto.randomUUID()}`;
      await c.env.DB.batch([
        c.env.DB.prepare('INSERT OR IGNORE INTO customers (id, name, phone, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(custId, name, phone, email, now, now),
        c.env.DB.prepare('INSERT INTO customer_chth (chth_user_id, customer_id, name, avatar_url, telegram_linked, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(chthUserId, custId, name, avatarUrl, claims.telegram_linked ? 1 : 0, now, now),
      ]);
      customer = { customer_id: custId };
    }

    // Determine RBAC role & permissions (Owner auto-admin, Invite link, or existing user)
    const isOwner = Boolean(c.env.TENANT_OWNER_ID && chthUserId === c.env.TENANT_OWNER_ID);
    const existingUser = await c.env.DB.prepare('SELECT role, surfaces_json, permissions_json FROM tenant_users WHERE chth_user_id = ?')
      .bind(chthUserId)
      .first<{ role: string; surfaces_json: string; permissions_json: string }>()
      .catch(() => null);

    let role = isOwner ? 'owner' : existingUser?.role || 'customer';
    let surfacesJson = isOwner ? '["public","daily","admin"]' : existingUser?.surfaces_json || '["public"]';
    let permissionsJson = isOwner ? '["*"]' : existingUser?.permissions_json || '[]';

    if (!isOwner && flow.invite) {
      const inv = await c.env.DB.prepare(
        'SELECT role, surfaces_json, permissions_json, expires_at, used_by FROM tenant_invites WHERE token = ?',
      )
        .bind(flow.invite)
        .first<{ role: string; surfaces_json: string; permissions_json: string; expires_at: string; used_by: string | null }>()
        .catch(() => null);
      if (inv && !inv.used_by && new Date(inv.expires_at).getTime() > Date.now()) {
        role = inv.role;
        surfacesJson = inv.surfaces_json;
        permissionsJson = inv.permissions_json;
        await c.env.DB.prepare('UPDATE tenant_invites SET used_by = ? WHERE token = ?').bind(chthUserId, flow.invite).run();
      }
    }

    await c.env.DB.prepare(
      `INSERT INTO tenant_users (chth_user_id, name, email, avatar_url, role, surfaces_json, permissions_json, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(chth_user_id) DO UPDATE SET
         name = excluded.name, email = excluded.email, avatar_url = excluded.avatar_url,
         role = excluded.role, surfaces_json = excluded.surfaces_json, permissions_json = excluded.permissions_json,
         last_seen_at = excluded.last_seen_at`,
    )
      .bind(chthUserId, name, email, avatarUrl, role, surfacesJson, permissionsJson, now, now)
      .run();

    const domain = cookieDomainFor(c.req.url);
    const unifiedExp = String(Date.now() + 30 * 86400_000);
    await setSignedCookie(c, 'chth_unified_session', `${chthUserId}:${unifiedExp}`, secret, {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Lax',
      path: '/',
      ...(domain ? { domain } : {}),
      maxAge: 30 * 86400,
    });
    await setSignedCookie(c, 'chth_customer_session', customer.customer_id, secret, {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Lax',
      path: '/',
      ...(domain ? { domain } : {}),
      maxAge: 30 * 86400,
    });

    const redirectTo = flow.next && flow.next.startsWith('/') ? flow.next : '/';
    return c.redirect(redirectTo, 302);
  });

  // RBAC Management (Admin / Owner)
  app.get('/api/auth/users', requireAuth(['admin']), async (c) => {
    const { results } = await c.env.DB.prepare(
      'SELECT chth_user_id, name, email, avatar_url, role, surfaces_json, permissions_json, (staff_pin_hash != \'\') AS pin_set, created_at, last_seen_at FROM tenant_users ORDER BY last_seen_at DESC',
    ).all();
    return c.json({ data: results ?? [] });
  });

  app.put('/api/auth/users/:chthUserId', requireAuth(['admin']), async (c) => {
    const targetId = c.req.param('chthUserId');
    const body = (await c.req.json()) as {
      role?: string;
      surfaces?: string[];
      permissions?: string[];
      staff_pin?: string;
    };
    const role = ['owner', 'admin', 'manager', 'staff', 'customer'].includes(String(body.role)) ? String(body.role) : 'staff';
    const surfaces = Array.isArray(body.surfaces) ? body.surfaces : ['public', 'daily'];
    const permissions = Array.isArray(body.permissions) ? body.permissions : [];
    const pinHash = body.staff_pin && body.staff_pin.length >= 4 ? await hashPassword(body.staff_pin) : null;

    if (pinHash) {
      await c.env.DB.prepare(
        'UPDATE tenant_users SET role = ?, surfaces_json = ?, permissions_json = ?, staff_pin_hash = ?, last_seen_at = ? WHERE chth_user_id = ?',
      )
        .bind(role, JSON.stringify(surfaces), JSON.stringify(permissions), pinHash, new Date().toISOString(), targetId)
        .run();
    } else {
      await c.env.DB.prepare(
        'UPDATE tenant_users SET role = ?, surfaces_json = ?, permissions_json = ?, last_seen_at = ? WHERE chth_user_id = ?',
      )
        .bind(role, JSON.stringify(surfaces), JSON.stringify(permissions), new Date().toISOString(), targetId)
        .run();
    }
    return c.json({ success: true });
  });

  app.get('/api/auth/invites', requireAuth(['admin']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM tenant_invites ORDER BY created_at DESC LIMIT 50').all();
    return c.json({ data: results ?? [] });
  });

  app.post('/api/auth/invites', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as { role?: string; surfaces?: string[]; permissions?: string[] };
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 7 * 86400_000).toISOString();
    await c.env.DB.prepare(
      'INSERT INTO tenant_invites (token, role, surfaces_json, permissions_json, created_by, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        token,
        ['admin', 'manager', 'staff'].includes(String(body.role)) ? String(body.role) : 'staff',
        JSON.stringify(Array.isArray(body.surfaces) ? body.surfaces : ['public', 'daily']),
        JSON.stringify(Array.isArray(body.permissions) ? body.permissions : ['cafe', 'gym', 'book', 'store', 'orders', 'crm']),
        c.get('actorId') || 'admin',
        expiresAt,
        now.toISOString(),
      )
      .run();
    return c.json({ success: true, token, inviteUrl: `${new URL(c.req.url).origin}/api/auth/chth/start?invite=${token}` }, 201);
  });

  // Quick-switch Staff PIN on shared Daily POS tablets
  app.post('/api/auth/staff-pin', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as { chth_user_id?: string; pin?: string };
    if (!body.chth_user_id || !body.pin) return c.json({ success: false, message: 'chth_user_id and pin required.' }, 400);
    const row = await c.env.DB.prepare('SELECT staff_pin_hash, name, role, permissions_json FROM tenant_users WHERE chth_user_id = ?')
      .bind(body.chth_user_id)
      .first<{ staff_pin_hash: string; name: string; role: string; permissions_json: string }>();
    if (!row?.staff_pin_hash || !(await verifyPassword(body.pin, row.staff_pin_hash))) {
      return c.json({ success: false, message: 'Invalid staff PIN.' }, 401);
    }
    return c.json({ success: true, staff: { id: body.chth_user_id, name: row.name, role: row.role, permissions: JSON.parse(row.permissions_json || '[]') } });
  });
}
