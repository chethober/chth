import { hasModulePermission, type ModuleRouter } from '@chth/module-sdk';
import {
  buildThermalReceiptHtml,
  computeClubTier,
  computeDeliveryQuote,
  computePrepForecast,
  computePromotionDiscount,
  computeStampProgress,
  ConsoleSmsProvider,
  generateScheduledSlots,
  isItemAvailableNow,
  normalizePersianPhone,
  normalizeSearchText,
  type DeliveryZoneSpec,
} from './logic.ts';

async function sendTelegramAlert(
  token: string | undefined,
  chatId: string | undefined,
  text: string,
): Promise<void> {
  const t = String(token || '').trim();
  const ch = String(chatId || '').trim();
  if (!t || !ch) return;
  try {
    await fetch(`https://api.telegram.org/bot${t}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: ch, text }),
    });
  } catch {
    // Non-blocking best-effort alert
  }
}

export interface DbPreparedStatement {
  bind(...values: unknown[]): DbPreparedStatement;
  first<T = Record<string, any>>(colName?: string): Promise<T | null>;
  all<T = Record<string, any>>(): Promise<{ results?: T[]; success?: boolean }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface DbHandle {
  prepare(query: string): DbPreparedStatement;
  batch(statements: readonly DbPreparedStatement[]): Promise<unknown[]>;
}

export interface CafeRouteContext {
  env: {
    DB: DbHandle;
    KV?: unknown;
    TELEGRAM_BOT_TOKEN?: string;
    TELEGRAM_CHAT_ID?: string;
    [k: string]: unknown;
  };
  req: {
    url: string;
    raw: Request;
    query(name?: string): any;
    param(name?: string): any;
    json<T = any>(): Promise<T>;
    text(): Promise<string>;
  };
  get(key: string): any;
  json(data: unknown, status?: number, headers?: Record<string, string>): Response;
  text(data: string, status?: number, headers?: Record<string, string>): Response;
  html(data: string, status?: number): Response;
}

type Handler = (c: CafeRouteContext, next?: () => Promise<void>) => Response | Promise<Response | void>;

function requirePermission(allowedSurfaces: readonly ('public' | 'desk' | 'admin')[], permission: string): Handler {
  return async (c, next) => {
    if (c.get('authed') !== true) {
      return c.json({ success: false, message: 'Please sign in.' }, 401);
    }
    const surface = c.get('surface') as 'public' | 'desk' | 'admin';
    if (!allowedSurfaces.includes(surface)) {
      return c.json({ success: false, message: `Requires one of: ${allowedSurfaces.join(', ')}` }, 403);
    }
    const perms = c.get('permissions') as string[] | undefined;
    if (!hasModulePermission(perms, permission)) {
      return c.json({ success: false, message: `Missing permission: ${permission}` }, 403);
    }
    if (next) await next();
  };
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw !== 'string' || !raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const smsProvider = new ConsoleSmsProvider();

async function ensureDefaultBranch(db: DbHandle): Promise<void> {
  const existing = await db.prepare('SELECT id FROM cafe_branches WHERE id = ?').bind('main').first();
  if (!existing) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO cafe_branches (id, name, slug, address, timezone, hours_json, delivery_zones_json, active, updated_at)
         VALUES ('main', 'Main Branch', 'main', '', 'Asia/Tehran', '{"open":"08:00","close":"23:00","prepMinutes":15}', '[{"name":"Central","fee":35000,"minOrder":150000,"freeOver":500000}]', 1, ?)`,
      )
      .bind(new Date().toISOString())
      .run();
  }
}

export function registerCafeRoutes(router: ModuleRouter): void {
  const r = router as {
    get(path: string, ...handlers: Handler[]): void;
    post(path: string, ...handlers: Handler[]): void;
    put(path: string, ...handlers: Handler[]): void;
    patch(path: string, ...handlers: Handler[]): void;
    delete(path: string, ...handlers: Handler[]): void;
  };
  // ---------------- Tables & QR (Legacy Parity + B4) ----------------
  r.get('/tables', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM dining_tables WHERE active = 1 ORDER BY zone, label').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/tables', requirePermission(['admin'], 'cafe.tables.write'), async (c) => {
    const body = (await c.req.json()) as { label?: string; zone?: string; seats?: number; qr_code_slug?: string };
    const label = String(body.label || '').trim();
    if (!label) return c.json({ success: false, message: 'Table label required.' }, 400);
    const id = `tbl_${crypto.randomUUID()}`;
    const slug = String(body.qr_code_slug || `t-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomUUID().slice(0, 4)}`);
    await c.env.DB.prepare('INSERT INTO dining_tables (id, label, zone, seats, qr_code_slug, active) VALUES (?, ?, ?, ?, ?, 1)')
      .bind(id, label, String(body.zone || 'Main'), Math.max(1, Number(body.seats || 4)), slug)
      .run();
    return c.json({ success: true, id, qr_code_slug: slug }, 201);
  });

  r.post('/tables/:id/call', async (c) => {
    const tableId = c.req.param('id');
    const body = (await c.req.json()) as { call_type?: 'waiter' | 'bill'; note?: string };
    const callType = body.call_type === 'bill' ? 'bill' : 'waiter';
    const table = await c.env.DB.prepare('SELECT id, label FROM dining_tables WHERE id = ? OR qr_code_slug = ?')
      .bind(tableId, tableId)
      .first<{ id: string; label: string }>();
    const id = `call_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO cafe_table_calls (id, table_id, table_label, call_type, note, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, table?.id || tableId, table?.label || tableId, callType, String(body.note || '').slice(0, 200), 'open', now, now)
      .run();
    return c.json({ success: true, id, call_type: callType }, 201);
  });

  r.get('/tables/calls', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const { results } = await c.env.DB.prepare("SELECT * FROM cafe_table_calls WHERE status != 'resolved' ORDER BY created_at DESC LIMIT 50").all();
    return c.json({ data: results ?? [] });
  });

  r.put('/tables/calls/:id', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const body = (await c.req.json()) as { status?: string };
    const next = ['open', 'acked', 'resolved'].includes(String(body.status)) ? String(body.status) : 'resolved';
    await c.env.DB.prepare('UPDATE cafe_table_calls SET status = ?, updated_at = ? WHERE id = ?')
      .bind(next, new Date().toISOString(), c.req.param('id'))
      .run();
    return c.json({ success: true, status: next });
  });

  r.post('/tables/transfer', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const body = (await c.req.json()) as { order_id?: string; target_table_id?: string; merge_into_order_id?: string };
    if (!body.order_id || !body.target_table_id) {
      return c.json({ success: false, message: 'order_id and target_table_id required.' }, 400);
    }
    const now = new Date().toISOString();
    if (body.merge_into_order_id && body.merge_into_order_id !== body.order_id) {
      await c.env.DB.batch([
        c.env.DB.prepare('UPDATE order_items SET order_id = ? WHERE order_id = ?').bind(body.merge_into_order_id, body.order_id),
        c.env.DB.prepare("UPDATE orders SET status = 'cancelled', guest_note = 'Merged into another table', updated_at = ? WHERE id = ?").bind(now, body.order_id),
        c.env.DB.prepare('UPDATE kitchen_tickets SET order_id = ?, updated_at = ? WHERE order_id = ?').bind(body.merge_into_order_id, now, body.order_id),
      ]);
      return c.json({ success: true, merged_into: body.merge_into_order_id });
    }
    await c.env.DB.prepare('UPDATE orders SET table_id = ?, updated_at = ? WHERE id = ?').bind(body.target_table_id, now, body.order_id).run();
    await c.env.DB.prepare('UPDATE cafe_online_orders SET table_id = ?, updated_at = ? WHERE order_id = ?').bind(body.target_table_id, now, body.order_id).run();
    return c.json({ success: true, table_id: body.target_table_id });
  });

  // ---------------- KDS (Legacy Parity + Station Routing & Course Firing) ----------------
  r.get('/kds', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const station = c.req.query('station');
    const sql = station && station !== 'all'
      ? "SELECT t.*, COALESCE(kc.course_no, 1) AS course_no, COALESCE(kc.fired, 1) AS fired, COALESCE(kc.table_label, '') AS table_label, COALESCE(kc.branch_id, 'main') AS branch_id FROM kitchen_tickets t LEFT JOIN cafe_kds_courses kc ON kc.ticket_id = t.id WHERE t.status != 'bumped' AND t.station = ? ORDER BY t.created_at ASC LIMIT 100"
      : "SELECT t.*, COALESCE(kc.course_no, 1) AS course_no, COALESCE(kc.fired, 1) AS fired, COALESCE(kc.table_label, '') AS table_label, COALESCE(kc.branch_id, 'main') AS branch_id FROM kitchen_tickets t LEFT JOIN cafe_kds_courses kc ON kc.ticket_id = t.id WHERE t.status != 'bumped' ORDER BY t.created_at ASC LIMIT 100";
    const stmt = station && station !== 'all' ? c.env.DB.prepare(sql).bind(station) : c.env.DB.prepare(sql);
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  r.put('/kds/:id/status', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const body = (await c.req.json()) as { status?: string };
    if (!['queued', 'preparing', 'ready', 'bumped'].includes(String(body.status))) {
      return c.json({ success: false, message: 'Invalid KDS ticket status.' }, 400);
    }
    await c.env.DB.prepare('UPDATE kitchen_tickets SET status = ?, updated_at = ? WHERE id = ?')
      .bind(body.status, new Date().toISOString(), c.req.param('id'))
      .run();
    return c.json({ success: true });
  });

  r.post('/kds/:id/fire', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json().catch(() => ({}))) as { course_no?: number };
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO cafe_kds_courses (ticket_id, course_no, fired, updated_at) VALUES (?, ?, 1, ?) ON CONFLICT(ticket_id) DO UPDATE SET fired = 1, course_no = COALESCE(excluded.course_no, cafe_kds_courses.course_no), updated_at = excluded.updated_at',
    )
      .bind(id, Math.max(1, Number(body.course_no || 1)), now)
      .run();
    await c.env.DB.prepare("UPDATE kitchen_tickets SET status = CASE WHEN status = 'queued' THEN 'preparing' ELSE status END, updated_at = ? WHERE id = ?")
      .bind(now, id)
      .run();
    return c.json({ success: true });
  });

  // ---------------- Branches & Overrides (B2 + B3) ----------------
  r.get('/branches', async (c) => {
    await ensureDefaultBranch(c.env.DB);
    const { results } = await c.env.DB.prepare('SELECT * FROM cafe_branches WHERE active = 1 ORDER BY id').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/branches', requirePermission(['admin'], 'cafe.tables.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, any>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Branch name required.' }, 400);
    const id = String(body.id || `br_${crypto.randomUUID().slice(0, 8)}`);
    const slug = String(body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || id);
    await c.env.DB.prepare(
      `INSERT INTO cafe_branches (id, name, slug, address, phone, timezone, hours_json, holidays_json, delivery_zones_json, printer_name, active, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, address = excluded.address, phone = excluded.phone, hours_json = excluded.hours_json, delivery_zones_json = excluded.delivery_zones_json, printer_name = excluded.printer_name, updated_at = excluded.updated_at`,
    )
      .bind(
        id,
        name,
        slug,
        String(body.address || ''),
        String(body.phone || ''),
        String(body.timezone || 'Asia/Tehran'),
        typeof body.hours === 'object' ? JSON.stringify(body.hours) : String(body.hours_json || '{}'),
        typeof body.holidays === 'object' ? JSON.stringify(body.holidays) : String(body.holidays_json || '[]'),
        typeof body.delivery_zones === 'object' ? JSON.stringify(body.delivery_zones) : String(body.delivery_zones_json || '[]'),
        String(body.printer_name || ''),
        new Date().toISOString(),
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.put('/items/:id/availability', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const itemId = c.req.param('id');
    const body = (await c.req.json()) as {
      branch_id?: string;
      is_sold_out?: boolean | number;
      stock_qty?: number | null;
      price_override?: number | null;
      avail_start?: string;
      avail_end?: string;
      avail_days?: number[];
      station?: string;
    };
    const branchId = String(body.branch_id || 'main');
    const stockQty = body.stock_qty === undefined || body.stock_qty === null ? null : Math.max(0, Math.round(Number(body.stock_qty)));
    const soldOut = stockQty === 0 || body.is_sold_out === true || Number(body.is_sold_out) === 1 ? 1 : 0;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO cafe_branch_overrides (branch_id, catalog_item_id, price_override, is_sold_out, stock_qty, avail_start, avail_end, avail_days_json, station, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(branch_id, catalog_item_id) DO UPDATE SET
         price_override = COALESCE(excluded.price_override, cafe_branch_overrides.price_override),
         is_sold_out = excluded.is_sold_out,
         stock_qty = COALESCE(excluded.stock_qty, cafe_branch_overrides.stock_qty),
         avail_start = COALESCE(NULLIF(excluded.avail_start, ''), cafe_branch_overrides.avail_start),
         avail_end = COALESCE(NULLIF(excluded.avail_end, ''), cafe_branch_overrides.avail_end),
         avail_days_json = excluded.avail_days_json,
         station = COALESCE(NULLIF(excluded.station, ''), cafe_branch_overrides.station),
         updated_at = excluded.updated_at`,
    )
      .bind(
        branchId,
        itemId,
        body.price_override ?? null,
        soldOut,
        stockQty,
        String(body.avail_start || ''),
        String(body.avail_end || ''),
        JSON.stringify(Array.isArray(body.avail_days) ? body.avail_days : []),
        String(body.station || 'bar'),
        now,
      )
      .run();
    if (branchId === 'main') {
      await c.env.DB.prepare('UPDATE catalog_items SET is_in_stock = ?, updated_at = ? WHERE id = ?').bind(soldOut ? 0 : 1, now, itemId).run();
    }
    return c.json({ success: true, is_sold_out: Boolean(soldOut), stock_qty: stockQty });
  });

  r.post('/items/:id/toggle-86', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const itemId = c.req.param('id');
    const body = (await c.req.json().catch(() => ({}))) as { branch_id?: string; is_sold_out?: boolean };
    const branchId = String(body.branch_id || 'main');
    const existing = await c.env.DB.prepare('SELECT is_sold_out FROM cafe_branch_overrides WHERE branch_id = ? AND catalog_item_id = ?')
      .bind(branchId, itemId)
      .first<{ is_sold_out: number }>();
    const coreItem = await c.env.DB.prepare('SELECT is_in_stock FROM catalog_items WHERE id = ?').bind(itemId).first<{ is_in_stock: number }>();
    const currentlyOut = existing ? Number(existing.is_sold_out) === 1 : Number(coreItem?.is_in_stock ?? 1) === 0;
    const nextSoldOut = body.is_sold_out !== undefined ? (body.is_sold_out ? 1 : 0) : (currentlyOut ? 0 : 1);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO cafe_branch_overrides (branch_id, catalog_item_id, is_sold_out, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(branch_id, catalog_item_id) DO UPDATE SET is_sold_out = excluded.is_sold_out, updated_at = excluded.updated_at`,
    )
      .bind(branchId, itemId, nextSoldOut, now)
      .run();
    if (branchId === 'main') {
      await c.env.DB.prepare('UPDATE catalog_items SET is_in_stock = ?, updated_at = ? WHERE id = ?').bind(nextSoldOut ? 0 : 1, now, itemId).run();
    }
    return c.json({ success: true, is_sold_out: Boolean(nextSoldOut) });
  });

  // ---------------- Public Menu, Slots, OTP & Online Orders (B1) ----------------
  r.get('/menu', async (c) => {
    await ensureDefaultBranch(c.env.DB);
    const branchId = String(c.req.query('branch_id') || 'main');
    const q = normalizeSearchText(String(c.req.query('q') || ''));
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const weekday = now.getDay();

    const branches = (await c.env.DB.prepare('SELECT * FROM cafe_branches WHERE active = 1').all()).results ?? [];
    const items = (await c.env.DB.prepare("SELECT * FROM catalog_items WHERE is_active = 1 AND item_type = 'menu_item' ORDER BY display_order, name").all<Record<string, any>>()).results ?? [];
    const menuCatIds = new Set(items.map((i) => String(i.category_id)));
    const allPublicCategories = (await c.env.DB.prepare('SELECT * FROM catalog_categories WHERE is_private = 0 ORDER BY display_order, name').all<Record<string, any>>()).results ?? [];
    const categories = allPublicCategories.filter((cat) => menuCatIds.has(String(cat.id)));
    const itemIdSet = new Set(items.map((i) => String(i.id)));
    const allVariants = (await c.env.DB.prepare('SELECT * FROM catalog_variants ORDER BY group_name, name').all<Record<string, any>>()).results ?? [];
    const variants = allVariants.filter((v) => itemIdSet.has(String(v.catalog_item_id)));
    const promotions = (await c.env.DB.prepare('SELECT * FROM promotions WHERE active = 1 ORDER BY created_at DESC').all<Record<string, any>>()).results ?? [];
    const hasHoursTable = await c.env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'branding_hours'").first().catch(() => null);
    const hours = hasHoursTable
      ? ((await c.env.DB.prepare('SELECT weekday, open_time, close_time, is_closed, note_fa, note_en FROM branding_hours ORDER BY weekday ASC').all<Record<string, any>>()).results ?? [])
      : [];
    const settings = await c.env.DB.prepare(
      'SELECT business_name, tagline, shout_out, logo_url, brand_primary, brand_secondary, appearance_json, open_hours_json, contact_phone, address, city, currency, module_configs_json FROM business_settings WHERE id = ?',
    )
      .bind('business_config')
      .first<Record<string, any>>()
      .catch(() => null);
    const overrides = (await c.env.DB.prepare('SELECT * FROM cafe_branch_overrides WHERE branch_id = ?').bind(branchId).all<Record<string, any>>()).results ?? [];
    const ovMap = new Map(overrides.map((o) => [String(o.catalog_item_id), o]));

    const enriched = items
      .map((item) => {
        const ov = ovMap.get(String(item.id));
        const price = ov?.price_override !== null && ov?.price_override !== undefined ? Number(ov.price_override) : Number(item.base_price);
        const availDays = ov ? parseJsonSafe<number[]>(ov.avail_days_json, []) : [];
        const available = isItemAvailableNow(
          {
            isSoldOut: ov ? Number(ov.is_sold_out) === 1 : Number(item.is_in_stock) === 0,
            stockQty: ov?.stock_qty ?? null,
            availStart: ov?.avail_start || null,
            availEnd: ov?.avail_end || null,
            availDays,
          },
          nowMinutes,
          weekday,
        );
        return {
          ...item,
          effective_price: price,
          is_available: available,
          is_sold_out: !available,
          stock_qty: ov?.stock_qty ?? null,
          station: ov?.station || 'bar',
          avail_start: ov?.avail_start || '',
          avail_end: ov?.avail_end || '',
          variants: variants.filter((v) => String(v.catalog_item_id) === String(item.id)),
        };
      })
      .filter((i: Record<string, any>) => !q || normalizeSearchText(`${i.name || ''} ${i.description || ''}`).includes(q));

    return c.json({ branches, categories, items: enriched, variants, promotions, hours, settings });
  });

  r.get('/slots', async (c) => {
    await ensureDefaultBranch(c.env.DB);
    const branchId = String(c.req.query('branch_id') || 'main');
    const br = await c.env.DB.prepare('SELECT hours_json FROM cafe_branches WHERE id = ?').bind(branchId).first<{ hours_json: string }>();
    const hrs = parseJsonSafe<{ prepMinutes?: number }>(br?.hours_json, {});
    const now = new Date();
    const slots = generateScheduledSlots(Number(hrs.prepMinutes ?? 15), 8 * 60, 23 * 60, now.getHours() * 60 + now.getMinutes());
    return c.json({ slots });
  });

  r.post('/auth/otp/request', async (c) => {
    const body = (await c.req.json()) as { phone?: string };
    const phone = normalizePersianPhone(String(body.phone || ''));
    if (!/^09\d{9}$/.test(phone) && phone.length < 8) {
      return c.json({ success: false, message: 'Valid phone number required.' }, 400);
    }
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    await c.env.DB.prepare(
      'INSERT INTO cafe_otp_challenges (phone, code, expires_at, attempts) VALUES (?, ?, ?, 0) ON CONFLICT(phone) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at, attempts = 0',
    )
      .bind(phone, code, expiresAt)
      .run();
    const sent = await smsProvider.sendOtp(phone, code);
    return c.json({ success: true, phone, provider: sent.provider, dev_code: code });
  });

  r.post('/auth/otp/verify', async (c) => {
    const body = (await c.req.json()) as { phone?: string; code?: string; name?: string };
    const phone = normalizePersianPhone(String(body.phone || ''));
    const challenge = await c.env.DB.prepare('SELECT * FROM cafe_otp_challenges WHERE phone = ?').bind(phone).first<Record<string, any>>();
    if (!challenge || challenge.code !== String(body.code || '').trim()) {
      return c.json({ success: false, message: 'Invalid verification code.' }, 400);
    }
    const now = new Date().toISOString();
    const member = await c.env.DB.prepare('SELECT * FROM cafe_club_members WHERE phone = ?').bind(phone).first<Record<string, any>>();
    if (!member) {
      const id = `mbr_${crypto.randomUUID()}`;
      const refCode = `CAFE-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
      await c.env.DB.prepare(
        'INSERT INTO cafe_club_members (id, phone, name, visits, stamps, tier, referral_code, created_at, updated_at) VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?)',
      )
        .bind(id, phone, String(body.name || 'Guest'), 'bronze', refCode, now, now)
        .run();
    }
    const updatedMember = await c.env.DB.prepare('SELECT * FROM cafe_club_members WHERE phone = ?').bind(phone).first();
    return c.json({ success: true, member: updatedMember });
  });

  r.post('/orders', async (c) => {
    await ensureDefaultBranch(c.env.DB);
    const body = (await c.req.json()) as {
      branch_id?: string;
      fulfillment_type?: 'dine_in' | 'pickup' | 'delivery';
      table_id?: string;
      delivery_zone?: string;
      delivery_address?: string;
      scheduled_for?: string;
      payment_method?: 'branch' | 'cod' | 'card_to_card';
      receipt_ref?: string;
      customer_phone?: string;
      customer_name?: string;
      guest_note?: string;
      items?: { catalog_item_id: string; quantity: number; variant_ids?: string[]; variants?: string[]; for_person?: string }[];
    };
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return c.json({ success: false, message: 'Order requires at least one item.' }, 400);
    }

    const branchId = String(body.branch_id || 'main');
    const branch = await c.env.DB.prepare('SELECT * FROM cafe_branches WHERE id = ?').bind(branchId).first<Record<string, any>>();
    const settings = await c.env.DB.prepare(
      'SELECT business_name, currency, tax_rate, telegram_bot_token, telegram_chat_id, notify_sales FROM business_settings WHERE id = ?',
    )
      .bind('business_config')
      .first<Record<string, any>>()
      .catch(() => null);
    const currency = String(settings?.currency || 'IRT');

    const fulfillment = ['dine_in', 'pickup', 'delivery'].includes(String(body.fulfillment_type))
      ? (body.fulfillment_type as 'dine_in' | 'pickup' | 'delivery')
      : 'pickup';
    const payment = ['branch', 'cod', 'card_to_card'].includes(String(body.payment_method))
      ? (body.payment_method as 'branch' | 'cod' | 'card_to_card')
      : 'branch';

    let subtotal = 0;
    const now = new Date().toISOString();
    const orderId = `ord_${crypto.randomUUID()}`;
    const orderNumber = `#CF-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const trackingCode = `CF-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const stmts: DbPreparedStatement[] = [];
    const byStation = new Map<string, { name: string; quantity: number; variants: string[]; for_person?: string }[]>();
    const promoLines: { catalog_item_id: string; category_id?: string; line_total: number }[] = [];

    for (const line of body.items) {
      const qty = Math.max(1, Math.round(Number(line.quantity || 1)));
      const item = await c.env.DB.prepare('SELECT * FROM catalog_items WHERE id = ? AND is_active = 1').bind(line.catalog_item_id).first<Record<string, any>>();
      if (!item) return c.json({ success: false, message: `Item not found: ${line.catalog_item_id}` }, 400);
      const ov = await c.env.DB.prepare('SELECT * FROM cafe_branch_overrides WHERE branch_id = ? AND catalog_item_id = ?')
        .bind(branchId, item.id)
        .first<Record<string, any>>();
      if (ov && Number(ov.is_sold_out) === 1) {
        return c.json({ success: false, message: `${item.name} is sold out (86).` }, 409);
      }
      if (ov?.stock_qty !== null && ov?.stock_qty !== undefined && Number(ov.stock_qty) < qty) {
        return c.json({ success: false, message: `Insufficient stock for ${item.name}.` }, 409);
      }

      let unitPrice = ov?.price_override !== null && ov?.price_override !== undefined ? Number(ov.price_override) : Number(item.base_price);
      const variantLabels: string[] = Array.isArray(line.variants) ? line.variants.map(String) : [];
      if (Array.isArray(line.variant_ids) && line.variant_ids.length > 0) {
        for (const vid of line.variant_ids) {
          const v = await c.env.DB.prepare('SELECT name, group_name, price_modifier FROM catalog_variants WHERE id = ? AND catalog_item_id = ?')
            .bind(vid, item.id)
            .first<{ name: string; group_name: string; price_modifier: number }>();
          if (v) {
            unitPrice += Number(v.price_modifier || 0);
            if (!variantLabels.includes(v.name)) variantLabels.push(v.name);
          }
        }
      }

      const forPerson = String(line.for_person || '').trim().slice(0, 60);
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;
      promoLines.push({ catalog_item_id: String(item.id), category_id: String(item.category_id || ''), line_total: lineTotal });

      const station = String(ov?.station || 'bar');
      const list = byStation.get(station) ?? [];
      list.push({ name: String(item.name), quantity: qty, variants: variantLabels, ...(forPerson ? { for_person: forPerson } : {}) });
      byStation.set(station, list);

      stmts.push(
        c.env.DB.prepare(
          'INSERT INTO order_items (id, order_id, catalog_item_id, item_type, item_name, quantity, unit_price, variants_json, for_person, item_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(`oi_${crypto.randomUUID()}`, orderId, item.id, 'menu_item', item.name, qty, unitPrice, JSON.stringify(variantLabels), forPerson, lineTotal),
      );

      if (ov && ov.stock_qty !== null && ov.stock_qty !== undefined) {
        const nextStock = Math.max(0, Number(ov.stock_qty) - qty);
        stmts.push(
          c.env.DB.prepare('UPDATE cafe_branch_overrides SET stock_qty = ?, is_sold_out = ?, updated_at = ? WHERE branch_id = ? AND catalog_item_id = ?')
            .bind(nextStock, nextStock === 0 ? 1 : 0, now, branchId, item.id),
        );
      }
    }

    const activePromos = (await c.env.DB.prepare('SELECT * FROM promotions WHERE active = 1').all<Record<string, any>>()).results ?? [];
    const promoResult = computePromotionDiscount(activePromos, promoLines, new Date(now));
    const discountAmount = promoResult.discount;
    const discountedSubtotal = Math.max(0, subtotal - discountAmount);

    let deliveryFee = 0;
    if (fulfillment === 'delivery') {
      const zones = parseJsonSafe<DeliveryZoneSpec[]>(branch?.delivery_zones_json, []);
      if (zones.length > 0 && body.delivery_zone) {
        const quote = computeDeliveryQuote(zones, body.delivery_zone, discountedSubtotal);
        if (!quote.ok) return c.json({ success: false, message: quote.reason || 'Minimum order not met.' }, 400);
        deliveryFee = quote.fee;
      }
    }

    const total = discountedSubtotal + deliveryFee;
    const phone = normalizePersianPhone(String(body.customer_phone || ''));
    const customerName = String(body.customer_name || 'Guest').trim() || 'Guest';

    const orderInsert = c.env.DB.prepare(
      `INSERT INTO orders (id, order_number, customer_name, order_type, table_id, subtotal, discount_amount, shipping_fee, total_amount, currency, payment_method, status, pickup_at, guest_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)`,
    ).bind(
      orderId,
      orderNumber,
      customerName,
      fulfillment,
      body.table_id || null,
      subtotal,
      discountAmount,
      deliveryFee,
      total,
      currency,
      payment,
      body.scheduled_for || null,
      String(body.guest_note || ''),
      now,
      now,
    );

    const onlineInsert = c.env.DB.prepare(
      `INSERT INTO cafe_online_orders (order_id, tracking_code, branch_id, fulfillment_type, table_id, delivery_zone, delivery_fee, delivery_address, scheduled_for, payment_method, receipt_ref, customer_phone, customer_name, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
    ).bind(
      orderId,
      trackingCode,
      branchId,
      fulfillment,
      String(body.table_id || ''),
      String(body.delivery_zone || ''),
      deliveryFee,
      String(body.delivery_address || ''),
      String(body.scheduled_for || ''),
      payment,
      String(body.receipt_ref || ''),
      phone,
      customerName,
      now,
      now,
    );

    const kdsStmts: DbPreparedStatement[] = [];
    for (const [station, stationItems] of byStation.entries()) {
      const tid = `kds_${crypto.randomUUID()}`;
      kdsStmts.push(
        c.env.DB.prepare(
          'INSERT INTO kitchen_tickets (id, order_id, station, status, items_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).bind(tid, orderId, station, 'queued', JSON.stringify(stationItems), now, now),
        c.env.DB.prepare(
          'INSERT INTO cafe_kds_courses (ticket_id, branch_id, table_id, table_label, course_no, fired, station, updated_at) VALUES (?, ?, ?, ?, 1, 1, ?, ?)',
        ).bind(tid, branchId, String(body.table_id || ''), String(body.table_id || ''), station, now),
      );
    }

    await c.env.DB.batch([orderInsert, onlineInsert, ...stmts, ...kdsStmts]);

    // Post balanced journal lines (1100 AR debit / 4000 Revenue credit) in isolation so order is never lost
    if (total > 0) {
      const totalCents = Math.round(total * 100);
      const entryId = `je_${crypto.randomUUID()}`;
      try {
        await c.env.DB.batch([
          c.env.DB.prepare(
            'INSERT INTO journal_entries (id, reference_type, reference_id, description, entry_date, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ).bind(entryId, 'order', orderId, `Cafe order ${orderNumber}`, now.slice(0, 10), 'cafe_public', now),
          c.env.DB.prepare(
            'INSERT INTO journal_lines (id, entry_id, account_code, debit_cents, credit_cents, memo) VALUES (?, ?, ?, ?, ?, ?)',
          ).bind(`jl_${crypto.randomUUID()}`, entryId, '1100', totalCents, 0, `Order ${orderNumber}`),
          c.env.DB.prepare(
            'INSERT INTO journal_lines (id, entry_id, account_code, debit_cents, credit_cents, memo) VALUES (?, ?, ?, ?, ?, ?)',
          ).bind(`jl_${crypto.randomUUID()}`, entryId, '4000', 0, totalCents, 'Cafe sales revenue'),
        ]);
      } catch (err) {
        console.error('Cafe order saved but ledger posting failed:', err);
      }
    }

    if (phone) {
      const existingMbr = await c.env.DB.prepare('SELECT id, visits, stamps FROM cafe_club_members WHERE phone = ?').bind(phone).first<{ id: string; visits: number; stamps: number }>();
      if (existingMbr) {
        const nextVisits = Number(existingMbr.visits || 0) + 1;
        const nextStamps = Number(existingMbr.stamps || 0) + 1;
        await c.env.DB.prepare('UPDATE cafe_club_members SET visits = ?, stamps = ?, tier = ?, updated_at = ? WHERE id = ?')
          .bind(nextVisits, nextStamps, computeClubTier(nextVisits), now, existingMbr.id)
          .run();
      }
    }

    if (Number(settings?.notify_sales || 0) === 1 && settings?.telegram_bot_token && settings?.telegram_chat_id) {
      await sendTelegramAlert(
        String(settings.telegram_bot_token),
        String(settings.telegram_chat_id),
        `☕ ${orderNumber} · ${customerName}\n${fulfillment}${body.table_id ? ` (${body.table_id})` : ''} · ${total} ${currency}`,
      );
    }

    return c.json(
      {
        success: true,
        id: orderId,
        order_number: orderNumber,
        tracking_code: trackingCode,
        discount_amount: discountAmount,
        applied_promos: promoResult.appliedNames,
        total_amount: total,
        delivery_fee: deliveryFee,
        currency,
      },
      201,
    );
  });

  r.get('/orders/track/:code', async (c) => {
    const code = c.req.param('code');
    const meta = await c.env.DB.prepare('SELECT * FROM cafe_online_orders WHERE tracking_code = ? OR order_id = ?')
      .bind(code, code)
      .first<Record<string, any>>();
    if (!meta) return c.json({ success: false, message: 'Order not found.' }, 404);
    const items = (await c.env.DB.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(meta.order_id).all()).results ?? [];
    const tickets = (await c.env.DB.prepare('SELECT * FROM kitchen_tickets WHERE order_id = ?').bind(meta.order_id).all()).results ?? [];
    return c.json({ order: meta, items, tickets });
  });

  r.post('/orders/:id/split', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const orderId = c.req.param('id');
    const body = (await c.req.json()) as { item_ids?: string[] };
    const itemIds = Array.isArray(body.item_ids) ? body.item_ids : [];
    if (itemIds.length === 0) return c.json({ success: false, message: 'item_ids required to split.' }, 400);
    const orig = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<Record<string, any>>();
    if (!orig) return c.json({ success: false, message: 'Order not found.' }, 404);

    const now = new Date().toISOString();
    const newId = `ord_${crypto.randomUUID()}`;
    const newNum = `#SPL-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    let splitSum = 0;
    for (const iid of itemIds) {
      const row = await c.env.DB.prepare('SELECT item_total FROM order_items WHERE id = ? AND order_id = ?').bind(iid, orderId).first<{ item_total: number }>();
      if (row) splitSum += Number(row.item_total || 0);
    }

    await c.env.DB.batch([
      c.env.DB.prepare(
        'INSERT INTO orders (id, order_number, customer_name, order_type, table_id, subtotal, total_amount, currency, payment_method, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(newId, newNum, orig.customer_name, orig.order_type, orig.table_id, splitSum, splitSum, orig.currency, orig.payment_method, 'open', now, now),
      ...itemIds.map((iid) => c.env.DB.prepare('UPDATE order_items SET order_id = ? WHERE id = ? AND order_id = ?').bind(newId, iid, orderId)),
      c.env.DB.prepare('UPDATE orders SET subtotal = MAX(0, subtotal - ?), total_amount = MAX(0, total_amount - ?), updated_at = ? WHERE id = ?').bind(splitSum, splitSum, now, orderId),
    ]);
    return c.json({ success: true, new_order_id: newId, order_number: newNum, split_total: splitSum }, 201);
  });

  // ---------------- Customer Club (B5) ----------------
  r.get('/club/members', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM cafe_club_members ORDER BY visits DESC, created_at DESC LIMIT 200').all<Record<string, any>>();
    const members = (results ?? []).map((m) => ({
      ...m,
      stamp_progress: computeStampProgress(Number(m.stamps || 0)),
    }));
    return c.json({ data: members });
  });

  r.post('/club/enroll', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const body = (await c.req.json()) as { phone?: string; name?: string; birthday_jalali?: string; referred_by?: string; telegram_opt_in?: boolean };
    const phone = normalizePersianPhone(String(body.phone || ''));
    if (!phone) return c.json({ success: false, message: 'phone required.' }, 400);
    const id = `mbr_${crypto.randomUUID()}`;
    const ref = `CAFE-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO cafe_club_members (id, phone, name, visits, stamps, tier, birthday_jalali, referral_code, referred_by, telegram_opt_in, created_at, updated_at)
       VALUES (?, ?, ?, 1, 1, 'bronze', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(phone) DO UPDATE SET name = excluded.name, birthday_jalali = COALESCE(NULLIF(excluded.birthday_jalali, ''), cafe_club_members.birthday_jalali), telegram_opt_in = excluded.telegram_opt_in, updated_at = excluded.updated_at`,
    )
      .bind(id, phone, String(body.name || 'Guest'), String(body.birthday_jalali || ''), ref, String(body.referred_by || ''), body.telegram_opt_in ? 1 : 0, now, now)
      .run();

    if (body.referred_by) {
      await c.env.DB.prepare('UPDATE cafe_club_members SET stamps = stamps + 2, updated_at = ? WHERE referral_code = ?').bind(now, body.referred_by).run();
    }
    return c.json({ success: true, referral_code: ref }, 201);
  });

  r.post('/club/stamp', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const body = (await c.req.json()) as { phone?: string; stamps_delta?: number };
    const phone = normalizePersianPhone(String(body.phone || ''));
    const delta = Math.round(Number(body.stamps_delta || 1));
    const m = await c.env.DB.prepare('SELECT * FROM cafe_club_members WHERE phone = ?').bind(phone).first<Record<string, any>>();
    if (!m) return c.json({ success: false, message: 'Member not found.' }, 404);
    const nextVisits = Number(m.visits || 0) + (delta > 0 ? 1 : 0);
    const nextStamps = Math.max(0, Number(m.stamps || 0) + delta);
    const tier = computeClubTier(nextVisits);
    await c.env.DB.prepare('UPDATE cafe_club_members SET visits = ?, stamps = ?, tier = ?, updated_at = ? WHERE id = ?')
      .bind(nextVisits, nextStamps, tier, new Date().toISOString(), m.id)
      .run();
    return c.json({ success: true, visits: nextVisits, stamps: nextStamps, tier, progress: computeStampProgress(nextStamps) });
  });

  // ---------------- Operations: Cash Count, Waste, Prep Forecast, Receipt (B6) ----------------
  r.get('/ops/cash-counts', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM cafe_cash_counts ORDER BY created_at DESC LIMIT 50').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/ops/cash-counts', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const body = (await c.req.json()) as { branch_id?: string; count_date?: string; expected_cash?: number; counted_cash?: number; notes?: string };
    const expected = Number(body.expected_cash || 0);
    const counted = Number(body.counted_cash || 0);
    const id = `cash_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO cafe_cash_counts (id, branch_id, count_date, expected_cash, counted_cash, variance, notes, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, String(body.branch_id || 'main'), String(body.count_date || now.slice(0, 10)), expected, counted, counted - expected, String(body.notes || ''), String(c.get('actorId') || 'staff'), now)
      .run();
    return c.json({ success: true, id, variance: counted - expected }, 201);
  });

  r.get('/ops/waste', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM cafe_waste_logs ORDER BY created_at DESC LIMIT 50').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/ops/waste', requirePermission(['admin', 'desk'], 'cafe.kds.write'), async (c) => {
    const body = (await c.req.json()) as { branch_id?: string; item_name?: string; quantity?: number; unit?: string; cost?: number; reason?: string; photo_url?: string };
    const name = String(body.item_name || '').trim();
    if (!name) return c.json({ success: false, message: 'item_name required.' }, 400);
    const id = `wst_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      'INSERT INTO cafe_waste_logs (id, branch_id, item_name, quantity, unit, cost, reason, photo_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, String(body.branch_id || 'main'), name, Math.max(0, Number(body.quantity || 1)), String(body.unit || 'unit'), Math.max(0, Number(body.cost || 0)), String(body.reason || ''), String(body.photo_url || ''), new Date().toISOString())
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.get('/ops/prep-forecast', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const since = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
    const { results } = await c.env.DB.prepare(
      `SELECT oi.item_name AS item_name, SUM(oi.quantity) AS qty
       FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.created_at >= ? AND o.status != 'cancelled'
       GROUP BY oi.item_name ORDER BY qty DESC LIMIT 30`,
    )
      .bind(since)
      .all<{ item_name: string; qty: number }>();
    const forecast = computePrepForecast((results ?? []).map((r) => ({ itemName: r.item_name, recent7dQty: Number(r.qty || 0) })));
    return c.json({ data: forecast });
  });

  r.get('/orders/:id/receipt', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const orderId = c.req.param('id');
    const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<Record<string, any>>();
    if (!order) return c.json({ success: false, message: 'Order not found.' }, 404);
    const meta = await c.env.DB.prepare('SELECT * FROM cafe_online_orders WHERE order_id = ?').bind(orderId).first<Record<string, any>>();
    const items = (await c.env.DB.prepare('SELECT item_name, quantity, item_total FROM order_items WHERE order_id = ?').bind(orderId).all<Record<string, any>>()).results ?? [];
    const biz = await c.env.DB.prepare('SELECT business_name FROM business_settings WHERE id = ?').bind('business_config').first<{ business_name: string }>();
    const locale = c.req.query('lang') === 'en' ? 'en' : 'fa';
    const html = buildThermalReceiptHtml(
      {
        businessName: biz?.business_name || 'CHTH Cafe',
        orderNumber: String(order.order_number),
        trackingCode: String(meta?.tracking_code || order.order_number),
        fulfillmentType: String(meta?.fulfillment_type || order.order_type),
        tableLabel: order.table_id ? String(order.table_id) : undefined,
        createdAt: String(order.created_at),
        items: items.map((i) => ({ name: String(i.item_name), quantity: Number(i.quantity), total: Number(i.item_total) })),
        deliveryFee: Number(order.shipping_fee || 0),
        totalAmount: Number(order.total_amount || 0),
        paymentMethod: String(order.payment_method || 'branch'),
      },
      locale,
    );
    return c.html(html, 200);
  });

  // ---------------- Reviews & Branding Inbox Hook (B7) ----------------
  r.get('/reviews', requirePermission(['admin', 'desk'], 'cafe.kds.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM cafe_reviews ORDER BY created_at DESC LIMIT 100').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/reviews', async (c) => {
    const body = (await c.req.json()) as {
      order_id?: string;
      tracking_code?: string;
      customer_name?: string;
      customer_phone?: string;
      rating?: number;
      comment?: string;
    };
    const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating || 5))));
    const id = `rev_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const lowAlert = rating <= 2 ? 1 : 0;

    let routed = 0;
    const hasInbox = await c.env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'branding_inbox'").first();
    if (hasInbox) {
      const expiresAt = new Date(Date.now() + 90 * 86400 * 1000).toISOString();
      await c.env.DB.prepare(
        `INSERT INTO branding_inbox (id, kind, subtype, sender_name, company_name, contact, rating, reference_code, links_json, message, attachment_url, consent_accepted, status, internal_notes, ip_hash, created_at, updated_at, expires_at)
         VALUES (?, 'feedback', 'cafe_review', ?, '', ?, ?, ?, '[]', ?, '', 1, 'new', '', '', ?, ?, ?)`,
      )
        .bind(
          `ibx_${crypto.randomUUID()}`,
          String(body.customer_name || 'Guest'),
          normalizePersianPhone(String(body.customer_phone || '')),
          rating,
          String(body.tracking_code || body.order_id || ''),
          String(body.comment || ''),
          now,
          now,
          expiresAt,
        )
        .run()
        .then(() => {
          routed = 1;
        })
        .catch(() => {});
    }

    await c.env.DB.prepare(
      'INSERT INTO cafe_reviews (id, order_id, tracking_code, customer_name, customer_phone, rating, comment, routed_to_inbox, low_rating_alerted, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        String(body.order_id || ''),
        String(body.tracking_code || ''),
        String(body.customer_name || 'Guest'),
        normalizePersianPhone(String(body.customer_phone || '')),
        rating,
        String(body.comment || ''),
        routed,
        lowAlert,
        now,
      )
      .run();

    if (lowAlert) {
      const biz = await c.env.DB.prepare('SELECT telegram_bot_token, telegram_chat_id FROM business_settings WHERE id = ?')
        .bind('business_config')
        .first<{ telegram_bot_token?: string; telegram_chat_id?: string }>()
        .catch(() => null);
      if (biz?.telegram_bot_token && biz?.telegram_chat_id) {
        await sendTelegramAlert(
          biz.telegram_bot_token,
          biz.telegram_chat_id,
          `⚠️ بازخورد با امتیاز پایین (${rating}/5)\n${String(body.customer_name || 'Guest')}: ${String(body.comment || '')}`,
        );
      }
    }

    return c.json({ success: true, id, rating, routed_to_inbox: Boolean(routed), low_rating_alerted: Boolean(lowAlert) }, 201);
  });
}
