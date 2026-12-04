import { Hono, type Context } from 'hono';
import { getSignedCookie, setSignedCookie, deleteCookie } from 'hono/cookie';
import { getOpeningStatus } from './utils/openingHours';
import { store } from './db/store';
import { ensureFeatureTables, dataVersion, bumpDataVersion, publicSettings, trackingToken, registerOperations } from './services/operations';
import { parseAppearance } from './utils/appearance';
import {
  sendTelegramNotification,
  formatSaleMessage,
  formatShiftMessage,
  formatTaskMessage,
  formatStockAlertMessage,
  type FormatContext
} from './services/telegram';
import { registerTelegramBot, runScheduledTelegram, sendDailyReport } from './services/telegramBot';
import { registerCustomers } from './services/customers';
import { registerEvents } from './services/events';
import { registerStockCategories } from './services/stockCategories';
import { activePromotions, registerPromotions } from './services/promotions';
import { announceOrderStatus, announceWaitlistRestock, memberFromSession, registerChthLogin } from './services/chthLogin';
import { adminAgentAuth, registerMcp } from './services/mcp';
import { redemptionStatement, registerLoyalty, syncOrderLoyalty } from './services/loyalty';
import { registerPurchasing } from './services/purchasing';
import { availablePickupSlots, registerPickup } from './services/pickup';
import { normalizePhone } from './services/customers';
import { bestPromotion, promotionLineDiscount, type Promotion } from './utils/promotions';
import { parseLoyalty } from './utils/loyalty';
import { parsePickupSlots } from './utils/pickupSlots';
import { login, registerCredentials, setupRequired, withSessionSecret } from './services/credentials';
import { ensureBaseSchema } from './services/baseSchema';
import { calendarOf, isCalendarSystem } from './utils/events';

export type Env = {
  Variables: { authed: boolean; workspace: 'admin' | 'panel' };
  Bindings: {
    CAFE_DEV_PROXY?: string;
    /** "true" serves the admin and panel at /admin and /panel, for hosts without subdomains such as workers.dev. */
    CAFE_WORKSPACE_PATHS?: string;
    /** "off" hides customer sign-in with CHTH ID (id.chth.wtf) and Telegram updates. */
    CHTH_LOGIN?: string;
    /** "off" turns off the admin MCP endpoint (/mcp on admin host, /admin/mcp on path workspaces) and admin AI-agent tokens. */
    CAFE_MCP?: string;
    /** Overrides for a staging CHTH ID: its origin, and its signing keys as a JSON array of public JWKs. */
    CHTH_ID_ORIGIN?: string;
    CHTH_ID_PUBLIC_KEYS?: string;
    /** One-time code the owner enters to choose the passwords on a fresh deployment. */
    SETUP_TOKEN?: string;
    ADMIN_PASSWORD?: string;
    PANEL_PASSWORD?: string;
    SESSION_SECRET?: string;
    DB: D1Database;
    KV: KVNamespace;
    ASSETS: Fetcher;
    TELEGRAM_BOT_TOKEN?: string;
    TELEGRAM_CHAT_ID?: string;
    /** Set by CHTH Café Cloud: where the admin and panel ask for the platform's notice line, and this café's ID there. */
    PLATFORM_URL?: string;
    PLATFORM_CAFE_ID?: string;
  };
};

// Convert snake_case D1 column names to camelCase for frontend compatibility
function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
}

function mapRow(row: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const key of Object.keys(row)) {
    mapped[snakeToCamel(key)] = row[key];
  }
  // Convert D1 integer booleans to actual booleans where needed
  if ('isInStock' in mapped) mapped.isInStock = mapped.isInStock === 1 || mapped.isInStock === true;
  if ('isPrivate' in mapped) mapped.isPrivate = mapped.isPrivate === 1 || mapped.isPrivate === true;
  if (typeof mapped.translations === 'string') { try { mapped.translations = JSON.parse(mapped.translations); } catch { mapped.translations = {}; } }
  if ('notifySales' in mapped) mapped.notifySales = mapped.notifySales === 1 || mapped.notifySales === true;
  if ('notifyShifts' in mapped) mapped.notifyShifts = mapped.notifyShifts === 1 || mapped.notifyShifts === true;
  if ('notifyTasks' in mapped) mapped.notifyTasks = mapped.notifyTasks === 1 || mapped.notifyTasks === true;
  if ('notifyDailyReport' in mapped) mapped.notifyDailyReport = mapped.notifyDailyReport === 1 || mapped.notifyDailyReport === true;
  if ('notifyLowStock' in mapped) mapped.notifyLowStock = mapped.notifyLowStock === 1 || mapped.notifyLowStock === true;
  if ('notifyBookings' in mapped) mapped.notifyBookings = mapped.notifyBookings === 1 || mapped.notifyBookings === true;
  return mapped;
}

function mapRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map(mapRow);
}

// Schema checks run once per Worker isolate rather than before every request.
const schemaChecks = new Map<string, Promise<void>>();
function onceSchema(name: string, check: () => Promise<void>) {
  let pending = schemaChecks.get(name);
  if (!pending) {
    pending = check();
    schemaChecks.set(name, pending);
    pending.catch(() => schemaChecks.delete(name));
  }
  return pending;
}

function ensureSettingsColumns(db: D1Database) {
  return onceSchema('settings', async () => {
    const alterStatements = [
      `ALTER TABLE settings ADD COLUMN time_zone TEXT NOT NULL DEFAULT 'Asia/Tehran'`,
      `ALTER TABLE settings ADD COLUMN appearance TEXT NOT NULL DEFAULT '{}'`,
      'ALTER TABLE settings ADD COLUMN telegram_bot_token TEXT DEFAULT ""',
      'ALTER TABLE settings ADD COLUMN telegram_chat_id TEXT DEFAULT ""',
      'ALTER TABLE settings ADD COLUMN notify_sales INTEGER NOT NULL DEFAULT 1',
      'ALTER TABLE settings ADD COLUMN notify_shifts INTEGER NOT NULL DEFAULT 1',
      'ALTER TABLE settings ADD COLUMN notify_tasks INTEGER NOT NULL DEFAULT 1',
      'ALTER TABLE settings ADD COLUMN notify_daily_report INTEGER NOT NULL DEFAULT 1',
      'ALTER TABLE settings ADD COLUMN notify_low_stock INTEGER NOT NULL DEFAULT 1',
      `ALTER TABLE settings ADD COLUMN calendar_system TEXT NOT NULL DEFAULT 'gregory'`,
      `ALTER TABLE settings ADD COLUMN secondary_calendar TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE settings ADD COLUMN telegram_events_chat_id TEXT NOT NULL DEFAULT ''`,
      'ALTER TABLE settings ADD COLUMN notify_bookings INTEGER NOT NULL DEFAULT 1',
      'ALTER TABLE settings ADD COLUMN stock_categories TEXT',
      `ALTER TABLE settings ADD COLUMN tagline TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE settings ADD COLUMN shout_out TEXT NOT NULL DEFAULT ''`
    ];
    const table = alterStatements[0].split(' ')[2];
    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
    const columns = new Set(results.map(row => row.name));
    for (const stmt of alterStatements) {
      if (!columns.has(stmt.split(' ')[5])) await db.prepare(stmt).run();
    }
  });
}

function ensureStockTables(db: D1Database) {
  return onceSchema('stock', async () => {
    try {
      await db.prepare(`
        CREATE TABLE IF NOT EXISTS stock_items (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'Tea & Coffee',
          quantity REAL NOT NULL DEFAULT 0.0,
          unit TEXT NOT NULL DEFAULT 'kg',
          unit_cost REAL NOT NULL DEFAULT 0.0,
          total_price REAL NOT NULL DEFAULT 0.0,
          min_threshold REAL NOT NULL DEFAULT 5.0,
          updated_at TEXT NOT NULL,
          created_at TEXT NOT NULL
        )
      `).run();
    } catch (e) {}
    try {
      await db.prepare(`
        CREATE TABLE IF NOT EXISTS recipes (
          id TEXT PRIMARY KEY,
          menu_item_id TEXT NOT NULL,
          stock_item_id TEXT NOT NULL,
          quantity_required REAL NOT NULL DEFAULT 0.0
        )
      `).run();
    } catch (e) {}
  });
}

function ensureMenuColumns(db: D1Database) {
  return onceSchema('menu', async () => {
    const alterStatements = [
      "ALTER TABLE menu_items ADD COLUMN allergens TEXT NOT NULL DEFAULT ''",
      "ALTER TABLE menu_items ADD COLUMN dietary_labels TEXT NOT NULL DEFAULT ''",
      'ALTER TABLE menu_items ADD COLUMN profit_margin REAL NOT NULL DEFAULT 0.0',
      "ALTER TABLE menu_items ADD COLUMN translations TEXT NOT NULL DEFAULT '{}'",
      'ALTER TABLE menu_items ADD COLUMN showcase_order INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE categories ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0',
      "ALTER TABLE categories ADD COLUMN translations TEXT NOT NULL DEFAULT '{}'"
    ];
    const columns = new Map<string, Set<unknown>>();
    for (const stmt of alterStatements) {
      const table = stmt.split(' ')[2];
      if (!columns.has(table)) columns.set(table, new Set((await db.prepare(`PRAGMA table_info(${table})`).all()).results.map(row => row.name)));
      if (!columns.get(table)!.has(stmt.split(' ')[5])) await db.prepare(stmt).run();
    }
  });
}

const MENU_LANGUAGES = ['fa', 'ar', 'ru', 'es'] as const;
/**
 * A category's or item's names in other languages, as stored JSON, or null when the request leaves
 * them unchanged. Only known languages and fields are kept, trimmed and capped; empty ones are dropped.
 */
function menuTranslations(value: unknown, fields: Record<'name' | 'description', number> | Record<'name', number>): string | null {
  if (value === undefined || value === null) return null;
  const clean: Record<string, Record<string, string>> = {};
  if (typeof value === 'object' && !Array.isArray(value)) {
    for (const lang of MENU_LANGUAGES) {
      const entry = (value as Record<string, unknown>)[lang];
      if (!entry || typeof entry !== 'object') continue;
      const kept: Record<string, string> = {};
      for (const [field, max] of Object.entries(fields)) {
        const text = (entry as Record<string, unknown>)[field];
        if (typeof text === 'string' && text.trim()) kept[field] = text.trim().slice(0, max);
      }
      if (Object.keys(kept).length) clean[lang] = kept;
    }
  }
  return JSON.stringify(clean);
}
const CATEGORY_TEXT = { name: 100 };
const ITEM_TEXT = { name: 200, description: 1000 };

function ensureLogsTable(db: D1Database) {
  return onceSchema('logs', async () => {
    try {
      await db.prepare(`
        CREATE TABLE IF NOT EXISTS logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          employee_name TEXT NOT NULL,
          action TEXT NOT NULL,
          timestamp TEXT NOT NULL
        )
      `).run();
    } catch (e) {
      // Table already exists or SQLite error ignore
    }
  });
}

/** Public paths cached at the edge, keyed by data version for safe invalidation. */
const PUBLIC_EDGE_CACHE_PATHS = new Set([
  '/api/settings',
  '/api/menu',
  '/api/promotions',
  '/api/pickup-slots',
  '/api/events/public'
]);

const app = new Hono<Env>();

// Every API request is same-origin; cookies are never accepted from another origin.
app.use('/api/*', async (c, next) => {
  const requestUrl = new URL(c.req.url);
  // Only local Workers accept the host supplied by our development proxy.
  const localProxy = c.env.CAFE_DEV_PROXY === 'true' && requestUrl.protocol === 'http:';
  const browserHost = localProxy ? c.req.header('X-Cafe-Dev-Host') : undefined;
  const requestOrigin = browserHost ? `${requestUrl.protocol}//${browserHost}` : requestUrl.origin;
  const forwardedOrigin = localProxy ? c.req.header('X-Cafe-Dev-Origin') : undefined;
  const origin = forwardedOrigin ? decodeURIComponent(forwardedOrigin) : c.req.header('Origin');
  if (origin && origin !== requestOrigin) return c.json({ success: false, message: 'Origin not allowed.' }, 403);
  // With path workspaces the admin and panel share one origin; the page names its workspace in a header.
  // That only picks which session cookie is checked, so it never grants more than the cookie holds.
  const pathWorkspace = c.env.CAFE_WORKSPACE_PATHS === 'true' && c.req.header('X-Cafe-Workspace') === 'panel';
  // Admin MCP tools call staff routes in-process with this mark (no cookie an outside caller can forge).
  const agentAdmin = adminAgentAuth.has(c.req.raw);
  const workspace = agentAdmin ? 'admin' : (new URL(requestOrigin).hostname.startsWith('panel.') || pathWorkspace ? 'panel' : 'admin');
  c.set('workspace', workspace);
  const secret = c.env?.SESSION_SECRET;
  const session = secret ? await getSignedCookie(c, secret, `cafe_${workspace}_session`) : false;
  const [sessionId, expires] = typeof session === 'string' ? session.split(':') : [];
  const authed = agentAdmin || Boolean(sessionId && expires && Number(expires) > Date.now() && c.env?.KV && await c.env.KV.get(`session:${workspace}:${sessionId}`) === expires);
  const path = c.req.path;
  const publicRead = c.req.method === 'GET' && ['/api/settings', '/api/menu', '/api/auth/session', '/api/platform-notice', '/api/promotions', '/api/pickup-slots'].includes(path);
  const publicWrite = c.req.method === 'POST' && ['/api/auth/login', '/api/auth/setup', '/api/orders'].includes(path);
  const tracking = (c.req.method === 'GET' && /^\/api\/(orders\/[^/]+\/tracking|events\/public|event-bookings\/[^/]+\/status|auth\/chth\/(start|callback)|public\/me|public\/me\/mcp(?:\/.*)?|public\/me\/notify\/poll|public\/me\/usual|public\/me\/waitlist)$/.test(path))
    || (c.req.method === 'POST' && /^\/api\/(events\/[^/]+\/bookings|event-bookings\/[^/]+\/cancel|auth\/chth\/logout|public\/me\/notify|public\/me\/mcp(?:\/.*)?|public\/me\/waitlist|orders\/[^/]+\/(telegram|claim))$/.test(path))
    || (c.req.method === 'DELETE' && /^\/api\/public\/me\/waitlist\/[^/]+$/.test(path));
  if (!authed && !publicRead && !publicWrite && !tracking) return c.json({ success: false, message: 'Please sign in.' }, 401);
  const panelAccess = (c.req.method === 'GET' && ['/api/orders', '/api/order-items', '/api/tasks', '/api/staff', '/api/staff/shifts', '/api/stock', '/api/recipes', '/api/customers', '/api/events', '/api/event-bookings'].includes(path))
    || (c.req.method === 'POST' && ['/api/tasks', '/api/staff/clock-in', '/api/staff/clock-out', '/api/customers'].includes(path))
    || (c.req.method === 'PUT' && /^\/api\/(orders\/[^/]+|orders\/[^/]+\/status|tasks\/[^/]+\/status|menu\/items\/[^/]+\/stock|customers\/[^/]+|event-bookings\/[^/]+)$/.test(path))
    || (c.req.method === 'GET' && /^\/api\/(menu\/[^/]+\/recipe|customers\/[^/]+\/ledger)$/.test(path));
  if (workspace === 'panel' && !publicRead && !publicWrite && !tracking && !path.startsWith('/api/auth/') && !panelAccess) {
    return c.json({ success: false, message: 'This action requires the admin workspace.' }, 403);
  }
  c.set('authed', authed);
  let publicCacheKey: Request | null = null;
  let publicCacheVersion: number | null = null;
  let publicCacheVersionMs = 0;
  let sampleLogMiss = false;
  const cacheablePublic = c.req.method === 'GET' && !authed && PUBLIC_EDGE_CACHE_PATHS.has(path);
  if (cacheablePublic && c.env?.DB) {
    const edgeCache = await caches.open('chth-public-api-v1');
    await ensureBaseSchema(c.env.DB);
    await ensureFeatureTables(c.env.DB);
    const versionStarted = Date.now();
    try {
      publicCacheVersion = await dataVersion(c.env.DB);
    } catch (error) {
      console.warn('Public cache version unavailable:', error);
    } finally {
      publicCacheVersionMs = Date.now() - versionStarted;
    }
    const keyVersion = Number.isFinite(publicCacheVersion) ? String(publicCacheVersion) : 'unknown';
    publicCacheKey = new Request(`${requestOrigin}${path}?v=${keyVersion}`);
    const cached = await edgeCache.match(publicCacheKey);
    if (cached) {
      const headers = new Headers(cached.headers);
      headers.set('X-Cafe-Cache', 'HIT');
      headers.set('X-Cafe-Data-Version', keyVersion);
      if (publicCacheVersionMs > 0) headers.set('Server-Timing', `dbver;dur=${publicCacheVersionMs}`);
      return new Response(cached.body, { status: cached.status, statusText: cached.statusText, headers });
    }
    sampleLogMiss = Math.random() < 0.02;
  } else {
    c.header('Cache-Control', 'no-store');
  }
  if (!c.env?.DB && !path.startsWith('/api/auth/')) return c.json({ success: false, message: 'The café database is not configured.' }, 503);
  if (c.env?.DB && !path.startsWith('/api/auth/')) {
    await ensureBaseSchema(c.env.DB);
    await ensureSettingsColumns(c.env.DB);
    await ensureStockTables(c.env.DB);
    await ensureFeatureTables(c.env.DB);
  }
  await next();
  if (cacheablePublic && c.res.ok && publicCacheKey) {
    const keyVersion = Number.isFinite(publicCacheVersion) ? String(publicCacheVersion) : 'unknown';
    c.res.headers.set('Cache-Control', 'public, s-maxage=45, stale-while-revalidate=300');
    c.res.headers.set('X-Cafe-Cache', 'MISS');
    c.res.headers.set('X-Cafe-Data-Version', keyVersion);
    if (publicCacheVersionMs > 0) c.res.headers.set('Server-Timing', `dbver;dur=${publicCacheVersionMs}`);
    if (sampleLogMiss) console.info('public-cache-miss', { path, version: keyVersion });
    const copy = c.res.clone();
    if (c.executionCtx?.waitUntil) c.executionCtx.waitUntil(caches.open('chth-public-api-v1').then(cache => cache.put(publicCacheKey!, copy)));
    else void caches.open('chth-public-api-v1').then(cache => cache.put(publicCacheKey!, copy));
  }
  if (c.env?.DB && c.req.method !== 'GET' && !path.startsWith('/api/auth/') && c.res.ok) await bumpDataVersion(c.env.DB);
});
app.onError((error, c) => {
  if (error instanceof SyntaxError) return c.json({ success: false, message: 'Invalid request data.' }, 400);
  if (String(error).includes('Insufficient stock')) return c.json({ success: false, message: 'There is not enough stock for this movement.' }, 409);
  if (String(error).includes('Invalid order status transition')) return c.json({ success: false, message: 'The order status has changed. Refresh and try again.' }, 409);
  console.error('API request failed', error);
  return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
});
app.get('/api/auth/session', async c => {
  let version: number | null = null;
  if (c.env?.DB) {
    try { await ensureBaseSchema(c.env.DB); await ensureFeatureTables(c.env.DB); version = await dataVersion(c.env.DB); } catch (e) { console.warn('Data version unavailable:', e); }
  }
  let needsSetup = false;
  try { needsSetup = await setupRequired(c.env); } catch (e) { console.warn('Setup state unavailable:', e); }
  return c.json({ authenticated: c.get('authed') === true, workspace: c.get('workspace'), version, setupRequired: needsSetup });
});
// The platform's notice line, kept for a minute per isolate so cafés do not ask on every page load
// but an admin's change shows up quickly.
let platformNotice: { at: number; key: string; body: { notice: { text: string; url: string | null } | null } } | null = null;
app.get('/api/platform-notice', async c => {
  const base = c.env.PLATFORM_URL;
  if (!base) return c.json({ notice: null });
  const key = `${base}|${c.env.PLATFORM_CAFE_ID || ''}`;
  if (!platformNotice || platformNotice.key !== key || Date.now() - platformNotice.at > 60000) {
    let body: { notice: { text: string; url: string | null } | null } = { notice: null };
    try {
      const response = await fetch(`${base}/api/notice?cafe=${encodeURIComponent(c.env.PLATFORM_CAFE_ID || '')}`, { signal: AbortSignal.timeout(3000) });
      const data = await response.json() as { notice?: { text?: unknown; url?: unknown } | null };
      const text = typeof data.notice?.text === 'string' ? data.notice.text.slice(0, 200) : '';
      const url = typeof data.notice?.url === 'string' && data.notice.url.startsWith('https://') ? data.notice.url : null;
      body = { notice: text ? { text, url } : null };
    } catch (e) { console.warn('Platform notice unavailable:', e); }
    platformNotice = { at: Date.now(), key, body };
  }
  return c.json(platformNotice.body);
});
app.post('/api/auth/login', async c => {
  const body = await c.req.json();
  return login(c, String(body.password || ''));
});
app.post('/api/auth/logout', async c => {
  const workspace = c.get('workspace');
  const session = await getSignedCookie(c, c.env.SESSION_SECRET!, `cafe_${workspace}_session`);
  if (typeof session === 'string') await c.env.KV.delete(`session:${workspace}:${session.split(':')[0]}`);
  deleteCookie(c, `cafe_${workspace}_session`, { path: '/' });
  return c.json({ success: true });
});

registerCredentials(app);
registerOperations(app);
registerTelegramBot(app);
registerCustomers(app);
registerEvents(app);
registerStockCategories(app);
registerPromotions(app);
registerLoyalty(app);
registerPurchasing(app);
registerPickup(app);
registerChthLogin(app);
registerMcp(app);

// --- 1. Settings & Branding Routes ---
const getSettings = async (c: Context<Env>) => {
  if (c.env?.DB) {
    await ensureSettingsColumns(c.env.DB);
    try {
      const row = await c.env.DB.prepare('SELECT * FROM settings WHERE id = ?').bind('cafe_config').first();
      if (row) {
        return c.json({ source: 'd1_database', data: c.req.path === '/api/admin/settings' ? mapRow(row as Record<string, unknown>) : publicSettings(mapRow(row as Record<string, unknown>)) });
      }
    } catch (e) {
      console.warn('D1 Query Error (settings):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  const settings = store.getSettings();
  return c.json({ source: 'store', data: c.req.path === '/api/admin/settings' ? settings : publicSettings(settings) });
};
app.get('/api/settings', getSettings);
app.get('/api/admin/settings', getSettings);

app.put('/api/settings', async (c) => {
  const body = await c.req.json();
  if (body.timeZone) { try { new Intl.DateTimeFormat('en', { timeZone: body.timeZone }); } catch { return c.json({ success: false, message: 'Invalid café timezone.' }, 400); } }
  if (body.calendarSystem !== undefined && !isCalendarSystem(body.calendarSystem)) return c.json({ success: false, message: 'Choose a supported calendar.' }, 400);
  if (body.secondaryCalendar !== undefined && body.secondaryCalendar !== '' && !isCalendarSystem(body.secondaryCalendar)) return c.json({ success: false, message: 'Choose a supported secondary calendar.' }, 400);
  const current = c.env?.DB ? await c.env.DB.prepare('SELECT * FROM settings WHERE id = ?').bind('cafe_config').first() : null;
  const savedSettings = { ...store.getSettings(), ...(current ? mapRow(current as Record<string, unknown>) : {}) };
  const updated = {
    ...savedSettings, ...body,
    tagline: typeof body.tagline === 'string' ? body.tagline.trim().slice(0, 160) : (typeof savedSettings.tagline === 'string' ? savedSettings.tagline : ''),
    shoutOut: typeof body.shoutOut === 'string' ? body.shoutOut.trim().slice(0, 200) : (typeof savedSettings.shoutOut === 'string' ? savedSettings.shoutOut : ''),
    appearance: JSON.stringify(parseAppearance(body.appearance ?? savedSettings.appearance)),
    loyalty: JSON.stringify(parseLoyalty(body.loyalty ?? savedSettings.loyalty)),
    pickupSlots: JSON.stringify(parsePickupSlots(body.pickupSlots ?? savedSettings.pickupSlots)),
    updatedAt: new Date().toISOString()
  };

  if (c.env?.DB) {
    await ensureSettingsColumns(c.env.DB);
    try {
      await c.env.DB.prepare(
        `UPDATE settings SET cafe_name = ?, logo_url = ?, tagline = ?, shout_out = ?, brand_primary = ?, brand_secondary = ?, currency = ?, tax_rate = ?, open_hours = ?, contact_phone = ?, address = ?, telegram_bot_token = ?, telegram_chat_id = ?, notify_sales = ?, notify_shifts = ?, notify_tasks = ?, notify_daily_report = ?, notify_low_stock = ?, notify_bookings = ?, calendar_system = ?, secondary_calendar = ?, telegram_events_chat_id = ?, appearance = ?, time_zone = ?, loyalty = ?, pickup_slots = ?, updated_at = ? WHERE id = ?`
      ).bind(
        updated.cafeName,
        updated.logoUrl,
        updated.tagline,
        updated.shoutOut,
        updated.brandPrimary,
        updated.brandSecondary,
        updated.currency,
        updated.taxRate,
        updated.openHours,
        updated.contactPhone,
        updated.address,
        updated.telegramBotToken || '',
        updated.telegramChatId || '',
        updated.notifySales ? 1 : 0,
        updated.notifyShifts ? 1 : 0,
        updated.notifyTasks ? 1 : 0,
        updated.notifyDailyReport ? 1 : 0,
        updated.notifyLowStock ? 1 : 0,
        updated.notifyBookings === false ? 0 : 1,
        calendarOf(updated.calendarSystem),
        isCalendarSystem(updated.secondaryCalendar) && updated.secondaryCalendar !== calendarOf(updated.calendarSystem) ? updated.secondaryCalendar : '',
        String(updated.telegramEventsChatId || '').trim(),
        updated.appearance,
        updated.timeZone || 'Asia/Tehran',
        updated.loyalty,
        updated.pickupSlots,
        updated.updatedAt,
        'cafe_config'
      ).run();
    } catch (e) {
      console.warn('D1 Update Error (settings):', e);
      return c.json({ success: false, message: 'Settings could not be saved. Please try again.' }, 503);
    }
  }

  store.updateSettings(updated);
  return c.json({ success: true, message: 'Branding & settings updated', data: updated });
});

// --- 2. Menu & Stock Routes ---
const getMenu = async (c: Context<Env>) => {
  const started = Date.now();
  if (c.env?.DB) {
    await ensureMenuColumns(c.env.DB);
    try {
      const { results: categories } = await c.env.DB.prepare('SELECT * FROM categories ORDER BY display_order ASC').all();
      const { results: items } = await c.env.DB.prepare('SELECT * FROM menu_items ORDER BY display_order, rowid').all();
      const { results: variants } = await c.env.DB.prepare('SELECT * FROM menu_variants ORDER BY rowid').all();
      // Staff see what each option changes in the recipe; the public menu does not need it.
      const variantStock = new Map<string, Array<{ stockItemId: string; quantity: number }>>();
      if (c.get('authed')) {
        for (const row of (await c.env.DB.prepare('SELECT variant_id, stock_item_id, quantity_delta FROM variant_recipes ORDER BY rowid').all<Record<string, any>>()).results) {
          variantStock.set(row.variant_id, [...(variantStock.get(row.variant_id) || []), { stockItemId: row.stock_item_id, quantity: Number(row.quantity_delta) }]);
        }
      }

      if (categories) {
        const mappedCats = mapRows(categories as Record<string, unknown>[]);
        const mappedItems = mapRows(items as Record<string, unknown>[]);
        const mappedVariants = mapRows(variants as Record<string, unknown>[]);
        const itemsByCategory = new Map<string, Record<string, unknown>[]>();
        for (const item of mappedItems) {
          const categoryId = String(item.categoryId || '');
          const bucket = itemsByCategory.get(categoryId);
          if (bucket) bucket.push(item);
          else itemsByCategory.set(categoryId, [item]);
        }
        const variantsByItem = new Map<string, Record<string, unknown>[]>();
        for (const variant of mappedVariants) {
          const itemId = String(variant.menuItemId || '');
          const bucket = variantsByItem.get(itemId);
          if (bucket) bucket.push(variant);
          else variantsByItem.set(itemId, [variant]);
        }
        // Items whose recipe touches a material at or below its threshold get a soft "few left" flag (no counts).
        const fewLeft = new Set<string>();
        try {
          for (const row of (await c.env.DB.prepare(`
            SELECT DISTINCT r.menu_item_id AS id FROM recipes r
            JOIN stock_items s ON s.id = r.stock_item_id
            WHERE s.quantity <= s.min_threshold AND r.quantity_required > 0
          `).all<{ id: string }>()).results) fewLeft.add(row.id);
        } catch { /* older DBs without recipes still serve the menu */ }
        if (c.req.path !== '/api/admin/menu') mappedItems.forEach(item => { delete item.profitMargin; });
        // Private categories and their items are for the admin and panel only.
        const visibleCats = c.get('authed') ? mappedCats : mappedCats.filter((cat: any) => !cat.isPrivate);
        const publicMenu = visibleCats.map((cat: any) => ({
          ...cat,
          items: (itemsByCategory.get(String(cat.id)) || []).map((item: any) => ({
            ...item,
            fewLeft: fewLeft.has(String(item.id)),
            variants: (variantsByItem.get(String(item.id)) || []).map((v: any) => c.get('authed') ? { ...v, stock: variantStock.get(v.id) || [] } : v)
          }))
        }));
        c.header('X-Cafe-Menu-Query-Ms', String(Date.now() - started));
        return c.json({ source: 'd1_database', data: publicMenu });
      }
    } catch (e) {
      console.warn('D1 Query Error (menu):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }

  const categories = store.getCategories();
  const items = store.getMenuItems();
  const variants = store.getMenuVariants();

  const publicMenu = categories.filter(cat => c.get('authed') || !cat.isPrivate).map((cat) => ({
    ...cat,
    items: items
      .filter((item) => item.categoryId === cat.id)
      .map((item) => ({
        ...item,
        profitMargin: c.req.path === '/api/admin/menu' ? item.profitMargin : undefined,
        variants: variants.filter((v) => v.menuItemId === item.id)
      }))
  }));

  c.header('X-Cafe-Menu-Query-Ms', String(Date.now() - started));
  return c.json({ source: 'store', data: publicMenu });
};
app.get('/api/menu', getMenu);
app.get('/api/admin/menu', getMenu);

app.post('/api/menu/categories', async (c) => {
  const body = await c.req.json();
  const translations = menuTranslations(body.translations, CATEGORY_TEXT) ?? '{}';
  const newCat = store.createCategory(body.name, body.icon, body.id, body.displayOrder, { isPrivate: body.isPrivate === true, translations: JSON.parse(translations) });

  if (c.env?.DB) {
    await ensureMenuColumns(c.env.DB);
    try {
      await c.env.DB.prepare(
        `INSERT INTO categories (id, name, display_order, icon, is_private, translations) VALUES (?, ?, ?, ?, ?, ?)`
      ).bind(newCat.id, newCat.name, newCat.displayOrder, newCat.icon, newCat.isPrivate ? 1 : 0, translations).run();
    } catch (e) {
      console.warn('D1 Insert Error (category):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Category created', data: newCat });
});

app.put('/api/menu/categories/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const translations = menuTranslations(body.translations, CATEGORY_TEXT);
  const updated = store.updateCategory(id, { ...body, ...(translations !== null && { translations: JSON.parse(translations) }) });

  if (c.env?.DB) {
    await ensureMenuColumns(c.env.DB);
    try {
      await c.env.DB.prepare(
        `UPDATE categories SET name = COALESCE(?, name), display_order = COALESCE(?, display_order), icon = COALESCE(?, icon),
           is_private = COALESCE(?, is_private), translations = COALESCE(?, translations) WHERE id = ?`
      ).bind(
        body.name ?? null,
        body.displayOrder ?? null,
        body.icon ?? null,
        typeof body.isPrivate === 'boolean' ? (body.isPrivate ? 1 : 0) : null,
        translations,
        id
      ).run();
    } catch (e) {
      console.warn('D1 Update Error (category):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Category updated', data: updated });
});

app.delete('/api/menu/categories/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteCategory(id);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
      await c.env.DB.prepare('DELETE FROM menu_items WHERE category_id = ?').bind(id).run();
    } catch (e) {
      console.warn('D1 Delete Error (category):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : deleted });
});

app.put('/api/menu/items/:id/stock', async (c) => {
  const itemId = c.req.param('id');
  const { isInStock } = await c.req.json();
  const updated = store.toggleStock(itemId, isInStock);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('UPDATE menu_items SET is_in_stock = ? WHERE id = ?')
        .bind(isInStock ? 1 : 0, itemId)
        .run();
      if (isInStock) {
        const origin = new URL(c.req.url).origin;
        const job = announceWaitlistRestock(c.env, itemId, origin);
        if (c.executionCtx?.waitUntil) c.executionCtx.waitUntil(job); else void job;
      }
    } catch (e) {
      console.warn('D1 Update Error (stock):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Stock status updated', data: updated || { id: itemId, isInStock } });
});

/**
 * Statements that replace an item's options and what each changes in the recipe, or why they cannot be saved.
 * Option IDs are kept when given, so past orders still name the option they were made with.
 */
async function variantStatements(db: D1Database, itemId: string, input: unknown): Promise<{ error: string } | { statements: D1PreparedStatement[] }> {
  if (!Array.isArray(input) || input.length > 60) return { error: 'An item can have up to 60 options.' };
  const statements = [
    db.prepare('DELETE FROM variant_recipes WHERE variant_id IN (SELECT id FROM menu_variants WHERE menu_item_id = ?)').bind(itemId),
    db.prepare('DELETE FROM menu_variants WHERE menu_item_id = ?').bind(itemId)
  ];
  const stockIds = new Set<string>();
  const ids = new Set<string>();
  for (const v of input) {
    const groupName = typeof v?.groupName === 'string' ? v.groupName.trim().slice(0, 60) : '';
    const name = typeof v?.name === 'string' ? v.name.trim().slice(0, 100) : '';
    const priceModifier = Number(v?.priceModifier || 0);
    if (!groupName || !name || !Number.isFinite(priceModifier) || Math.abs(priceModifier) > 1e9) return { error: 'Each option needs a group, a name and a price change.' };
    const id = typeof v.id === 'string' && /^[\w-]{1,100}$/.test(v.id) && !ids.has(v.id) ? v.id : `var-${crypto.randomUUID()}`;
    ids.add(id);
    statements.push(db.prepare('INSERT INTO menu_variants (id, menu_item_id, group_name, name, price_modifier) VALUES (?, ?, ?, ?, ?)').bind(id, itemId, groupName, name, priceModifier));
    const stock = Array.isArray(v.stock) ? v.stock : [];
    if (stock.length > 20 || new Set(stock.map((s: any) => s?.stockItemId)).size !== stock.length) return { error: `Each material can appear once per option (${name}).` };
    for (const delta of stock) {
      const quantity = Number(delta?.quantity);
      if (typeof delta?.stockItemId !== 'string' || !Number.isFinite(quantity) || quantity === 0 || Math.abs(quantity) > 1e6) return { error: `Enter how much each material changes for ${name}, above or below zero.` };
      stockIds.add(delta.stockItemId);
      statements.push(db.prepare('INSERT INTO variant_recipes (id, variant_id, stock_item_id, quantity_delta) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), id, delta.stockItemId, quantity));
    }
  }
  if (stockIds.size) {
    const found = (await db.prepare(`SELECT id FROM stock_items WHERE id IN (${[...stockIds].map(() => '?').join(',')})`).bind(...stockIds).all()).results;
    if (found.length !== stockIds.size) return { error: 'A material used by an option no longer exists.' };
  }
  return { statements };
}

// Staff drag categories and items into place; one request saves every position shown.
app.put('/api/menu/order', async c => {
  const body = await c.req.json();
  const categories: unknown = body.categories, items: unknown = body.items;
  const ids = (value: unknown) => Array.isArray(value) && value.length <= 1000 && value.every(id => typeof id === 'string') ? value as string[] : null;
  if ((categories !== undefined && !ids(categories)) || (items !== undefined && (typeof items !== 'object' || items === null || Object.values(items).some(list => !ids(list))))) {
    return c.json({ success: false, message: 'Invalid menu order.' }, 400);
  }
  await ensureMenuColumns(c.env.DB);
  const statements: D1PreparedStatement[] = [];
  (ids(categories) || []).forEach((id, index) => statements.push(c.env.DB.prepare('UPDATE categories SET display_order = ? WHERE id = ?').bind(index + 1, id)));
  for (const [categoryId, list] of Object.entries((items || {}) as Record<string, string[]>)) {
    list.forEach((id, index) => statements.push(c.env.DB.prepare('UPDATE menu_items SET display_order = ? WHERE id = ? AND category_id = ?').bind(index + 1, id, categoryId)));
  }
  if (statements.length) await c.env.DB.batch(statements);
  return c.json({ success: true });
});

// Staff pick which items the public menu features, in order. The list replaces the previous one.
const SHOWCASE_LIMIT = 12;
app.put('/api/menu/showcase', async c => {
  const body = await c.req.json();
  const ids: unknown = body.ids;
  if (!Array.isArray(ids) || ids.length > SHOWCASE_LIMIT || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length) {
    return c.json({ success: false, message: `Pick up to ${SHOWCASE_LIMIT} different items.` }, 400);
  }
  await ensureMenuColumns(c.env.DB);
  const known = new Set((await c.env.DB.prepare('SELECT id FROM menu_items').all<{ id: string }>()).results.map(row => row.id));
  if (ids.some(id => !known.has(id))) return c.json({ success: false, message: 'An item no longer exists. Refresh and try again.' }, 409);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE menu_items SET showcase_order = 0 WHERE showcase_order != 0'),
    ...(ids as string[]).map((id, index) => c.env.DB.prepare('UPDATE menu_items SET showcase_order = ? WHERE id = ?').bind(index + 1, id))
  ]);
  return c.json({ success: true });
});

app.post('/api/menu/items', async (c) => {
  const body = await c.req.json();
  const itemInput = body.item || body;
  const translations = menuTranslations(itemInput.translations, ITEM_TEXT) ?? '{}';
  const newItem = store.createMenuItem({ ...itemInput, translations: JSON.parse(translations) }, body.variants || []);

  if (c.env?.DB) {
    await ensureMenuColumns(c.env.DB);
    const options = await variantStatements(c.env.DB, newItem.id, Array.isArray(body.variants) ? body.variants : []);
    if ('error' in options) return c.json({ success: false, message: options.error }, 400);
    try {
      const insertItem = c.env.DB.prepare(
        `INSERT INTO menu_items (id, category_id, name, description, base_price, profit_margin, is_in_stock, image_url, badge, allergens, dietary_labels, translations, created_at, display_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(display_order), 0) + 1 FROM menu_items WHERE category_id = ?))`
      ).bind(
        newItem.id,
        newItem.categoryId,
        newItem.name,
        newItem.description || '',
        newItem.basePrice,
        newItem.profitMargin ?? 0.0,
        newItem.isInStock ? 1 : 0,
        newItem.imageUrl || '',
        newItem.badge || '',
        newItem.allergens || '',
        newItem.dietaryLabels || '',
        translations,
        newItem.createdAt,
        newItem.categoryId
      );
      await c.env.DB.batch([insertItem, ...options.statements.slice(2)]);
    } catch (e) {
      console.warn('D1 Insert Error (menu_item):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Menu item created', data: newItem });
});

app.put('/api/menu/items/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const translations = menuTranslations(body.translations, ITEM_TEXT);
  const updated = store.updateMenuItem(id, { ...body, ...(translations !== null && { translations: JSON.parse(translations) }) });

  if (c.env?.DB) {
    await ensureMenuColumns(c.env.DB);
    const options = Array.isArray(body.variants) ? await variantStatements(c.env.DB, id, body.variants) : { statements: [] };
    if ('error' in options) return c.json({ success: false, message: options.error }, 400);
    try {
      // An item moved to another category goes to the end of it.
      const updateItem = c.env.DB.prepare(
        `UPDATE menu_items SET
           display_order = CASE WHEN ? IS NOT NULL AND ? != category_id THEN (SELECT COALESCE(MAX(m2.display_order), 0) + 1 FROM menu_items m2 WHERE m2.category_id = ?) ELSE display_order END,
           category_id = COALESCE(?, category_id),
           name = COALESCE(?, name),
           description = COALESCE(?, description),
           base_price = COALESCE(?, base_price),
           profit_margin = COALESCE(?, profit_margin),
           is_in_stock = COALESCE(?, is_in_stock),
           image_url = COALESCE(?, image_url),
           badge = COALESCE(?, badge), allergens = COALESCE(?, allergens), dietary_labels = COALESCE(?, dietary_labels),
           translations = COALESCE(?, translations)
         WHERE id = ?`
      ).bind(
        body.categoryId ?? null, body.categoryId ?? null, body.categoryId ?? null,
        body.categoryId ?? null,
        body.name ?? null,
        body.description ?? null,
        body.basePrice ?? null,
        body.profitMargin ?? null,
        body.isInStock !== undefined ? (body.isInStock ? 1 : 0) : null,
        body.imageUrl ?? null,
        body.badge ?? null,
        body.allergens ?? null,
        body.dietaryLabels ?? null,
        translations,
        id
      );
      await c.env.DB.batch([updateItem, ...options.statements]);
    } catch (e) {
      console.warn('D1 Update Error (menu_item):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, data: updated || { id, ...body } });
});

app.delete('/api/menu/items/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteMenuItem(id);

  if (c.env?.DB) {
    try {
      await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM variant_recipes WHERE variant_id IN (SELECT id FROM menu_variants WHERE menu_item_id = ?)').bind(id),
        c.env.DB.prepare('DELETE FROM menu_variants WHERE menu_item_id = ?').bind(id),
        c.env.DB.prepare('DELETE FROM menu_items WHERE id = ?').bind(id)
      ]);
    } catch (e) {
      console.warn('D1 Delete Error (menu_item):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true });
});

// --- 2.5 Stock Management & Recipe Routes ---
app.get('/api/stock', async (c) => {
  if (c.env?.DB) {
    await ensureStockTables(c.env.DB);
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM stock_items ORDER BY created_at DESC').all();
      if (results) {
        return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
      }
    } catch (e) {
      console.warn('D1 Query Error (stock):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  return c.json({ source: 'store', data: store.getStockItems() });
});

app.post('/api/stock', async (c) => {
  const body = await c.req.json();
  if ([body.quantity,body.unitCost,body.minThreshold].some(v => v !== undefined && (!Number.isFinite(v) || v < 0))) return c.json({ success: false, message: 'Invalid stock values.' }, 400);
  const newItem = store.addStockItem(body);

  if (c.env?.DB) {
    await ensureStockTables(c.env.DB);
    try {
      const insertStock = c.env.DB.prepare(
        `INSERT INTO stock_items (id, name, category, quantity, unit, unit_cost, total_price, min_threshold, updated_at, created_at, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT id FROM suppliers WHERE id = ?))`
      ).bind(
        newItem.id,
        newItem.name,
        newItem.category,
        0,
        newItem.unit,
        newItem.unitCost,
        0,
        newItem.minThreshold,
        newItem.updatedAt,
        newItem.createdAt,
        typeof body.supplierId === 'string' ? body.supplierId : null
      );
      const statements = [insertStock];
      if (newItem.quantity) statements.push(c.env.DB.prepare('INSERT INTO inventory_movements (id,stock_item_id,kind,quantity,notes,created_at) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(),newItem.id,'purchase',newItem.quantity,'Initial stock',newItem.createdAt));
      await c.env.DB.batch(statements);
    } catch (e) {
      console.warn('D1 Insert Error (stock):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  if (newItem.quantity <= newItem.minThreshold) {
    const alertMsg = (ctx: FormatContext) => formatStockAlertMessage(newItem, ctx);
    if (c.executionCtx?.waitUntil) {
      c.executionCtx.waitUntil(sendTelegramNotification(c.env, alertMsg, 'lowStock'));
    } else {
      sendTelegramNotification(c.env, alertMsg, 'lowStock');
    }
  }

  return c.json({ success: true, message: 'Stock item created', data: newItem });
});

app.put('/api/stock/:id', async c => {
  const id = c.req.param('id'); const body = await c.req.json();
  const row = await c.env.DB.prepare('SELECT * FROM stock_items WHERE id = ?').bind(id).first();
  if (!row) return c.json({ success: false, message: 'Stock item not found.' }, 404);
  const updated = { ...mapRow(row as Record<string, unknown>), ...body };
  if ([updated.quantity, updated.unitCost, updated.minThreshold].some(v => !Number.isFinite(v) || v < 0)) return c.json({ success: false, message: 'Stock values must be nonnegative numbers.' }, 400);
  if (updated.unit !== row.unit && Number(row.quantity) !== 0) return c.json({ success: false, message: 'An ingredient’s unit cannot change while it has stock. Create a new ingredient instead.' }, 409);
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE stock_items SET name=?,category=?,unit=?,unit_cost=?,total_price=quantity*?,min_threshold=?,supplier_id=(SELECT id FROM suppliers WHERE id = ?),updated_at=? WHERE id=?`).bind(updated.name,updated.category,updated.unit,updated.unitCost,updated.unitCost,updated.minThreshold,typeof updated.supplierId === 'string' ? updated.supplierId : null,now,id),
    c.env.DB.prepare(`INSERT INTO inventory_movements (id,stock_item_id,kind,quantity,notes,created_at) SELECT ?,id,'adjustment',?-quantity,'Stock editor adjustment',? FROM stock_items WHERE id=? AND ABS(quantity-?)>0.000001`).bind(crypto.randomUUID(),updated.quantity,now,id,updated.quantity)
  ]);
  return c.json({ success: true, data: updated });
});

app.delete('/api/stock/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteStockItem(id);

  if (c.env?.DB) {
    await ensureStockTables(c.env.DB);
    try {
      // Its movements reference it without ON DELETE, so they go first or D1's foreign key check refuses the delete.
      // One batch, so a failure leaves the material, its recipes and its history as they were.
      await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM recipes WHERE stock_item_id = ?').bind(id),
        c.env.DB.prepare('DELETE FROM variant_recipes WHERE stock_item_id = ?').bind(id),
        c.env.DB.prepare('DELETE FROM inventory_movements WHERE stock_item_id = ?').bind(id),
        c.env.DB.prepare('DELETE FROM stock_items WHERE id = ?').bind(id)
      ]);
    } catch (e) {
      console.warn('D1 Delete Error (stock):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Stock item deleted' });
});

app.get('/api/recipes', async (c) => {
  if (c.env?.DB) {
    await ensureStockTables(c.env.DB);
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM recipes').all();
      if (results) {
        return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
      }
    } catch (e) {
      console.warn('D1 Query Error (recipes):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  return c.json({ source: 'store', data: store.getRecipes() });
});

app.get('/api/menu/:id/recipe', async (c) => {
  const menuItemId = c.req.param('id');
  if (c.env?.DB) {
    await ensureStockTables(c.env.DB);
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM recipes WHERE menu_item_id = ?').bind(menuItemId).all();
      if (results) {
        return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
      }
    } catch (e) {
      console.warn('D1 Query Error (menu recipe):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  return c.json({ source: 'store', data: store.getMenuItemRecipe(menuItemId) });
});

app.post('/api/menu/:id/recipe', async (c) => {
  const menuItemId = c.req.param('id');
  const body = await c.req.json();
  const ingredients: Array<{ stockItemId: string; quantityRequired: number }> = body.ingredients || [];
  if (!Array.isArray(ingredients) || ingredients.some(i=>!i || typeof i.stockItemId !== 'string' || !Number.isFinite(i.quantityRequired) || i.quantityRequired <= 0) || new Set(ingredients.map(i=>i.stockItemId)).size !== ingredients.length) return c.json({ success: false, message: 'Each recipe ingredient needs a positive quantity and must appear only once.' }, 400);
  const updatedRecipes = store.saveMenuItemRecipe(menuItemId, ingredients);

  if (c.env?.DB) {
    await ensureStockTables(c.env.DB);
    try {
      const statements = [c.env.DB.prepare('DELETE FROM recipes WHERE menu_item_id = ?').bind(menuItemId)];
      for (const r of updatedRecipes) {
        statements.push(c.env.DB.prepare(
          'INSERT INTO recipes (id, menu_item_id, stock_item_id, quantity_required) VALUES (?, ?, ?, ?)'
        ).bind(r.id, r.menuItemId, r.stockItemId, r.quantityRequired));
      }
      await c.env.DB.batch(statements);
    } catch (e) {
      console.warn('D1 Insert Error (menu recipe):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Recipe updated', data: updatedRecipes });
});

// --- 3. Staff & PIN Time Tracker Routes ---
app.get('/api/staff', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM staff').all();
      return c.json({ source: 'd1_database', data: mapRows((results || []) as Record<string, unknown>[]) });
    } catch (e) {
      console.warn('D1 Query Error (staff):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  const staffList = store.getStaff();
  return c.json({ data: staffList });
});

app.post('/api/staff', async (c) => {
  const body = await c.req.json();
  const newStaff = store.createStaff(body);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(
        `INSERT INTO staff (id, name, role, pin, hourly_rate, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        newStaff.id,
        newStaff.name,
        newStaff.role,
        newStaff.pin,
        newStaff.hourlyRate,
        newStaff.status,
        newStaff.createdAt
      ).run();
    } catch (e) {
      console.warn('D1 Insert Error (staff):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Staff member added', data: newStaff });
});

app.put('/api/staff/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const current = c.env?.DB ? await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(id).first() : null;
  const updated = current ? { ...mapRow(current as Record<string, unknown>), ...body } : store.updateStaff(id, body);

  if (c.env?.DB && updated) {
    try {
      await c.env.DB.prepare(
        `UPDATE staff SET name = ?, role = ?, pin = ?, hourly_rate = ?, status = ? WHERE id = ?`
      ).bind(
        updated.name,
        updated.role,
        updated.pin,
        updated.hourlyRate,
        updated.status,
        id
      ).run();
    } catch (e) {
      console.warn('D1 Update Error (staff):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : !!updated, data: updated });
});

app.delete('/api/staff/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteStaff(id);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('DELETE FROM staff WHERE id = ?').bind(id).run();
    } catch (e) {
      console.warn('D1 Delete Error (staff):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : deleted });
});

app.post('/api/staff/clock-in', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { pin, notes, staffId, shift } = body;
  const result = store.clockIn(pin || '', notes || '', staffId);

  if (c.env?.DB) {
    await ensureLogsTable(c.env.DB);
    try {
      let staffRow: any = null;
      if (staffId) {
        staffRow = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(staffId).first();
      }
      if (!staffRow && pin) {
        staffRow = await c.env.DB.prepare('SELECT * FROM staff WHERE pin = ? OR LOWER(pin) = LOWER(?)').bind(pin, pin).first();
      }

      const dbStaffId = staffRow ? (staffRow.id as string) : (result.staff?.id || staffId);
      const dbStaffName = staffRow ? (staffRow.name as string) : (result.staff?.name || 'Staff');
      const now = new Date().toISOString();
      const shiftId = shift?.id || result.shift?.id || `shift-${Date.now()}`;
      const clockInTime = shift?.clockIn || result.shift?.clockIn || now;

      if (dbStaffId) {
        await c.env.DB.prepare(
          `INSERT OR REPLACE INTO shifts (id, staff_id, clock_in, clock_out, total_hours, total_pay, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          shiftId,
          dbStaffId,
          clockInTime,
          null,
          0.0,
          0.0,
          notes || '',
          now
        ).run();

        await c.env.DB.prepare(
          `INSERT INTO logs (employee_name, action, timestamp) VALUES (?, ?, ?)`
        ).bind(dbStaffName, 'in', clockInTime).run();
      }
    } catch (e) {
      console.warn('D1 Insert Error (clock-in):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  const staffName = result.staff?.name || 'Staff';
  const shiftObj = result.shift || shift || { id: `shift-${Date.now()}`, staffId, clockIn: new Date().toISOString() };
  const msg = (ctx: FormatContext) => formatShiftMessage('in', staffName, shiftObj as any, ctx);
  if (c.executionCtx?.waitUntil) {
    c.executionCtx.waitUntil(sendTelegramNotification(c.env, msg, 'shifts'));
  } else {
    sendTelegramNotification(c.env, msg, 'shifts');
  }

  return c.json(result.success ? result : { success: true, message: `Clocked in successfully`, shift: shiftObj }, 200);
});

app.post('/api/staff/clock-out', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { pin, notes, staffId, shift } = body;
  const result = store.clockOut(pin || '', notes || '', staffId);

  let shiftRecord: any = null;
  let staffName = result.staff?.name || 'Staff';

  if (c.env?.DB) {
    await ensureLogsTable(c.env.DB);
    try {
      let staffRow: any = null;
      if (staffId) {
        staffRow = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(staffId).first();
      }
      if (!staffRow && pin) {
        staffRow = await c.env.DB.prepare('SELECT * FROM staff WHERE pin = ? OR LOWER(pin) = LOWER(?)').bind(pin, pin).first();
      }

      const dbStaffId = staffRow ? (staffRow.id as string) : (result.staff?.id || staffId);
      if (staffRow?.name) staffName = staffRow.name as string;

      if (dbStaffId) {
        let activeDbShift: any = null;
        if (shift?.id) {
          activeDbShift = await c.env.DB.prepare('SELECT * FROM shifts WHERE id = ?').bind(shift.id).first();
        }
        if (!activeDbShift) {
          activeDbShift = await c.env.DB.prepare('SELECT * FROM shifts WHERE staff_id = ? AND clock_out IS NULL ORDER BY created_at DESC LIMIT 1').bind(dbStaffId).first();
        }

        const now = new Date().toISOString();
        const clockOutTime = shift?.clockOut || now;

        if (activeDbShift) {
          const clockInTime = activeDbShift.clock_in || activeDbShift.clockIn;
          const hourlyRate = (staffRow?.hourly_rate as number) || (result.staff?.hourlyRate as number) || 18.5;
          const diffMs = new Date(clockOutTime).getTime() - new Date(clockInTime).getTime();
          const diffHours = shift?.totalHours || Math.max(0.1, Number((diffMs / (1000 * 60 * 60)).toFixed(2)));
          const totalPay = shift?.totalPay || Number((diffHours * hourlyRate).toFixed(2));
          const combinedNotes = notes ? (activeDbShift.notes ? `${activeDbShift.notes} | ${notes}` : notes) : (activeDbShift.notes || '');

          await c.env.DB.prepare(
            `UPDATE shifts SET clock_out = ?, total_hours = ?, total_pay = ?, notes = ? WHERE id = ?`
          ).bind(
            clockOutTime,
            diffHours,
            totalPay,
            combinedNotes,
            activeDbShift.id
          ).run();

          await c.env.DB.prepare(
            `INSERT INTO logs (employee_name, action, timestamp) VALUES (?, ?, ?)`
          ).bind(staffName, 'out', clockOutTime).run();

          shiftRecord = {
            id: activeDbShift.id,
            staffId: dbStaffId,
            clockIn: clockInTime,
            clockOut: clockOutTime,
            totalHours: diffHours,
            totalPay,
            notes: combinedNotes
          };
        }
      }
    } catch (e) {
      console.warn('D1 Update Error (clock-out):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  const shiftToReport = shiftRecord || result.shift || shift;
  if (shiftToReport) {
    const msg = (ctx: FormatContext) => formatShiftMessage('out', staffName, shiftToReport, ctx);
    if (c.executionCtx?.waitUntil) {
      c.executionCtx.waitUntil(sendTelegramNotification(c.env, msg, 'shifts'));
    } else {
      sendTelegramNotification(c.env, msg, 'shifts');
    }
  }

  return c.json(
    (result.success || shiftRecord)
      ? { success: true, message: result.message || `Goodbye, ${staffName}! Clocked out successfully.`, shift: shiftRecord || result.shift }
      : { success: false, message: result.message || 'Clock out failed' },
    (result.success || shiftRecord) ? 200 : 400
  );
});

app.get('/api/staff/shifts', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM shifts ORDER BY created_at DESC').all();
      return c.json({ source: 'd1_database', data: mapRows((results || []) as Record<string, unknown>[]) });
    } catch (e) {
      console.warn('D1 Query Error (shifts):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  const shifts = store.getShifts();
  return c.json({ data: shifts });
});

app.post('/api/staff/shifts', async (c) => {
  const body = await c.req.json();
  const newShift = store.createShift(body);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(
        `INSERT INTO shifts (id, staff_id, clock_in, clock_out, total_hours, total_pay, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        newShift.id,
        newShift.staffId,
        newShift.clockIn,
        newShift.clockOut || null,
        newShift.totalHours || 0.0,
        newShift.totalPay || 0.0,
        newShift.notes || '',
        newShift.createdAt
      ).run();
    } catch (e) {
      console.warn('D1 Insert Error (shifts):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Shift logged', data: newShift });
});

app.put('/api/staff/shifts/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const current = c.env?.DB ? await c.env.DB.prepare('SELECT * FROM shifts WHERE id = ?').bind(id).first() : null;
  const updated = current ? { ...mapRow(current as Record<string, unknown>), ...body } : store.updateShift(id, body);

  if (c.env?.DB && updated) {
    try {
      await c.env.DB.prepare(
        `UPDATE shifts SET clock_in = ?, clock_out = ?, total_hours = ?, total_pay = ?, notes = ? WHERE id = ?`
      ).bind(
        updated.clockIn,
        updated.clockOut || null,
        updated.totalHours || 0.0,
        updated.totalPay || 0.0,
        updated.notes || '',
        id
      ).run();
    } catch (e) {
      console.warn('D1 Update Error (shifts):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : !!updated, data: updated });
});

app.delete('/api/staff/shifts/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteShift(id);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('DELETE FROM shifts WHERE id = ?').bind(id).run();
    } catch (e) {
      console.warn('D1 Delete Error (shifts):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : deleted });
});

app.get('/api/logs', async (c) => {
  if (c.env?.DB) {
    await ensureLogsTable(c.env.DB);
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM logs ORDER BY timestamp DESC').all();
      return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
    } catch (e) {
      console.warn('D1 Query Error (logs):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  return c.json({ source: 'store', data: [] });
});

// --- 4. Orders & POS Sales Routes ---
app.get('/api/orders', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM orders ORDER BY createdAt DESC').all();
      if (results) {
        return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
      }
    } catch (e) {
      console.warn('D1 Query Error (orders):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  const orders = store.getOrders();
  return c.json({ source: 'store', data: orders });
});

app.get('/api/order-items', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM order_items').all();
      if (results) {
        return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
      }
    } catch (e) {
      console.warn('D1 Query Error (order_items):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  const orderItems = store.getOrderItems();
  return c.json({ source: 'store', data: orderItems });
});

const ORDER_TYPES = ['dine_in', 'takeout', 'pickup'];
const STAFF_PAYMENT_METHODS = ['cash', 'card', 'qr_pay', 'google_pay', 'online', 'bank_transfer'];
const round2 = (value: number) => Number(value.toFixed(2));

/**
 * Checks order lines against the menu and prices them from it, in place. Staff may add custom lines and discount single lines;
 * the public pays menu prices, less any running promotion, and picks an option from every group. When an order is edited, its `existing` lines may stay
 * even if the item has since sold out or left the menu.
 */
async function priceOrderItems(c: Context<Env>, items: any[], authed: boolean, existing = new Set<string>(), promotions?: { list: Promotion[]; timeZone: string }): Promise<{ error: Response } | { subtotal: number; lineDiscounts: number }> {
  const fail = (message: string, status: 400 | 409 = 400) => ({ error: c.json({ success: false, message }, status) });
  if (!Array.isArray(items) || items.length === 0 || items.some((item: any) =>
    !item || typeof item.menuItemId !== 'string' || !item.menuItemId || !Number.isInteger(item.quantity) || item.quantity < 1 ||
    !Number.isFinite(item.unitPrice) || item.unitPrice < 0 || !Array.isArray(item.variants) ||
    (item.discountAmount !== undefined && !Number.isFinite(item.discountAmount))
  )) return fail('Please check the items in your order.');
  if (items.length > 100) return fail('Invalid order details.');
  await ensureMenuColumns(c.env.DB);
  for (const item of items) {
    if (item.quantity > 100) return fail('Maximum quantity is 100.');
    const row = await c.env.DB.prepare('SELECT * FROM menu_items WHERE id = ?').bind(item.menuItemId).first();
    if (!row && authed && (/^(custom-|manual-inc-)/.test(item.menuItemId) || existing.has(item.menuItemId))) {
      if (typeof item.itemName !== 'string' || !item.itemName.trim() || item.itemName.length > 200) return fail('Please check the items in your order.');
      continue;
    }
    if (!row || (!row.is_in_stock && !existing.has(item.menuItemId))) return fail('An item is no longer available.', 409);
    // Items in a private category are for staff orders only.
    if (!authed && (await c.env.DB.prepare('SELECT is_private FROM categories WHERE id = ?').bind(row.category_id).first<{ is_private: number }>())?.is_private) return fail('An item is no longer available.', 409);
    const { results } = await c.env.DB.prepare('SELECT * FROM menu_variants WHERE menu_item_id = ?').bind(item.menuItemId).all();
    const groups = new Set<string>();
    const selected = [];
    for (const requested of item.variants) {
      const variant = results.find(v => v.id === requested?.id || (typeof requested === 'string' && (v.id === requested || v.name === requested || `${v.group_name}: ${v.name}` === requested)));
      if (!variant || groups.has(String(variant.group_name))) return fail('Invalid item options.');
      groups.add(String(variant.group_name)); selected.push(mapRow(variant));
    }
    if (!authed) for (const variant of results) if (!groups.has(String(variant.group_name))) return fail('Please select an option from each group.');
    const submittedPrice = item.unitPrice;
    item.itemName = row.name;
    item.unitPrice = round2(Number(row.base_price) + selected.reduce((sum, v) => sum + Number(v.priceModifier), 0));
    if (!authed && Math.abs(submittedPrice - item.unitPrice) > 0.005) return fail('Prices have changed. Review your order and try again.', 409);
    item.variants = selected;
    if (promotions) {
      const best = bestPromotion(promotions.list, { id: String(row.id), categoryId: String(row.category_id) }, item.unitPrice, new Date(), promotions.timeZone);
      item.promotionDiscount = best ? promotionLineDiscount(best.unitDiscount, item.quantity) : 0;
    }
  }
  // A line discount is for the whole line, not each unit, and never more than the line.
  // The public's only discounts are running promotions. A line priced with a promotion that has since ended asks for a review.
  for (const item of items) {
    const discount = authed ? round2(Number(item.discountAmount || 0)) : round2(Number(item.promotionDiscount || 0));
    if (!authed && item.promotionId && Math.abs(Number(item.discountAmount || 0) - discount) > 0.005) return fail('Prices have changed. Review your order and try again.', 409);
    delete item.promotionDiscount; delete item.promotionId;
    if (discount < 0 || discount > round2(item.unitPrice * item.quantity)) return fail(`The discount on ${item.itemName} is more than the item costs.`);
    item.discountAmount = discount;
  }
  return {
    subtotal: round2(items.reduce((sum: number, item: any) => sum + item.unitPrice * item.quantity, 0)),
    lineDiscounts: round2(items.reduce((sum: number, item: any) => sum + item.discountAmount, 0))
  };
}

/**
 * Totals for priced lines. `discountAmount` is the order's whole discount: every line discount, plus any taken off the whole order.
 * Orders without line discounts send the same value as before line discounts existed.
 */
function orderTotals(c: Context<Env>, priced: { subtotal: number; lineDiscounts: number }, discountInput: unknown, taxRate: number) {
  const discountAmount = round2(Number(discountInput || 0));
  if (!Number.isFinite(discountAmount) || discountAmount < priced.lineDiscounts || discountAmount > priced.subtotal) return { error: c.json({ success: false, message: 'Invalid discount.' }, 400) };
  const taxAmount = round2(Math.max(0, priced.subtotal - discountAmount) * taxRate / 100);
  if (!Number.isFinite(taxAmount) || taxAmount < 0) throw new Error('Invalid configured tax rate');
  return { subtotal: priced.subtotal, discountAmount, taxAmount, totalAmount: round2(priced.subtotal - discountAmount + taxAmount) };
}

/**
 * Every material an order's lines need: recipe quantities, plus what each chosen option adds (positive) or replaces
 * (negative). Options are read from the line's stored JSON; older lines stored plain names, which match no option ID.
 * Binds the order ID twice.
 */
const ORDER_NEEDS = `
  SELECT r.stock_item_id, r.quantity_required * oi.quantity AS quantity FROM recipes r JOIN order_items oi ON oi.menu_item_id = r.menu_item_id
    WHERE oi.order_id = ? AND r.quantity_required > 0
  UNION ALL
  SELECT vr.stock_item_id, vr.quantity_delta * oi.quantity FROM order_items oi
    JOIN json_each(CASE WHEN json_valid(oi.variants_json) THEN oi.variants_json ELSE '[]' END) j
    JOIN variant_recipes vr ON vr.variant_id = CASE WHEN j.type = 'object' THEN json_extract(j.value, '$.id') ELSE j.value END
    WHERE oi.order_id = ?`;

const loyaltySync = async (db: D1Database, orderId: string) => {
  try { await syncOrderLoyalty(db, orderId); } catch (e) { console.warn('Club balance sync failed:', e); }
};

const insertOrderItems = (db: D1Database, orderId: string, items: any[]) => items.map((item, index) => db.prepare(
  `INSERT INTO order_items (id, order_id, menu_item_id, item_name, quantity, unit_price, variants_json, discount_amount, item_total, for_person)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
).bind(
  `${orderId}-item-${index}`, orderId, item.menuItemId, item.itemName,
  item.quantity, item.unitPrice, JSON.stringify(item.variants), item.discountAmount,
  round2(item.unitPrice * item.quantity - item.discountAmount),
  typeof item.forPerson === 'string' ? item.forPerson.trim().slice(0, 40) : ''
));

app.post('/api/orders', async (c) => {
  const body = await c.req.json();
  if (!Array.isArray(body.items) || body.items.length === 0) return c.json({ success: false, message: 'Please check the items in your order.' }, 400);

  if (!c.env.SESSION_SECRET) return c.json({ success: false, message: 'Ordering is not configured.' }, 503);
  const authed = c.get('authed');
  if (!c.env?.DB) return c.json({ success: false, message: 'Ordering is unavailable until the database is configured.' }, 503);
  if (body.id && (typeof body.id !== 'string' || !/^(public|ord)-[0-9a-f-]{36}$/i.test(body.id) || (!authed && !body.id.startsWith('public-')))) return c.json({ success: false, message: 'Invalid order ID.' }, 400);
  body.id ||= `${authed ? 'ord' : 'public'}-${crypto.randomUUID()}`;
  const fingerprintBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({
    items: body.items, customerName: body.customerName, customerId: body.customerId, orderType: body.orderType, paymentMethod: body.paymentMethod, discountAmount: body.discountAmount || 0,
    // Fields added later join only when sent, so retries of orders queued by an older till still match.
    ...(body.tipAmount ? { tipAmount: body.tipAmount } : {}), ...(body.pickupAt ? { pickupAt: body.pickupAt } : {}),
    ...(body.guestNote ? { guestNote: body.guestNote } : {}),
    ...(body.clubPhone ? { clubPhone: body.clubPhone } : {}), ...(body.loyalty ? { loyalty: body.loyalty } : {})
  })));
  const fingerprint = Array.from(new Uint8Array(fingerprintBytes), byte=>byte.toString(16).padStart(2,'0')).join('');
  const replay = async () => {
    const row = await c.env.DB.prepare('SELECT o.*, r.fingerprint FROM orders o LEFT JOIN order_requests r ON r.id=o.id WHERE o.id=?').bind(body.id).first();
    if (!row) return null;
    if (row.fingerprint !== fingerprint) return c.json({ success: false, message: 'This request ID already belongs to another order.' }, 409);
    delete row.fingerprint;
    return c.json({ success: true, data: { ...mapRow(row as Record<string,unknown>), trackingToken: await trackingToken(body.id, c.env.SESSION_SECRET) } });
  };
  const previous = await replay(); if (previous) return previous;
  const configRow = await c.env.DB.prepare('SELECT * FROM settings WHERE id = ?').bind('cafe_config').first();
  if (!configRow) return c.json({ success: false, message: 'Café settings are unavailable.' }, 503);
  const config = mapRow(configRow as Record<string, unknown>);
  if (!authed && !getOpeningStatus(String(config.openHours), new Date(), String(config.timeZone || 'Asia/Tehran')).isOpen) {
    return c.json({ success: false, message: 'The café is closed. Please order during opening hours.' }, 409);
  }
  if (!ORDER_TYPES.includes(body.orderType) || !(authed ? STAFF_PAYMENT_METHODS : ['cash','card']).includes(body.paymentMethod)) {
    return c.json({ success: false, message: 'Invalid order details.' }, 400);
  }
  const timeZone = String(config.timeZone || 'Asia/Tehran');
  const priced = await priceOrderItems(c, body.items, authed, new Set(), authed ? undefined : { list: await activePromotions(c.env.DB), timeZone });
  if ('error' in priced) return priced.error;
  const totals = orderTotals(c, priced, authed ? body.discountAmount : priced.lineDiscounts, Number(config.taxRate));
  if ('error' in totals) return totals.error;
  if (body.customerName && (typeof body.customerName !== 'string' || body.customerName.length > 100)) return c.json({ success: false, message: 'Customer name is too long.' }, 400);
  if (authed && body.createdAt && !Number.isFinite(Date.parse(body.createdAt))) return c.json({ success: false, message: 'Invalid order date.' }, 400);
  // Tips are staff-entered at the till, never taxed, and kept out of the order total.
  const tipAmount = authed ? round2(Number(body.tipAmount || 0)) : 0;
  if (!Number.isFinite(tipAmount) || tipAmount < 0 || tipAmount > 1e9) return c.json({ success: false, message: 'Enter a tip of zero or more.' }, 400);
  let pickupAt: string | null = null;
  if (body.pickupAt !== undefined && body.pickupAt !== null && body.pickupAt !== '') {
    if (body.orderType !== 'pickup') return c.json({ success: false, message: 'Only pickup orders have a pickup time.' }, 400);
    const slot = (await availablePickupSlots(c.env.DB, configRow as Record<string, unknown>)).slots.find(s => s.at === body.pickupAt);
    if (!slot) return c.json({ success: false, message: 'That pickup time is no longer available. Choose another.' }, 409);
    if (slot.remaining < 1) return c.json({ success: false, message: 'That pickup time is full. Choose another.' }, 409);
    pickupAt = slot.at;
  }
  // Staff link orders to club members and the order keeps the member's name as it was at the time. A public order is linked
  // to the member with the phone number given at checkout, so it collects stamps, but keeps the name the customer typed.
  // A customer signed in with CHTH ID is linked without typing a phone.
  const signedIn = authed ? null : await memberFromSession(c);
  const member = authed && body.customerId
    ? await c.env.DB.prepare('SELECT id, name FROM customers WHERE id = ?').bind(String(body.customerId)).first<{ id: string; name: string }>()
    : signedIn ?? (!authed && body.clubPhone ? await c.env.DB.prepare('SELECT id, name FROM customers WHERE phone = ?').bind(normalizePhone(body.clubPhone)).first<{ id: string; name: string }>() : null);
  if (authed && body.customerId && !member) return c.json({ success: false, message: 'This club member no longer exists. Pick them again.' }, 400);
  if (body.id && (typeof body.id !== 'string' || !/^[a-zA-Z0-9-]{16,100}$/.test(body.id))) return c.json({ success: false, message: 'Invalid order ID.' }, 400);
  const guestNote = !authed && typeof body.guestNote === 'string' ? body.guestNote.trim().slice(0, 280) : '';
  const orderData = {
    id: body.id || `ord-${crypto.randomUUID()}`,
    // Staff tills number orders themselves, so one taken offline keeps the number on its ticket.
    orderNumber: authed && typeof body.orderNumber === 'string' && /^#[0-9A-F]{8}$/.test(body.orderNumber) ? body.orderNumber : `#${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    customerName: (authed ? member?.name : '') || body.customerName || signedIn?.name || 'Guest Customer',
    customerId: member?.id || null,
    orderType: body.orderType || 'dine_in',
    ...totals,
    tipAmount,
    pickupAt,
    guestNote,
    paymentMethod: body.paymentMethod || 'card',
    status: authed && body.status === 'completed' ? 'completed' : 'pending',
    createdAt: authed && body.createdAt ? new Date(body.createdAt).toISOString() : new Date().toISOString()
  };
  const redemption = authed ? await redemptionStatement(c.env.DB, orderData.id, orderData.customerId, body.loyalty) : { statement: null, minimumDiscount: 0 };
  if ('error' in redemption) return c.json({ success: false, message: redemption.error }, 400);
  if (totals.discountAmount + 0.005 < redemption.minimumDiscount) return c.json({ success: false, message: 'The discount must cover the points used.' }, 400);

  if (c.env?.DB) {
    try {
      const existing = await replay(); if (existing) return existing;
      // D1 batch is transactional: a failed item insert rolls back the whole order.
      // A strict order INSERT also makes concurrent retries of the same ID safe.
      const statements = [c.env.DB.prepare(
        `INSERT INTO orders (id, order_number, customer_name, customer_id, order_type, subtotal, tax_amount, discount_amount, total_amount, payment_method, status, createdAt, tip_amount, pickup_at, guest_note)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        orderData.id, orderData.orderNumber, orderData.customerName, orderData.customerId, orderData.orderType,
        orderData.subtotal, orderData.taxAmount, orderData.discountAmount,
        orderData.totalAmount, orderData.paymentMethod, orderData.status, orderData.createdAt, orderData.tipAmount, orderData.pickupAt, orderData.guestNote
      )];
      statements.push(...insertOrderItems(c.env.DB, orderData.id, body.items));
      statements.push(c.env.DB.prepare('INSERT INTO order_requests (id,fingerprint) VALUES (?,?)').bind(orderData.id,fingerprint));
      statements.push(c.env.DB.prepare(`INSERT INTO inventory_movements (id,stock_item_id,kind,quantity,notes,order_id,created_at)
        SELECT ? || '-' || n.stock_item_id, n.stock_item_id, 'consumption', -SUM(n.quantity), 'Order ingredients', ?, ?
        FROM (${ORDER_NEEDS}) n JOIN stock_items s ON s.id = n.stock_item_id GROUP BY n.stock_item_id HAVING SUM(n.quantity) > 0.000001`).bind(orderData.id, orderData.id, orderData.createdAt, orderData.id, orderData.id));
      if (redemption.statement) statements.push(redemption.statement);
      await c.env.DB.batch(statements);
      if (orderData.status === 'completed') await loyaltySync(c.env.DB, orderData.id);
    } catch (error) {
      // Another request may have committed this same order while this batch waited.
      try {
        const existing = await replay(); if (existing) return existing;
      } catch {}
      console.warn('D1 order transaction failed:', error);
      return c.json({ success: false, message: String(error).includes('Insufficient stock') ? 'There are not enough ingredients for this order. Please change your order or ask staff.' : 'Your order could not be saved. Please try again.' }, String(error).includes('Insufficient stock') ? 409 : 503);
    }
  } else {
    const existing = store.getOrders().find(order => order.id === orderData.id);
    if (existing) return c.json({ success: true, data: existing });
    store.recordConfirmedOrder(orderData, body.items);
  }

  const msg = (ctx: FormatContext) => formatSaleMessage(orderData, body.items, ctx);
  if (c.executionCtx?.waitUntil) {
    c.executionCtx.waitUntil(sendTelegramNotification(c.env, msg, 'sales'));
  } else {
    void sendTelegramNotification(c.env, msg, 'sales');
  }
  return c.json({ success: true, message: 'Order received', data: { ...orderData, trackingToken: await trackingToken(orderData.id, c.env.SESSION_SECRET) } });
});

app.delete('/api/orders/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteOrder(id);

  if (c.env?.DB) {
    try {
      if (!await c.env.DB.prepare('SELECT id FROM orders WHERE id = ?').bind(id).first()) return c.json({ success: false, message: 'Order not found.' }, 404);
      // Deleting returns whatever the order still holds (cancelling does not), netting out earlier returns.
      // The movements keep the order ID as an audit trail after the order row is gone.
      const now = new Date().toISOString();
      await c.env.DB.batch([
        c.env.DB.prepare(`INSERT INTO inventory_movements (id,stock_item_id,kind,quantity,notes,order_id,created_at)
          SELECT 'delete-' || m.order_id || '-' || m.stock_item_id, m.stock_item_id, 'return', -SUM(m.quantity), 'Order deleted', m.order_id, ?
          FROM inventory_movements m JOIN stock_items s ON s.id = m.stock_item_id
          WHERE m.order_id = ? GROUP BY m.stock_item_id HAVING SUM(m.quantity) < -0.000001`).bind(now, id),
        c.env.DB.prepare('DELETE FROM order_items WHERE order_id = ?').bind(id),
        c.env.DB.prepare('DELETE FROM order_requests WHERE id = ?').bind(id),
        c.env.DB.prepare('DELETE FROM orders WHERE id = ?').bind(id)
      ]);
      await loyaltySync(c.env.DB, id);
    } catch (e) {
      console.warn('D1 Delete Error (orders):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : deleted });
});

// Staff change an order's lines, discounts and details at any stage before it is cancelled; the panel only until it is completed.
// Ingredients follow the change: a bigger order takes more from stock, a smaller one returns the difference.
app.put('/api/orders/:id', async c => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, unknown>>();
  if (!order) return c.json({ success: false, message: 'Order not found.' }, 404);
  if (order.status === 'cancelled') return c.json({ success: false, message: 'A cancelled order cannot be changed.' }, 409);
  if (order.status === 'completed' && c.get('workspace') === 'panel') return c.json({ success: false, message: 'Only an admin can change a completed order.' }, 403);
  if (!ORDER_TYPES.includes(body.orderType) || !STAFF_PAYMENT_METHODS.includes(body.paymentMethod)) return c.json({ success: false, message: 'Invalid order details.' }, 400);
  if (body.customerName !== undefined && (typeof body.customerName !== 'string' || body.customerName.length > 100)) return c.json({ success: false, message: 'Customer name is too long.' }, 400);
  const { results: currentItems } = await c.env.DB.prepare('SELECT menu_item_id FROM order_items WHERE order_id = ?').bind(id).all<{ menu_item_id: string }>();
  const priced = await priceOrderItems(c, body.items, true, new Set(currentItems.map(item => item.menu_item_id)));
  if ('error' in priced) return priced.error;
  const config = await c.env.DB.prepare('SELECT tax_rate FROM settings WHERE id = ?').bind('cafe_config').first<{ tax_rate: number }>();
  if (!config) return c.json({ success: false, message: 'Café settings are unavailable.' }, 503);
  const totals = orderTotals(c, priced, body.discountAmount, Number(config.tax_rate));
  if ('error' in totals) return totals.error;
  const member = body.customerId ? await c.env.DB.prepare('SELECT id, name FROM customers WHERE id = ?').bind(String(body.customerId)).first<{ id: string; name: string }>() : null;
  if (body.customerId && !member) return c.json({ success: false, message: 'This club member no longer exists. Pick them again.' }, 400);
  const tipAmount = body.tipAmount === undefined ? Number(order.tip_amount || 0) : round2(Number(body.tipAmount));
  if (!Number.isFinite(tipAmount) || tipAmount < 0 || tipAmount > 1e9) return c.json({ success: false, message: 'Enter a tip of zero or more.' }, 400);
  const updated = {
    ...mapRow(order),
    customerName: member?.name || body.customerName?.trim() || 'Walk-in',
    customerId: member?.id || null,
    orderType: body.orderType,
    paymentMethod: body.paymentMethod,
    ...totals,
    tipAmount
  };
  const now = new Date().toISOString();
  try {
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE orders SET customer_name = ?, customer_id = ?, order_type = ?, payment_method = ?, subtotal = ?, tax_amount = ?, discount_amount = ?, total_amount = ?, tip_amount = ? WHERE id = ?')
        .bind(updated.customerName, updated.customerId, updated.orderType, updated.paymentMethod, totals.subtotal, totals.taxAmount, totals.discountAmount, totals.totalAmount, tipAmount, id),
      c.env.DB.prepare('DELETE FROM order_items WHERE order_id = ?').bind(id),
      ...insertOrderItems(c.env.DB, id, body.items),
      // What the new lines need, less what the order already holds: negative takes more stock, positive returns some.
      // Materials deleted since are skipped, as when an order is deleted.
      c.env.DB.prepare(`INSERT INTO inventory_movements (id,stock_item_id,kind,quantity,notes,order_id,created_at)
        SELECT ? || '-' || d.stock_item_id, d.stock_item_id, CASE WHEN d.delta < 0 THEN 'consumption' ELSE 'return' END, d.delta, 'Order edited', ?, ?
        FROM (
          SELECT u.stock_item_id, SUM(u.quantity) AS delta FROM (
            SELECT n.stock_item_id, -MAX(0, SUM(n.quantity)) AS quantity FROM (${ORDER_NEEDS}) n GROUP BY n.stock_item_id
            UNION ALL
            SELECT m.stock_item_id, -m.quantity FROM inventory_movements m WHERE m.order_id = ?
          ) u JOIN stock_items s ON s.id = u.stock_item_id
          GROUP BY u.stock_item_id HAVING ABS(SUM(u.quantity)) > 0.000001
        ) d`).bind(`edit-${crypto.randomUUID()}`, id, now, id, id, id)
    ]);
  } catch (error) {
    if (String(error).includes('Insufficient stock')) return c.json({ success: false, message: 'There are not enough ingredients for this change. Nothing was changed.' }, 409);
    throw error;
  }
  await loyaltySync(c.env.DB, id);
  const { results: items } = await c.env.DB.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(id).all();
  return c.json({ success: true, data: { order: updated, items: mapRows(items as Record<string, unknown>[]) } });
});

app.put('/api/orders/:id/status', async (c) => {
  const id = c.req.param('id');
  const { status } = await c.req.json();
  if (!['pending','preparing','ready','completed','cancelled'].includes(status)) return c.json({ success: false, message: 'Invalid order status.' }, 400);
  const updated = store.updateOrderStatus(id, status);

  if (c.env?.DB) {
    try {
      const before = await c.env.DB.prepare('SELECT status FROM orders WHERE id = ?').bind(id).first<{ status: string }>();
      await c.env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?').bind(status, id).run();
      await loyaltySync(c.env.DB, id);
      if (before && before.status !== status) {
        const announce = announceOrderStatus(c.env, id, status, new URL(c.req.url).origin);
        try { c.executionCtx.waitUntil(announce); } catch { await announce; }
      }
    } catch (e) {
      console.warn('D1 Update Error (orders):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : !!updated, data: updated });
});


// --- 5. Expenses & Financial Analytics Routes ---
app.get('/api/expenses', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM expenses ORDER BY created_at DESC').all();
      if (results) {
        return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
      }
    } catch (e) {
      console.warn('D1 Query Error (expenses):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  const expenses = store.getExpenses();
  return c.json({ data: expenses });
});

app.post('/api/expenses', async (c) => {
  const body = await c.req.json();

  // If the body already has a pre-computed id (sent from client store.createExpense),
  // use it directly. Otherwise fall back to creating via the in-memory store.
  let expenseData: any;
  if (body.id && body.createdAt) {
    expenseData = body;
  } else {
    expenseData = store.createExpense(body);
  }

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(
        `INSERT OR REPLACE INTO expenses (id, category, description, amount, date, payment_method, logged_by_staff_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        expenseData.id,
        expenseData.category,
        expenseData.description,
        expenseData.amount,
        expenseData.date,
        expenseData.paymentMethod,
        expenseData.loggedByStaffId || null,
        expenseData.createdAt
      ).run();
    } catch (e) {
      console.warn('D1 Insert Error (expenses):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Expense logged successfully', data: expenseData });
});

app.delete('/api/expenses/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteExpense(id);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('DELETE FROM expenses WHERE id = ?').bind(id).run();
    } catch (e) {
      console.warn('D1 Delete Error (expenses):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : deleted });
});

app.get('/api/analytics', async c => {
  const db = c.env.DB;
  const sales = await db.prepare("SELECT COALESCE(SUM(total_amount),0) AS revenue, COUNT(*) AS count FROM orders WHERE status='completed'").first();
  const costs = await db.prepare('SELECT COALESCE(SUM(amount),0) AS total FROM expenses').first();
  const wages = await db.prepare('SELECT COALESCE(SUM(total_pay),0) AS total FROM shifts').first();
  const categories = (await db.prepare('SELECT category, SUM(amount) AS total FROM expenses GROUP BY category').all()).results;
  const totalSalesRevenue=Number(sales?.revenue || 0),totalOrdersCount=Number(sales?.count || 0),totalManualExpenses=Number(costs?.total || 0),totalLaborWages=Number(wages?.total || 0);
  const combinedExpenses=totalManualExpenses+totalLaborWages,netProfit=totalSalesRevenue-combinedExpenses;
  const categoryTotals=Object.fromEntries(categories.map(row=>[String(row.category),Number(row.total)]));
  categoryTotals['Labor Wages (Staff)']=(categoryTotals['Labor Wages (Staff)'] || 0)+totalLaborWages;
  return c.json({data:{totalSalesRevenue,totalOrdersCount,totalManualExpenses,totalLaborWages,combinedExpenses,netProfit,profitMargin:totalSalesRevenue?Number((netProfit/totalSalesRevenue*100).toFixed(1)):0,averageOrderValue:totalOrdersCount?Number((totalSalesRevenue/totalOrdersCount).toFixed(2)):0,categoryTotals}});
});

// --- 6. Task Manager Routes ---
app.get('/api/tasks', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare('SELECT * FROM tasks ORDER BY created_at DESC').all();
      if (results) {
        return c.json({ source: 'd1_database', data: mapRows(results as Record<string, unknown>[]) });
      }
    } catch (e) {
      console.warn('D1 Query Error (tasks):', e);
      return c.json({ success: false, message: 'Data is temporarily unavailable. Please try again.' }, 503);
    }
  }
  const tasks = store.getTasks();
  return c.json({ data: tasks });
});

app.post('/api/tasks', async (c) => {
  const body = await c.req.json();

  // If the body already has a pre-computed id (sent from client store.createTask),
  // use it directly. Otherwise fall back to creating via the in-memory store.
  let taskData: any;
  if (body.id && body.createdAt) {
    taskData = body;
  } else {
    taskData = store.createTask(body);
  }

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(
        `INSERT OR REPLACE INTO tasks (id, title, description, category, priority, status, assigned_staff_id, due_date, completed_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        taskData.id,
        taskData.title,
        taskData.description,
        taskData.category,
        taskData.priority,
        taskData.status,
        taskData.assignedStaffId || null,
        taskData.dueDate || '',
        taskData.completedAt || null,
        taskData.createdAt
      ).run();
    } catch (e) {
      console.warn('D1 Insert Error (tasks):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: true, message: 'Task created', data: taskData });
});

app.put('/api/tasks/:id/status', async (c) => {
  const id = c.req.param('id');
  const { status } = await c.req.json();
  const updated = store.updateTaskStatus(id, status);

  if (c.env?.DB) {
    try {
      const now = status === 'completed' ? new Date().toISOString() : null;
      await c.env.DB.prepare('UPDATE tasks SET status = ?, completed_at = ? WHERE id = ?').bind(status, now, id).run();
    } catch (e) {
      console.warn('D1 Update Error (tasks):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  if (status === 'completed' && updated) {
    const staffName = updated.assignedStaffId ? (store.getStaff().find(s => s.id === updated.assignedStaffId)?.name) : undefined;
    const msg = (ctx: FormatContext) => formatTaskMessage(updated, staffName, ctx);
    if (c.executionCtx?.waitUntil) {
      c.executionCtx.waitUntil(sendTelegramNotification(c.env, msg, 'tasks'));
    } else {
      sendTelegramNotification(c.env, msg, 'tasks');
    }
  }

  return c.json({ success: c.env?.DB ? true : !!updated, data: updated });
});

app.delete('/api/tasks/:id', async (c) => {
  const id = c.req.param('id');
  const deleted = store.deleteTask(id);

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(id).run();
    } catch (e) {
      console.warn('D1 Delete Error (tasks):', e);
      return c.json({ success: false, message: 'The change could not be saved. Please try again.' }, 503);
    }
  }

  return c.json({ success: c.env?.DB ? true : deleted });
});

app.get('/api/kv-cache', async (c) => {
  const snapshot = store.getKVCache();
  return c.json({ data: snapshot });
});

// --- Telegram Test & Daily Financial Report ---
app.post('/api/telegram/test', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { botToken, chatId } = body;
  const testMessage = `🤖 <b>TELEGRAM NOTIFICATION TEST</b>\n\nYour Telegram bot is successfully connected to <b>CHTH Cafe Manager</b>!\n\n<i>Timestamp: ${new Date().toLocaleString()}</i>`;

  const result = await sendTelegramNotification(c.env, testMessage, 'sales', { botToken, chatId });
  return c.json(result);
});

app.post('/api/telegram/daily-report', async (c) => {
  const result = await sendDailyReport(c.env, undefined, true);
  return c.json(result);
});

// --- 7. Host-selected SPA fallback; /admin and /panel exist only with CAFE_WORKSPACE_PATHS. ---
app.get('*', async (c) => {
  const workspacePath = /^\/(admin|panel)(\/|$)/.test(c.req.path);
  if (c.req.path.startsWith('/api') || (workspacePath && c.env?.CAFE_WORKSPACE_PATHS !== 'true')) {
    return c.notFound();
  }

  if (c.env?.ASSETS) {
    const assetRes = await c.env.ASSETS.fetch(c.req.raw);
    if (assetRes.status !== 404) {
      return assetRes;
    }
    const indexUrl = new URL('/index.html', c.req.url);
    return c.env.ASSETS.fetch(indexUrl);
  }

  return c.text('Cloudflare Assets Binding Not Configured', 500);
});

export default {
  async fetch(request: Request, env: Env['Bindings'], ctx: ExecutionContext) {
    return app.fetch(request, await withSessionSecret(env), ctx);
  },
  async scheduled(event: any, bindings: Env['Bindings'], ctx: any) {
    const env = await withSessionSecret(bindings);
    if (ctx?.waitUntil) {
      ctx.waitUntil(runScheduledTelegram(env, new Date(event?.scheduledTime || Date.now())));
    } else {
      await runScheduledTelegram(env, new Date(event?.scheduledTime || Date.now()));
    }
  }
};
