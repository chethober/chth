import type { Context, Hono, MiddlewareHandler } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import { createTenantSso, hashPassword, safeEqual, verifyPassword } from '@chth/auth-sdk';
import type { TenantBindings, TenantEnv, WorkspaceSurface } from '../env.ts';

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

export function detectSurface(c: Context<TenantEnv>): WorkspaceSurface {
  const header = c.req.header('X-CHTH-Surface');
  if (header === 'admin' || header === 'desk') return header;
  const referer = c.req.header('Referer');
  if (referer) {
    try {
      const p = new URL(referer).pathname;
      if (p.startsWith('/admin')) return 'admin';
      if (p.startsWith('/desk') || p.startsWith('/panel')) return 'desk';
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

export const authContextMiddleware: MiddlewareHandler<TenantEnv> = async (c, next) => {
  const surface = detectSurface(c);
  c.set('surface', surface);
  c.set('authed', false);

  if (surface === 'admin' || surface === 'desk') {
    const secret = await ensureSessionSecret(c.env);
    const cookie = await getSignedCookie(c, secret, `chth_${surface}_session`);
    if (typeof cookie === 'string') {
      const [sessionId, expires] = cookie.split(':');
      if (sessionId && expires && Number(expires) > Date.now()) {
        const stored = await c.env.KV.get(`session:${surface}:${sessionId}`);
        if (stored && stored.startsWith(`${expires}:`)) {
          c.set('authed', true);
          c.set('actorId', stored.slice(expires.length + 1));
        }
      }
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
    return c.json({
      authenticated: c.get('authed') === true,
      surface: c.get('surface'),
      actorId: c.get('actorId') ?? null,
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

    if (body.businessName?.trim()) {
      await c.env.DB.prepare('UPDATE business_settings SET business_name = ?, updated_at = ? WHERE id = ?')
        .bind(body.businessName.trim().slice(0, 120), now, 'business_config')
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
    const surface = c.get('surface');
    if (surface === 'admin' || surface === 'desk') {
      const secret = await ensureSessionSecret(c.env);
      const cookie = await getSignedCookie(c, secret, `chth_${surface}_session`);
      if (typeof cookie === 'string') {
        await c.env.KV.delete(`session:${surface}:${cookie.split(':')[0]}`);
      }
      deleteCookie(c, `chth_${surface}_session`, { path: '/' });
    }
    return c.json({ success: true });
  });

  // Customer / Member CHTH ID SSO
  app.get('/api/auth/chth/start', async (c) => {
    const origin = new URL(c.req.url).origin;
    const clientId = c.env.TENANT_ID ? `tenant_cloud:${c.env.TENANT_ID}` : `tenant_origin:${origin}`;
    const sso = createTenantSso({ clientId, idOrigin: c.env.CHTH_ID_ORIGIN });
    const flow = await sso.start(`${origin}/api/auth/chth/callback`, {
      scope: ['profile', 'email', 'phone'],
    });
    const secret = await ensureSessionSecret(c.env);
    await setSignedCookie(
      c,
      'chth_customer_flow',
      JSON.stringify({ state: flow.state, verifier: flow.verifier, nonce: flow.nonce }),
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
    const flow = JSON.parse(raw) as { state: string; verifier: string; nonce: string };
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
    const name = String(claims.name || 'Customer').slice(0, 100);
    const phone = claims.phone ? String(claims.phone) : `chth:${chthUserId}`;
    const now = new Date().toISOString();
    let customer = await c.env.DB.prepare('SELECT customer_id FROM customer_chth WHERE chth_user_id = ?')
      .bind(chthUserId)
      .first<{ customer_id: string }>();

    if (!customer) {
      const custId = `cust_${crypto.randomUUID()}`;
      await c.env.DB.batch([
        c.env.DB.prepare('INSERT OR IGNORE INTO customers (id, name, phone, email, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(custId, name, phone, String(claims.email || ''), now, now),
        c.env.DB.prepare('INSERT INTO customer_chth (chth_user_id, customer_id, name, avatar_url, telegram_linked, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(chthUserId, custId, name, String(claims.picture || ''), claims.telegram_linked ? 1 : 0, now, now),
      ]);
      customer = { customer_id: custId };
    }

    await setSignedCookie(c, 'chth_customer_session', customer.customer_id, secret, {
      httpOnly: true,
      secure: origin.startsWith('https:'),
      sameSite: 'Lax',
      path: '/',
      maxAge: 30 * 86400,
    });
    return c.redirect('/', 302);
  });
}
