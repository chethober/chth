// ============================================================================
// Main Application Entrypoint for جسم و اندیشه (Jesm O Andishe)
// Cloudflare Workers + Hono Framework
// ============================================================================

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { secureHeaders } from 'hono/secure-headers';

import { Env, User } from './types';
import { authRouter } from './routes/auth';
import { exercisesRouter } from './routes/exercises';
import { routinesRouter } from './routes/routines';
import { workoutsRouter } from './routes/workouts';
import { analyticsRouter } from './routes/analytics';
import { profileRouter } from './routes/profile';
import { agentsRouter } from './routes/agents';
import { handleMcp } from './mcp/server';
import { delegateSession } from './auth/session';
import { pruneAudit } from './mcp/grants';
import { renderAppHtml } from './frontend/html';
import { renderPublicPrograms, renderProgramNotFound, escapeHtml } from './frontend/publicPrograms';
import { PRELOADED_WORKOUTS, getPresetById } from './data/preloadedWorkouts';
import { finishPage, resolveLocale } from './i18n';
import { sendDueReminders } from './reminders';
import { announcementResponse, getAnnouncement, statsResponse, track, trackRef, withBanner } from './hub';

const app = new Hono<{ Bindings: Env; Variables: { user?: User } }>();

/**
 * Sends a rendered page in the visitor's language (see src/i18n), remembering ?lang= choices,
 * with the banner set from the CHTH hub (cached for a minute at the edge).
 */
async function page(c: any, html: string, status: 200 | 404 = 200) {
  const { locale, setCookie } = resolveLocale(c.req.raw);
  if (setCookie) c.header('Set-Cookie', setCookie, { append: true });
  c.header('Content-Language', locale);
  c.header('Vary', 'Cookie, Accept-Language');
  trackRef(c, locale);
  const banner = await getAnnouncement(c.env?.KV_SESSIONS, 60);
  return c.html(withBanner(finishPage(html, locale), banner, locale), status);
}

// Global Middlewares
app.use('*', logger());
app.use('*', cors({
  origin: (origin) => origin || '*',
  credentials: true
}));
app.use('*', secureHeaders({
  // Framable by this site and the chth.wtf portfolio only (its desktop shows projects in a window)
  xFrameOptions: false,
  contentSecurityPolicy: {
    frameAncestors: ["'self'", 'https://chth.wtf', 'https://www.chth.wtf'],
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://cdn.tailwindcss.com", "https://unpkg.com", "https://cdn.jsdelivr.net"],
    styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    fontSrc: ["'self'", "https://fonts.gstatic.com"],
    imgSrc: ["'self'", "data:", "blob:", "https://*"],
    connectSrc: ["'self'", "https://*"]
  }
}));

// API Routes
app.route('/api/auth', authRouter);
app.route('/api/exercises', exercisesRouter);
app.route('/api/routines', routinesRouter);
app.route('/api/workouts', workoutsRouter);
app.route('/api/analytics', analyticsRouter);
app.route('/api/profile', profileRouter);
app.route('/api/agents', agentsRouter);

// MCP endpoint (Streamable HTTP) for people's own AI agents, authenticated by a grant token (src/mcp).
// Tool calls re-enter this app as the grant's owner, so they run the same handlers as the web app.
app.post('/mcp', (c) => handleMcp(c, async (userId, method, path, body) => {
  const request = delegateSession(new Request(new URL(path, c.req.url), {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  }), userId);
  let executionCtx: any;
  try { executionCtx = c.executionCtx; } catch { /* no execution context in tests */ }
  const res = await app.fetch(request, c.env, executionCtx);
  const text = await res.text();
  try { return { status: res.status, body: JSON.parse(text) }; } catch { return { status: res.status, body: { error: text.slice(0, 300) } }; }
}));
app.all('/mcp', (c) => {
  c.header('Allow', 'POST, OPTIONS');
  return c.json({ error: 'This MCP server speaks Streamable HTTP and answers POST requests only.' }, 405);
});

// Health check endpoint
app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    app: c.env.APP_NAME || 'جسم و اندیشه',
    time: new Date().toISOString()
  });
});

// Public, rendered program pages for sharing and search discovery.
app.get('/programs', c => page(c, renderPublicPrograms(new URL(c.req.url).origin)));
app.get('/programs/:id', c => {
  const preset = getPresetById(c.req.param('id'));
  if (!preset) return page(c, renderProgramNotFound(new URL(c.req.url).origin), 404);
  return page(c, renderPublicPrograms(new URL(c.req.url).origin, preset));
});
app.get('/sitemap.xml', c => {
  const origin = escapeHtml(new URL(c.req.url).origin);
  c.header('Content-Type', 'application/xml; charset=utf-8');
  return c.body('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + ['', '/programs', ...PRELOADED_WORKOUTS.map(p => '/programs/' + p.id)].map(path => '<url><loc>' + origin + path + '</loc></url>').join('') + '</urlset>');
});
app.get('/robots.txt', c => c.text('User-agent: *\nDisallow: /api/\nSitemap: ' + new URL(c.req.url).origin + '/sitemap.xml\n'));

// Serve Single Page Application Frontend
app.get('/', (c) => page(c, renderAppHtml()));

// Stats for the CHTH hub (signed requests only; see src/hub.ts).
app.get('/internal/stats', (c) => statsResponse(c));
app.post('/internal/announcement', (c) => announcementResponse(c));

// Global Error Handler
app.onError((err, c) => {
  console.error('Unhandled Server Error:', err);
  track(c, 'error', { where: c.req.routePath || c.req.path, message: String(err?.message ?? err).slice(0, 300) });
  return c.json({
    error: 'خطای سرور رخ داد. لطفا مجددا تلاش کنید.',
    message: err.message
  }, 500);
});

// 404 Handler - Fallback to SPA for frontend routes or JSON error for API
app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ error: 'مسیر API مورد نظر یافت نشد' }, 404);
  }
  return page(c, renderAppHtml());
});

export default Object.assign(app, {
  // Cron trigger (wrangler.jsonc): the daily workout reminders, sent through CHTH ID
  scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(sendDueReminders(env).then((r) => { if (r.due) console.log('Workout reminders', r); }));
    ctx.waitUntil(pruneAudit(env.DB).catch((err) => console.error('MCP audit prune failed:', err?.message)));
  }
});
