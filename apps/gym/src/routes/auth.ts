// ============================================================================
// Auth Routes for جسم و اندیشه
// Sign-in is CHTH ID (id.chth.wtf): Google and Telegram through one account. The gym keeps its
// own revocable session cookie once CHTH ID has vouched for the person.
// ============================================================================

import { Hono } from 'hono';
import { Env, User } from '../types';
import { Database } from '../db/queries';
import { createSession, destroySession, getSession } from '../auth/session';
import { authErrorText, clearLoginCookie, idConfigured, redeemCode, startLogin, verifierFor } from '../auth/chth';
import { publicUser } from '../lib/identity';
import { resolveLocale } from '../i18n';
import { refFromCookie, track } from '../hub';

const authRouter = new Hono<{ Bindings: Env; Variables: { user?: User } }>();

const failTo = (c: any, code: string, clearCookie = false) => {
  if (clearCookie) c.header('Set-Cookie', clearLoginCookie(c.req.url), { append: true });
  return c.redirect('/?auth_error=' + encodeURIComponent(authErrorText(resolveLocale(c.req.raw).locale, code)));
};

// GET /api/auth/login -> CHTH ID sign-in page (Google or Telegram). ?prompt=login asks for another account.
authRouter.get('/login', async (c) => {
  if (!idConfigured(c.env)) {
    console.error('SOURCE_SECRET_GYM is not set: CHTH ID sign-in is unavailable');
    return failTo(c, 'oauth_failed');
  }
  const { locale } = resolveLocale(c.req.raw);
  const { url, cookie } = await startLogin(c.env, c.req.url, { locale, forceLogin: c.req.query('prompt') === 'login' });
  c.header('Set-Cookie', cookie);
  c.header('Cache-Control', 'no-store');
  return c.redirect(url);
});

// GET /api/auth/google -> the old sign-in link (bookmarks, installed apps) now leads to CHTH ID
authRouter.get('/google', (c) => c.redirect('/api/auth/login'));

// GET /api/auth/chth/callback -> CHTH ID redirects back here with a one-time code
authRouter.get('/chth/callback', async (c) => {
  const code = c.req.query('code');
  const error = c.req.query('error');
  const verifier = verifierFor(c.req.header('Cookie'), c.req.query('state'));

  if (error) return failTo(c, error === 'access_denied' ? 'access_denied' : 'oauth_failed', true);
  if (!code || !verifier) return failTo(c, 'oauth_failed', true);

  let account;
  try {
    account = await redeemCode(c.env, code, verifier, c.req.url);
  } catch (err) {
    console.error('CHTH ID code exchange failed:', (err as Error)?.message);
    return failTo(c, 'oauth_failed', true);
  }

  const db = new Database(c.env.DB);
  const { user, created } = await db.upsertChthUser(account);
  if (created) {
    // A campaign or CHTH link the visitor came from in the last 30 days, for the hub's funnel.
    const ref = refFromCookie(c.req.header('Cookie'));
    track(c, 'signup', ref ? { ref } : {}, user.id);
  }

  await createSession(c, user);
  c.header('Set-Cookie', clearLoginCookie(c.req.url), { append: true });
  c.header('Cache-Control', 'no-store');
  return c.redirect('/?auth=success');
});

// POST /api/auth/logout -> Log out current user
authRouter.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ success: true, message: 'با موفقیت خارج شدید.' });
});

// GET /api/auth/me -> Current logged in user info
authRouter.get('/me', async (c) => {
  const session = await getSession(c);
  if (!session) {
    return c.json({ authenticated: false, user: null });
  }

  const db = new Database(c.env.DB);
  const user = await db.getUserById(session.userId);
  if (!user) {
    await destroySession(c);
    return c.json({ authenticated: false, user: null });
  }

  return c.json({
    authenticated: true,
    user: publicUser(user)
  });
});

export { authRouter };
