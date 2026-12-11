// ============================================================================
// "Connect an agent": create, list and revoke the grants people give their own AI agents
// (see src/mcp). These routes need the signed-in browser session. A grant token is never accepted
// here, so an agent cannot mint or revoke grants for itself.
// ============================================================================

import { Hono } from 'hono';
import { clampText } from '../lib/limits';
import { Env, User } from '../types';
import { requireAuth } from '../auth/session';
import { GrantStore, MAX_ACTIVE_GRANTS, toPublic, type GrantAccess } from '../mcp/grants';

const agentsRouter = new Hono<{ Bindings: Env; Variables: { user: User } }>();

agentsRouter.use('*', requireAuth);
agentsRouter.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});

const EXPIRY_DAYS = [30, 90, 365];

// GET /api/agents/grants -> the person's grants (never their tokens) and the endpoint to connect to
agentsRouter.get('/grants', async (c) => {
  const user = c.get('user');
  const grants = await new GrantStore(c.env.DB).listForUser(user.id);
  return c.json({ endpoint: new URL('/mcp', c.req.url).toString(), grants: grants.map((g) => toPublic(g)), max_active: MAX_ACTIVE_GRANTS });
});

// POST /api/agents/grants { name?, access: 'read' | 'write', expires_in_days?: 30 | 90 | 365 | null }
// -> the new grant and its token, which is shown this once
agentsRouter.post('/grants', async (c) => {
  const user = c.get('user');
  const body = await c.req.json<{ name?: unknown; access?: unknown; expires_in_days?: unknown }>().catch(() => ({} as { name?: unknown; access?: unknown; expires_in_days?: unknown }));

  const access: GrantAccess | null = body.access === 'read' || body.access === 'write' ? body.access : null;
  if (!access) return c.json({ error: 'invalid_access' }, 400);
  const days = body.expires_in_days === null || body.expires_in_days === undefined ? null : Number(body.expires_in_days);
  if (days !== null && !EXPIRY_DAYS.includes(days)) return c.json({ error: 'invalid_expiry' }, 400);
  const name = clampText(body.name, 60) || 'My agent';

  const store = new GrantStore(c.env.DB);
  if ((await store.countActive(user.id)) >= MAX_ACTIVE_GRANTS) return c.json({ error: 'too_many_grants', max_active: MAX_ACTIVE_GRANTS }, 409);

  const { grant, token } = await store.create(user.id, { name, access, expiresInDays: days });
  return c.json({ success: true, grant: toPublic(grant), token, endpoint: new URL('/mcp', c.req.url).toString() }, 201);
});

// DELETE /api/agents/grants/:id -> revoke a grant at once
agentsRouter.delete('/grants/:id', async (c) => {
  const user = c.get('user');
  const revoked = await new GrantStore(c.env.DB).revoke(user.id, c.req.param('id'));
  if (!revoked) return c.json({ error: 'not_found' }, 404);
  return c.json({ success: true });
});

export { agentsRouter };
