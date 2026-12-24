import { hasModulePermission, type ModuleRouter } from '@chth/module-sdk';
import { buildSlotLockKeys, computeAvailableSlots, type AvailabilityException, type ServiceConfigSpec, type StaffBreakRule, type StaffScheduleRule } from './availability.ts';
import { buildBookingIcs, buildCalendarDeepLinks } from './ics.ts';
import { sendTelegramBookingAlert } from './notifications.ts';
import { createDepositCheckoutIntent } from './payments.ts';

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

export interface ServiceRouteContext {
  env: {
    DB: DbHandle;
    KV?: unknown;
    STRIPE_SECRET_KEY?: string;
    ZARINPAL_MERCHANT_ID?: string;
    [k: string]: unknown;
  };
  req: {
    url: string;
    query(name?: string): any;
    param(name?: string): any;
    json<T = any>(): Promise<T>;
  };
  get(key: string): any;
  json(data: unknown, status?: number, headers?: Record<string, string>): Response;
  text(data: string, status?: number, headers?: Record<string, string>): Response;
}

type Handler = (c: ServiceRouteContext, next?: () => Promise<void>) => Response | Promise<Response | void>;

function requirePermission(allowedSurfaces: readonly ('public' | 'desk' | 'admin')[], permission: string): Handler {
  return async (c, next) => {
    if (c.get('authed') !== true) {
      return c.json({ success: false, message: 'Please sign in.' }, 401);
    }
    const surface = c.get('surface') as 'public' | 'desk' | 'admin';
    if (!allowedSurfaces.includes(surface)) {
      return c.json({ success: false, message: `This action requires one of: ${allowedSurfaces.join(', ')}.` }, 403);
    }
    const perms = c.get('permissions') as string[] | undefined;
    if (!hasModulePermission(perms, permission)) {
      return c.json({ success: false, message: `Missing permission: ${permission}` }, 403);
    }
    if (next) await next();
  };
}

async function sha256Hex(raw: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw !== 'string' || !raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function expireStaleServiceHolds(db: DbHandle, nowIso = new Date().toISOString()): Promise<number> {
  const expired = (
    await db
      .prepare('SELECT id FROM service_holds WHERE expires_at <= ?')
      .bind(nowIso)
      .all<{ id: string }>()
  ).results ?? [];
  if (expired.length === 0) return 0;
  const stmts: DbPreparedStatement[] = [];
  for (const h of expired) {
    stmts.push(db.prepare('DELETE FROM service_slot_locks WHERE holder_id = ?').bind(h.id));
    stmts.push(db.prepare('DELETE FROM service_holds WHERE id = ?').bind(h.id));
  }
  await db.batch(stmts);
  return expired.length;
}

export async function sendDueServiceReminders(
  db: DbHandle,
  nowIso = new Date().toISOString(),
  fetchImpl: typeof fetch = fetch,
): Promise<{ sent24h: number; sent2h: number }> {
  const settings = await db
    .prepare('SELECT business_name FROM business_settings WHERE id = ?')
    .bind('business_config')
    .first<{ business_name: string }>()
    .catch(() => null);
  const svcSettings = await db
    .prepare('SELECT telegram_reminders_enabled FROM service_settings WHERE id = ?')
    .bind('default')
    .first<{ telegram_reminders_enabled: number }>()
    .catch(() => null);
  if (svcSettings && svcSettings.telegram_reminders_enabled === 0) {
    return { sent24h: 0, sent2h: 0 };
  }

  const nowMs = new Date(nowIso).getTime();
  const in24h = new Date(nowMs + 24 * 3600_000).toISOString();
  const in2h = new Date(nowMs + 2 * 3600_000).toISOString();
  const businessName = settings?.business_name || 'CHTH Business';

  const due24 = (
    await db
      .prepare(
        `SELECT b.id, b.customer_name, b.customer_phone, b.start_at, COALESCE(c.name, 'Service') AS service_name
         FROM bookings b
         LEFT JOIN service_booking_meta m ON m.booking_id = b.id
         LEFT JOIN catalog_items c ON c.id = b.catalog_item_id
         WHERE b.status IN ('confirmed','pending')
           AND b.start_at > ? AND b.start_at <= ?
           AND (m.reminder_24h_sent_at IS NULL OR m.reminder_24h_sent_at = '')`,
      )
      .bind(nowIso, in24h)
      .all<Record<string, any>>()
  ).results ?? [];

  let sent24h = 0;
  for (const row of due24) {
    const res = await sendTelegramBookingAlert(
      db,
      {
        event: 'reminder_24h',
        businessName,
        serviceName: String(row.service_name),
        customerName: String(row.customer_name),
        customerPhone: String(row.customer_phone || ''),
        startAt: String(row.start_at),
      },
      fetchImpl,
    );
    await db
      .prepare(
        `INSERT INTO service_booking_meta (booking_id, manage_token_hash, reminder_24h_sent_at)
         VALUES (?, '', ?)
         ON CONFLICT(booking_id) DO UPDATE SET reminder_24h_sent_at = excluded.reminder_24h_sent_at`,
      )
      .bind(row.id, nowIso)
      .run();
    if (res.sent) sent24h++;
  }

  const due2 = (
    await db
      .prepare(
        `SELECT b.id, b.customer_name, b.customer_phone, b.start_at, COALESCE(c.name, 'Service') AS service_name
         FROM bookings b
         LEFT JOIN service_booking_meta m ON m.booking_id = b.id
         LEFT JOIN catalog_items c ON c.id = b.catalog_item_id
         WHERE b.status IN ('confirmed','pending')
           AND b.start_at > ? AND b.start_at <= ?
           AND (m.reminder_2h_sent_at IS NULL OR m.reminder_2h_sent_at = '')`,
      )
      .bind(nowIso, in2h)
      .all<Record<string, any>>()
  ).results ?? [];

  let sent2h = 0;
  for (const row of due2) {
    const res = await sendTelegramBookingAlert(
      db,
      {
        event: 'reminder_2h',
        businessName,
        serviceName: String(row.service_name),
        customerName: String(row.customer_name),
        customerPhone: String(row.customer_phone || ''),
        startAt: String(row.start_at),
      },
      fetchImpl,
    );
    await db
      .prepare(
        `INSERT INTO service_booking_meta (booking_id, manage_token_hash, reminder_2h_sent_at)
         VALUES (?, '', ?)
         ON CONFLICT(booking_id) DO UPDATE SET reminder_2h_sent_at = excluded.reminder_2h_sent_at`,
      )
      .bind(row.id, nowIso)
      .run();
    if (res.sent) sent2h++;
  }

  return { sent24h, sent2h };
}

async function offerSlotToWaitlist(
  db: DbHandle,
  catalogItemId: string,
  startAt: string,
  businessName: string,
  fetchImpl: typeof fetch,
) {
  const preferredDate = startAt.slice(0, 10);
  const candidate = await db
    .prepare(
      `SELECT id, customer_name, customer_phone FROM service_waitlist
       WHERE catalog_item_id = ? AND preferred_date = ? AND status = 'waiting'
       ORDER BY created_at ASC LIMIT 1`,
    )
    .bind(catalogItemId, preferredDate)
    .first<{ id: string; customer_name: string; customer_phone: string }>();

  if (!candidate) return null;
  const offerExpiresAt = new Date(Date.now() + 2 * 3600_000).toISOString();
  await db
    .prepare("UPDATE service_waitlist SET status = 'offered', offered_slot_start = ?, offer_expires_at = ? WHERE id = ?")
    .bind(startAt, offerExpiresAt, candidate.id)
    .run();

  await sendTelegramBookingAlert(
    db,
    {
      event: 'waitlist_offer',
      businessName,
      serviceName: catalogItemId,
      customerName: candidate.customer_name,
      customerPhone: candidate.customer_phone,
      startAt,
    },
    fetchImpl,
  );
  return candidate;
}

export function registerServiceRoutes(router: ModuleRouter, options: { fetchImpl?: typeof fetch } = {}): void {
  const r = router as {
    get(path: string, ...handlers: Handler[]): unknown;
    post(path: string, ...handlers: Handler[]): unknown;
    put(path: string, ...handlers: Handler[]): unknown;
    patch(path: string, ...handlers: Handler[]): unknown;
    delete(path: string, ...handlers: Handler[]): unknown;
  };
  const fetchImpl = options.fetchImpl ?? fetch;

  // --- Staff schedules (legacy paths preserved) ---
  r.get('/schedules', requirePermission(['admin', 'desk'], 'service.schedule.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM staff_schedules ORDER BY staff_id, weekday').all();
    return c.json({ data: results ?? [] });
  });

  r.put('/schedules', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as {
      staff_id?: string;
      weekday?: number;
      start_time?: string;
      end_time?: string;
      is_off?: boolean;
    };
    if (!body.staff_id || body.weekday === undefined) {
      return c.json({ success: false, message: 'staff_id and weekday required.' }, 400);
    }
    await c.env.DB.prepare(
      `INSERT INTO staff_schedules (id, staff_id, weekday, start_time, end_time, is_off)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(staff_id, weekday) DO UPDATE SET
         start_time = excluded.start_time, end_time = excluded.end_time, is_off = excluded.is_off`,
    )
      .bind(
        `sch_${crypto.randomUUID()}`,
        body.staff_id,
        Number(body.weekday),
        String(body.start_time || '09:00'),
        String(body.end_time || '18:00'),
        body.is_off ? 1 : 0,
      )
      .run();
    return c.json({ success: true });
  });

  // --- Staff skills, breaks, exceptions, resources, service configs, settings ---
  r.get('/skills', requirePermission(['admin', 'desk'], 'service.schedule.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_staff_skills').all();
    return c.json({ data: results ?? [] });
  });

  r.put('/skills', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as { staff_id?: string; catalog_item_ids?: string[] };
    if (!body.staff_id || !Array.isArray(body.catalog_item_ids)) {
      return c.json({ success: false, message: 'staff_id and catalog_item_ids required.' }, 400);
    }
    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare('DELETE FROM service_staff_skills WHERE staff_id = ?').bind(body.staff_id),
      ...body.catalog_item_ids.map((cid) =>
        c.env.DB.prepare('INSERT OR IGNORE INTO service_staff_skills (staff_id, catalog_item_id) VALUES (?, ?)').bind(body.staff_id, cid),
      ),
    ];
    await c.env.DB.batch(stmts);
    return c.json({ success: true });
  });

  r.get('/breaks', requirePermission(['admin', 'desk'], 'service.schedule.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_staff_breaks ORDER BY staff_id, weekday, start_time').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/breaks', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as { staff_id?: string; weekday?: number; start_time?: string; end_time?: string };
    if (!body.staff_id || body.weekday === undefined || !body.start_time || !body.end_time) {
      return c.json({ success: false, message: 'staff_id, weekday, start_time, end_time required.' }, 400);
    }
    const id = `brk_${crypto.randomUUID()}`;
    await c.env.DB.prepare('INSERT INTO service_staff_breaks (id, staff_id, weekday, start_time, end_time) VALUES (?, ?, ?, ?, ?)')
      .bind(id, body.staff_id, Number(body.weekday), body.start_time, body.end_time)
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.delete('/breaks/:id', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    await c.env.DB.prepare('DELETE FROM service_staff_breaks WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
  });

  r.get('/exceptions', requirePermission(['admin', 'desk'], 'service.schedule.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_availability_exceptions ORDER BY date_iso ASC').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/exceptions', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as {
      target_type?: string;
      target_id?: string;
      date_iso?: string;
      is_closed?: boolean;
      start_time?: string;
      end_time?: string;
      reason?: string;
    };
    if (!body.date_iso) return c.json({ success: false, message: 'date_iso required.' }, 400);
    const id = `exc_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      'INSERT INTO service_availability_exceptions (id, target_type, target_id, date_iso, is_closed, start_time, end_time, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        String(body.target_type || 'business'),
        String(body.target_id || 'default'),
        body.date_iso.slice(0, 10),
        body.is_closed === false ? 0 : 1,
        String(body.start_time || ''),
        String(body.end_time || ''),
        String(body.reason || ''),
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.delete('/exceptions/:id', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    await c.env.DB.prepare('DELETE FROM service_availability_exceptions WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
  });

  r.get('/resources', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_resources WHERE active = 1 ORDER BY name_fa').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/resources', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as { name_fa?: string; name_en?: string; resource_type?: string; capacity?: number };
    const nameFa = String(body.name_fa || body.name_en || '').trim();
    if (!nameFa) return c.json({ success: false, message: 'Resource name required.' }, 400);
    const id = `res_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      'INSERT INTO service_resources (id, name_fa, name_en, resource_type, capacity, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    )
      .bind(id, nameFa, String(body.name_en || nameFa), String(body.resource_type || 'room'), Math.max(1, Number(body.capacity || 1)), new Date().toISOString())
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.get('/configs', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_configs').all();
    return c.json({ data: results ?? [] });
  });

  r.put('/configs/:catalogItemId', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const cid = c.req.param('catalogItemId');
    const body = (await c.req.json()) as Record<string, any>;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO service_configs (
        catalog_item_id, buffer_before_minutes, buffer_after_minutes, min_notice_minutes,
        max_horizon_days, slot_granularity_minutes, cancel_window_hours, max_party_size,
        requires_resource_id, auto_confirm, intake_fields_json, price_tiers_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(catalog_item_id) DO UPDATE SET
        buffer_before_minutes = excluded.buffer_before_minutes,
        buffer_after_minutes = excluded.buffer_after_minutes,
        min_notice_minutes = excluded.min_notice_minutes,
        max_horizon_days = excluded.max_horizon_days,
        slot_granularity_minutes = excluded.slot_granularity_minutes,
        cancel_window_hours = excluded.cancel_window_hours,
        max_party_size = excluded.max_party_size,
        requires_resource_id = excluded.requires_resource_id,
        auto_confirm = excluded.auto_confirm,
        intake_fields_json = excluded.intake_fields_json,
        price_tiers_json = excluded.price_tiers_json,
        updated_at = excluded.updated_at`,
    )
      .bind(
        cid,
        Math.max(0, Number(body.buffer_before_minutes || 0)),
        Math.max(0, Number(body.buffer_after_minutes || 0)),
        Math.max(0, Number(body.min_notice_minutes || 0)),
        Math.max(1, Number(body.max_horizon_days || 60)),
        Math.max(5, Number(body.slot_granularity_minutes || 15)),
        Math.max(0, Number(body.cancel_window_hours ?? 24)),
        Math.max(1, Number(body.max_party_size || 1)),
        body.requires_resource_id || null,
        body.auto_confirm === false ? 0 : 1,
        JSON.stringify(Array.isArray(body.intake_fields) ? body.intake_fields : []),
        JSON.stringify(Array.isArray(body.price_tiers) ? body.price_tiers : []),
        now,
      )
      .run();
    return c.json({ success: true });
  });

  r.get('/settings', async (c) => {
    const row = await c.env.DB.prepare('SELECT * FROM service_settings WHERE id = ?').bind('default').first();
    const biz = await c.env.DB.prepare('SELECT time_zone, calendar_system FROM business_settings WHERE id = ?').bind('business_config').first();
    return c.json({
      data: row ?? {
        id: 'default',
        time_zone: biz?.time_zone || 'Asia/Tehran',
        default_granularity_minutes: 30,
        hold_ttl_minutes: 5,
        telegram_reminders_enabled: 1,
      },
      calendar_system: biz?.calendar_system || 'persian',
    });
  });

  r.put('/settings', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, any>;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO service_settings (id, time_zone, default_granularity_minutes, hold_ttl_minutes, telegram_reminders_enabled, updated_at)
       VALUES ('default', ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         time_zone = excluded.time_zone,
         default_granularity_minutes = excluded.default_granularity_minutes,
         hold_ttl_minutes = excluded.hold_ttl_minutes,
         telegram_reminders_enabled = excluded.telegram_reminders_enabled,
         updated_at = excluded.updated_at`,
    )
      .bind(
        String(body.time_zone || 'Asia/Tehran'),
        Math.max(5, Number(body.default_granularity_minutes || 30)),
        Math.max(1, Number(body.hold_ttl_minutes || 5)),
        body.telegram_reminders_enabled === false ? 0 : 1,
        now,
      )
      .run();
    return c.json({ success: true });
  });

  r.get('/staff', async (c) => {
    const { results } = await c.env.DB.prepare("SELECT id, name, role FROM staff WHERE status = 'active' ORDER BY name").all();
    return c.json({ data: results ?? [] });
  });

  // --- Availability engine endpoint (supports single service, multi-service sequence, any/specific staff, resources) ---
  r.get('/availability', async (c) => {
    await expireStaleServiceHolds(c.env.DB);
    const serviceId = c.req.query('catalog_item_id');
    const serviceIdsParam = c.req.query('service_ids');
    const requestedIds = serviceIdsParam
      ? String(serviceIdsParam).split(',').map((s) => s.trim()).filter(Boolean)
      : serviceId
        ? [String(serviceId)]
        : [];
    if (requestedIds.length === 0) {
      return c.json({ success: false, message: 'catalog_item_id required.' }, 400);
    }

    const date = String(c.req.query('date') || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const staffId = c.req.query('staff_id') ? String(c.req.query('staff_id')) : null;
    const nowIso = c.req.query('now') ? String(c.req.query('now')) : new Date().toISOString();

    const bizSettings = await c.env.DB.prepare('SELECT time_zone FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ time_zone: string }>()
      .catch(() => null);
    const svcSettings = await c.env.DB.prepare('SELECT time_zone, default_granularity_minutes FROM service_settings WHERE id = ?')
      .bind('default')
      .first<{ time_zone: string; default_granularity_minutes: number }>()
      .catch(() => null);

    const hasExplicitConfig = Boolean(svcSettings) || Boolean(
      await c.env.DB.prepare('SELECT catalog_item_id FROM service_configs WHERE catalog_item_id = ?')
        .bind(requestedIds[0])
        .first()
        .catch(() => null),
    );
    const timeZone = c.req.query('tz')
      ? String(c.req.query('tz'))
      : svcSettings?.time_zone || (hasExplicitConfig ? bizSettings?.time_zone || 'UTC' : 'UTC');

    const serviceSpecs: ServiceConfigSpec[] = [];
    for (const cid of requestedIds) {
      const item = await c.env.DB.prepare('SELECT duration_minutes, buffer_minutes FROM catalog_items WHERE id = ?')
        .bind(cid)
        .first<{ duration_minutes: number | null; buffer_minutes: number }>();
      const cfg = await c.env.DB.prepare('SELECT * FROM service_configs WHERE catalog_item_id = ?')
        .bind(cid)
        .first<Record<string, any>>();
      serviceSpecs.push({
        catalog_item_id: cid,
        duration_minutes: Math.max(15, Number(item?.duration_minutes || 30)),
        buffer_before_minutes: Number(cfg?.buffer_before_minutes || 0),
        buffer_after_minutes: Number(cfg?.buffer_after_minutes ?? item?.buffer_minutes ?? 0),
        min_notice_minutes: Number(cfg?.min_notice_minutes || 0),
        max_horizon_days: Number(cfg?.max_horizon_days || 60),
        slot_granularity_minutes: Number(cfg?.slot_granularity_minutes || (cfg ? svcSettings?.default_granularity_minutes || 30 : 60)),
        requires_resource_id: cfg?.requires_resource_id || null,
      });
    }

    const skills = (
      await c.env.DB.prepare('SELECT staff_id FROM service_staff_skills WHERE catalog_item_id = ?')
        .bind(requestedIds[0])
        .all<{ staff_id: string }>()
    ).results ?? [];
    const eligibleStaffIds = skills.map((s) => s.staff_id);

    const schedules = (await c.env.DB.prepare('SELECT * FROM staff_schedules').all<StaffScheduleRule>()).results ?? [];
    const breaks = (await c.env.DB.prepare('SELECT * FROM service_staff_breaks').all<StaffBreakRule>()).results ?? [];
    const exceptions = (await c.env.DB.prepare('SELECT * FROM service_availability_exceptions WHERE date_iso = ?').bind(date).all<AvailabilityException>()).results ?? [];

    const windowStart = new Date(new Date(`${date}T00:00:00.000Z`).getTime() - 86_400_000).toISOString();
    const windowEnd = new Date(new Date(`${date}T23:59:59.999Z`).getTime() + 86_400_000).toISOString();
    const existingBookings = (
      await c.env.DB.prepare(
        `SELECT b.id, b.staff_id, b.catalog_item_id, m.resource_id, b.start_at, b.end_at
         FROM bookings b
         LEFT JOIN service_booking_meta m ON m.booking_id = b.id
         WHERE b.status NOT IN ('cancelled','no_show') AND b.start_at < ? AND b.end_at > ?`,
      )
        .bind(windowEnd, windowStart)
        .all<any>()
    ).results ?? [];

    const activeHolds = (
      await c.env.DB.prepare(
        'SELECT id, staff_id, resource_id, catalog_item_id, start_at, end_at FROM service_holds WHERE expires_at > ? AND start_at < ? AND end_at > ?',
      )
        .bind(nowIso, windowEnd, windowStart)
        .all<any>()
    ).results ?? [];

    const slots = computeAvailableSlots({
      dateIso: date,
      nowIso,
      timeZone,
      enforceNoticeAndHorizon: c.get('authed') !== true && serviceSpecs.some((s) => s.min_notice_minutes > 0),
      services: serviceSpecs,
      eligibleStaffIds,
      requestedStaffId: staffId,
      schedules,
      breaks,
      exceptions,
      existingBookings,
      activeHolds,
    });

    const totalDuration = serviceSpecs.reduce((a, b) => a + b.duration_minutes, 0);
    return c.json({ date, duration_minutes: totalDuration, slots });
  });

  // --- Atomic temporary slot holds (prevents mid-checkout races) ---
  r.post('/holds', async (c) => {
    const nowIso = new Date().toISOString();
    await expireStaleServiceHolds(c.env.DB, nowIso);
    const body = (await c.req.json()) as {
      catalog_item_id?: string;
      staff_id?: string | null;
      resource_id?: string | null;
      start_at?: string;
    };
    if (!body.catalog_item_id || !body.start_at) {
      return c.json({ success: false, message: 'catalog_item_id and start_at required.' }, 400);
    }
    const item = await c.env.DB.prepare('SELECT id, duration_minutes, buffer_minutes FROM catalog_items WHERE id = ?')
      .bind(body.catalog_item_id)
      .first<{ id: string; duration_minutes: number | null; buffer_minutes: number }>();
    if (!item) return c.json({ success: false, message: 'Service not found.' }, 404);

    const cfg = await c.env.DB.prepare('SELECT * FROM service_configs WHERE catalog_item_id = ?')
      .bind(item.id)
      .first<Record<string, any>>();
    const svcSettings = await c.env.DB.prepare('SELECT hold_ttl_minutes FROM service_settings WHERE id = ?')
      .bind('default')
      .first<{ hold_ttl_minutes: number }>();

    const startMs = new Date(body.start_at).getTime();
    if (!Number.isFinite(startMs)) return c.json({ success: false, message: 'Invalid start_at.' }, 400);
    const totalMin = Math.max(15, Number(item.duration_minutes || 30)) + Number(cfg?.buffer_after_minutes ?? item.buffer_minutes ?? 0);
    const startAt = new Date(startMs).toISOString();
    const endAt = new Date(startMs + totalMin * 60_000).toISOString();
    const resourceId = body.resource_id ?? cfg?.requires_resource_id ?? null;

    const scopes: { type: 'staff' | 'resource' | 'service'; id: string }[] = [];
    if (body.staff_id) scopes.push({ type: 'staff', id: body.staff_id });
    else scopes.push({ type: 'service', id: item.id });
    if (resourceId) scopes.push({ type: 'resource', id: resourceId });

    const lockKeys = buildSlotLockKeys(scopes, startMs, startMs + totalMin * 60_000);
    const holdId = `hold_${crypto.randomUUID()}`;
    const ttlMin = Math.max(1, Number(svcSettings?.hold_ttl_minutes || 5));
    const expiresAt = new Date(Date.now() + ttlMin * 60_000).toISOString();

    try {
      await c.env.DB.batch([
        c.env.DB.prepare(
          'INSERT INTO service_holds (id, catalog_item_id, staff_id, resource_id, start_at, end_at, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(holdId, item.id, body.staff_id ?? null, resourceId, startAt, endAt, expiresAt, nowIso),
        ...lockKeys.map((k) =>
          c.env.DB.prepare('INSERT INTO service_slot_locks (lock_key, holder_type, holder_id, expires_at) VALUES (?, ?, ?, ?)')
            .bind(k, 'hold', holdId, expiresAt),
        ),
      ]);
    } catch (err) {
      if (/UNIQUE|CONSTRAINT/i.test(String(err))) {
        return c.json({ success: false, error: 'slot_conflict', message: 'Selected time slot is currently held or booked.' }, 409);
      }
      throw err;
    }

    return c.json({ success: true, id: holdId, start_at: startAt, end_at: endAt, expires_at: expiresAt }, 201);
  });

  r.delete('/holds/:id', async (c) => {
    const holdId = c.req.param('id');
    await c.env.DB.batch([
      c.env.DB.prepare('DELETE FROM service_slot_locks WHERE holder_id = ?').bind(holdId),
      c.env.DB.prepare('DELETE FROM service_holds WHERE id = ?').bind(holdId),
    ]);
    return c.json({ success: true });
  });

  // --- Appointments ---
  r.get('/appointments', requirePermission(['admin', 'desk'], 'service.appointments.read'), async (c) => {
    const date = c.req.query('date');
    const sql = date
      ? `SELECT b.*, c.name AS service_name, s.name AS staff_name, m.resource_id, m.intake_json, m.checked_in_at, m.completed_at, m.cancelled_at
         FROM bookings b
         LEFT JOIN catalog_items c ON c.id = b.catalog_item_id
         LEFT JOIN staff s ON s.id = b.staff_id
         LEFT JOIN service_booking_meta m ON m.booking_id = b.id
         WHERE b.start_at >= ? AND b.start_at <= ?
         ORDER BY b.start_at ASC LIMIT 300`
      : `SELECT b.*, c.name AS service_name, s.name AS staff_name, m.resource_id, m.intake_json, m.checked_in_at, m.completed_at, m.cancelled_at
         FROM bookings b
         LEFT JOIN catalog_items c ON c.id = b.catalog_item_id
         LEFT JOIN staff s ON s.id = b.staff_id
         LEFT JOIN service_booking_meta m ON m.booking_id = b.id
         ORDER BY b.start_at DESC LIMIT 200`;
    const stmt = date
      ? c.env.DB.prepare(sql).bind(`${String(date).slice(0, 10)}T00:00:00.000Z`, `${String(date).slice(0, 10)}T23:59:59.999Z`)
      : c.env.DB.prepare(sql);
    const { results } = await stmt.all();
    return c.json({ data: results ?? [] });
  });

  r.post('/appointments', async (c) => {
    const now = new Date().toISOString();
    await expireStaleServiceHolds(c.env.DB, now);
    const body = (await c.req.json()) as {
      catalog_item_id?: string;
      service_ids?: string[];
      staff_id?: string | null;
      resource_id?: string | null;
      customer_id?: string | null;
      customer_name?: string;
      customer_phone?: string;
      start_at?: string;
      party_size?: number;
      deposit_provider?: 'stripe' | 'zarinpal' | 'manual' | 'crypto';
      return_url?: string;
      notes?: string;
      hold_id?: string;
      intake?: Record<string, unknown>;
    };
    const primaryItemId = body.service_ids?.[0] || body.catalog_item_id;
    if (!primaryItemId || !body.start_at || !body.customer_name) {
      return c.json({ success: false, message: 'catalog_item_id, start_at, and customer_name required.' }, 400);
    }

    const item = await c.env.DB.prepare('SELECT id, name, duration_minutes, buffer_minutes, deposit_amount FROM catalog_items WHERE id = ?')
      .bind(primaryItemId)
      .first<{ id: string; name: string; duration_minutes: number | null; buffer_minutes: number; deposit_amount: number }>();
    if (!item) return c.json({ success: false, message: 'Bookable service not found.' }, 404);

    let extraMinutes = 0;
    if (Array.isArray(body.service_ids) && body.service_ids.length > 1) {
      for (const sid of body.service_ids.slice(1)) {
        const extra = await c.env.DB.prepare('SELECT duration_minutes FROM catalog_items WHERE id = ?')
          .bind(sid)
          .first<{ duration_minutes: number | null }>();
        if (extra) extraMinutes += Math.max(15, Number(extra.duration_minutes || 30));
      }
    }

    const cfg = await c.env.DB.prepare('SELECT * FROM service_configs WHERE catalog_item_id = ?')
      .bind(item.id)
      .first<Record<string, any>>();

    const startMs = new Date(body.start_at).getTime();
    if (!Number.isFinite(startMs)) return c.json({ success: false, message: 'Invalid start_at timestamp.' }, 400);

    // Public min notice / max horizon guard when explicitly configured
    if (c.get('authed') !== true && cfg) {
      const minNotice = Number(cfg.min_notice_minutes || 0);
      const maxHorizon = Number(cfg.max_horizon_days || 60);
      if (minNotice > 0 && startMs < Date.now() + minNotice * 60_000) {
        return c.json({ success: false, error: 'min_notice', message: 'Booking violates minimum notice policy.' }, 400);
      }
      if (startMs > Date.now() + maxHorizon * 86_400_000) {
        return c.json({ success: false, error: 'max_horizon', message: 'Date is beyond booking horizon.' }, 400);
      }
    }

    const bufferBefore = Number(cfg?.buffer_before_minutes || 0);
    const bufferAfter = Number(cfg?.buffer_after_minutes ?? item.buffer_minutes ?? 0);
    const serviceDur = Math.max(15, Number(item.duration_minutes || 30)) + extraMinutes;
    const totalWindowMin = serviceDur + bufferAfter;
    const startAt = new Date(startMs).toISOString();
    const endAt = new Date(startMs + totalWindowMin * 60_000).toISOString();
    const lockStartMs = startMs - bufferBefore * 60_000;
    const lockEndMs = startMs + totalWindowMin * 60_000;
    const lockStartIso = new Date(lockStartMs).toISOString();
    const resourceId = body.resource_id ?? cfg?.requires_resource_id ?? null;

    // Auto-assign eligible staff if omitted and skills exist
    let assignedStaffId: string | null = body.staff_id ?? null;
    if (!assignedStaffId) {
      const skilled = (
        await c.env.DB.prepare('SELECT staff_id FROM service_staff_skills WHERE catalog_item_id = ?')
          .bind(item.id)
          .all<{ staff_id: string }>()
      ).results ?? [];
      for (const s of skilled) {
        const busy = await c.env.DB.prepare(
          "SELECT id FROM bookings WHERE staff_id = ? AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
        )
          .bind(s.staff_id, endAt, lockStartIso)
          .first();
        if (!busy) {
          assignedStaffId = s.staff_id;
          break;
        }
      }
    }

    // Overlap SQL guard (skip holds belonging to body.hold_id)
    const overlap = assignedStaffId
      ? await c.env.DB.prepare(
          "SELECT id FROM bookings WHERE staff_id = ? AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
        )
          .bind(assignedStaffId, endAt, lockStartIso)
          .first()
      : await c.env.DB.prepare(
          "SELECT id FROM bookings WHERE catalog_item_id = ? AND staff_id IS NULL AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
        )
          .bind(item.id, endAt, lockStartIso)
          .first();

    if (overlap) {
      return c.json(
        { success: false, error: 'slot_conflict', message: 'Selected time slot conflicts with an existing booking.' },
        409,
      );
    }

    if (resourceId) {
      const resBusy = await c.env.DB.prepare(
        `SELECT b.id FROM bookings b
         JOIN service_booking_meta m ON m.booking_id = b.id
         WHERE m.resource_id = ? AND b.status NOT IN ('cancelled','no_show') AND b.start_at < ? AND b.end_at > ? LIMIT 1`,
      )
        .bind(resourceId, endAt, lockStartIso)
        .first();
      if (resBusy) {
        return c.json({ success: false, error: 'resource_conflict', message: 'Required room or resource is busy.' }, 409);
      }
    }

    const bookingId = `bkg_${crypto.randomUUID()}`;
    const manageToken = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    const manageTokenHash = await sha256Hex(manageToken);

    const scopes: { type: 'staff' | 'resource' | 'service'; id: string }[] = [];
    if (assignedStaffId) scopes.push({ type: 'staff', id: assignedStaffId });
    else scopes.push({ type: 'service', id: item.id });
    if (resourceId) scopes.push({ type: 'resource', id: resourceId });
    const lockKeys = buildSlotLockKeys(scopes, lockStartMs, lockEndMs);

    const deposit = Number(item.deposit_amount || 0);
    let depositIntent: { intentId: string; checkoutUrl: string } | null = null;
    if (deposit > 0) {
      const bizRow = await c.env.DB.prepare("SELECT currency FROM business_settings WHERE id = 'default'")
        .first<{ currency: string }>()
        .catch(() => null);
      depositIntent = await createDepositCheckoutIntent(
        {
          provider: body.deposit_provider || 'stripe',
          referenceId: bookingId,
          amountCents: Math.round(deposit * 100),
          currency: bizRow?.currency || 'IRT',
          description: `Deposit for ${item.name}`,
          returnUrl: body.return_url || `${new URL(c.req.url).origin}/`,
        },
        {
          STRIPE_SECRET_KEY: c.env.STRIPE_SECRET_KEY || '',
          ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '',
        },
        fetchImpl,
      );
    }

    const batchStmts: DbPreparedStatement[] = [];
    if (body.hold_id) {
      batchStmts.push(c.env.DB.prepare('DELETE FROM service_slot_locks WHERE holder_id = ?').bind(body.hold_id));
      batchStmts.push(c.env.DB.prepare('DELETE FROM service_holds WHERE id = ?').bind(body.hold_id));
    }

    batchStmts.push(
      c.env.DB.prepare(
        `INSERT INTO bookings (id, catalog_item_id, staff_id, customer_id, customer_name, customer_phone, start_at, end_at, party_size, deposit_amount, deposit_paid, payment_intent_id, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
      ).bind(
        bookingId,
        item.id,
        assignedStaffId,
        body.customer_id ?? null,
        body.customer_name.trim(),
        String(body.customer_phone || ''),
        startAt,
        endAt,
        Math.max(1, Number(body.party_size || 1)),
        deposit,
        depositIntent?.intentId ?? null,
        deposit > 0 ? 'pending' : cfg?.auto_confirm === 0 ? 'pending' : 'confirmed',
        String(body.notes || ''),
        now,
        now,
      ),
      c.env.DB.prepare(
        `INSERT INTO service_booking_meta (booking_id, resource_id, manage_token_hash, intake_json, sequence_group_id)
         VALUES (?, ?, ?, ?, ?)`,
      ).bind(
        bookingId,
        resourceId,
        manageTokenHash,
        JSON.stringify(body.intake ?? {}),
        Array.isArray(body.service_ids) && body.service_ids.length > 1 ? body.service_ids.join(',') : null,
      ),
      ...lockKeys.map((k) =>
        c.env.DB.prepare('INSERT INTO service_slot_locks (lock_key, holder_type, holder_id, expires_at) VALUES (?, ?, ?, NULL)')
          .bind(k, 'booking', bookingId),
      ),
    );

    try {
      await c.env.DB.batch(batchStmts);
    } catch (err) {
      if (/UNIQUE|CONSTRAINT/i.test(String(err))) {
        return c.json(
          { success: false, error: 'slot_conflict', message: 'Selected time slot was just claimed by another booking.' },
          409,
        );
      }
      throw err;
    }

    const origin = new URL(c.req.url).origin;
    const manageUrl = `${origin}/book/manage/${manageToken}`;
    const biz = await c.env.DB.prepare('SELECT business_name FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ business_name: string }>()
      .catch(() => null);

    await sendTelegramBookingAlert(
      c.env.DB,
      {
        event: 'booked',
        businessName: biz?.business_name || 'CHTH Business',
        serviceName: item.name,
        customerName: body.customer_name.trim(),
        customerPhone: String(body.customer_phone || ''),
        startAt,
        manageUrl,
      },
      fetchImpl,
    );

    return c.json(
      {
        success: true,
        id: bookingId,
        staff_id: assignedStaffId,
        resource_id: resourceId,
        start_at: startAt,
        end_at: endAt,
        deposit: depositIntent,
        manage_token: manageToken,
        manage_url: manageUrl,
        ics_url: `${origin}/api/modules/service/appointments/${bookingId}/ics`,
      },
      201,
    );
  });

  // --- Admin / Desk appointment transition & reschedule ---
  r.patch('/appointments/:id', requirePermission(['admin', 'desk'], 'service.appointments.write'), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as {
      status?: string;
      start_at?: string;
      staff_id?: string | null;
      notes?: string;
      cancel_reason?: string;
    };

    const existing = await c.env.DB.prepare('SELECT * FROM bookings WHERE id = ?').bind(id).first<Record<string, any>>();
    if (!existing) return c.json({ success: false, message: 'Appointment not found.' }, 404);

    if (body.status && !['pending', 'confirmed', 'checked_in', 'completed', 'cancelled', 'no_show'].includes(body.status)) {
      return c.json({ success: false, message: 'Invalid status.' }, 400);
    }

    const now = new Date().toISOString();
    let newStartAt = String(existing.start_at);
    let newEndAt = String(existing.end_at);
    const nextStaffId = body.staff_id !== undefined ? body.staff_id : existing.staff_id;

    if (body.start_at && body.start_at !== existing.start_at) {
      const startMs = new Date(body.start_at).getTime();
      if (!Number.isFinite(startMs)) return c.json({ success: false, message: 'Invalid start_at.' }, 400);
      const origDurMs = Math.max(15 * 60_000, new Date(existing.end_at).getTime() - new Date(existing.start_at).getTime());
      newStartAt = new Date(startMs).toISOString();
      newEndAt = new Date(startMs + origDurMs).toISOString();

      const conflict = nextStaffId
        ? await c.env.DB.prepare(
            "SELECT id FROM bookings WHERE id != ? AND staff_id = ? AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
          )
            .bind(id, nextStaffId, newEndAt, newStartAt)
            .first()
        : await c.env.DB.prepare(
            "SELECT id FROM bookings WHERE id != ? AND catalog_item_id = ? AND staff_id IS NULL AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
          )
            .bind(id, existing.catalog_item_id, newEndAt, newStartAt)
            .first();
      if (conflict) {
        return c.json({ success: false, error: 'slot_conflict', message: 'New time conflicts with another booking.' }, 409);
      }

      const scopes: { type: 'staff' | 'resource' | 'service'; id: string }[] = [
        nextStaffId ? { type: 'staff', id: String(nextStaffId) } : { type: 'service', id: String(existing.catalog_item_id) },
      ];
      const lockKeys = buildSlotLockKeys(scopes, startMs, startMs + origDurMs);
      try {
        await c.env.DB.batch([
          c.env.DB.prepare('DELETE FROM service_slot_locks WHERE holder_id = ?').bind(id),
          ...lockKeys.map((k) =>
            c.env.DB.prepare('INSERT INTO service_slot_locks (lock_key, holder_type, holder_id, expires_at) VALUES (?, ?, ?, NULL)')
              .bind(k, 'booking', id),
          ),
        ]);
      } catch (err) {
        if (/UNIQUE|CONSTRAINT/i.test(String(err))) {
          return c.json({ success: false, error: 'slot_conflict', message: 'New slot is already locked.' }, 409);
        }
        throw err;
      }
    }

    const nextStatus = body.status || existing.status;
    await c.env.DB.prepare(
      `UPDATE bookings
       SET status = ?, start_at = ?, end_at = ?, staff_id = ?, notes = COALESCE(?, notes), updated_at = ?
       WHERE id = ?`,
    )
      .bind(nextStatus, newStartAt, newEndAt, nextStaffId ?? null, body.notes ?? null, now, id)
      .run();

    if (nextStatus === 'checked_in') {
      await c.env.DB.prepare(
        `INSERT INTO service_booking_meta (booking_id, manage_token_hash, checked_in_at)
         VALUES (?, '', ?) ON CONFLICT(booking_id) DO UPDATE SET checked_in_at = excluded.checked_in_at`,
      ).bind(id, now).run();
    } else if (nextStatus === 'completed') {
      await c.env.DB.prepare(
        `INSERT INTO service_booking_meta (booking_id, manage_token_hash, completed_at)
         VALUES (?, '', ?) ON CONFLICT(booking_id) DO UPDATE SET completed_at = excluded.completed_at`,
      ).bind(id, now).run();
    } else if (nextStatus === 'cancelled' || nextStatus === 'no_show') {
      await c.env.DB.prepare('DELETE FROM service_slot_locks WHERE holder_id = ?').bind(id).run();
      await c.env.DB.prepare(
        `INSERT INTO service_booking_meta (booking_id, manage_token_hash, cancelled_at, cancel_reason)
         VALUES (?, '', ?, ?) ON CONFLICT(booking_id) DO UPDATE SET cancelled_at = excluded.cancelled_at, cancel_reason = excluded.cancel_reason`,
      ).bind(id, now, String(body.cancel_reason || '')).run();
      const biz = await c.env.DB.prepare('SELECT business_name FROM business_settings WHERE id = ?').bind('business_config').first<{ business_name: string }>();
      await offerSlotToWaitlist(c.env.DB, String(existing.catalog_item_id), String(existing.start_at), biz?.business_name || 'CHTH', fetchImpl);
    }

    return c.json({ success: true, start_at: newStartAt, end_at: newEndAt, status: nextStatus });
  });

  // --- RFC-5545 ICS Download ---
  r.get('/appointments/:id/ics', async (c) => {
    const id = c.req.param('id');
    const row = await c.env.DB.prepare(
      `SELECT b.*, COALESCE(c.name, 'Appointment') AS service_name
       FROM bookings b LEFT JOIN catalog_items c ON c.id = b.catalog_item_id WHERE b.id = ?`,
    )
      .bind(id)
      .first<Record<string, any>>();
    if (!row) return c.json({ success: false, message: 'Appointment not found.' }, 404);
    const biz = await c.env.DB.prepare('SELECT business_name, address FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ business_name: string; address: string }>();
    const origin = new URL(c.req.url).origin;
    const ics = buildBookingIcs({
      id: String(row.id),
      summary: `${biz?.business_name || 'CHTH'} — ${row.service_name}`,
      description: `Customer: ${row.customer_name}`,
      location: biz?.address || '',
      startAt: String(row.start_at),
      endAt: String(row.end_at),
      url: origin,
    });
    return new Response(ics, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': `attachment; filename="booking-${id}.ics"`,
      },
    });
  });

  // --- Self-service manage link (GET / reschedule / cancel) ---
  async function loadByToken(db: DbHandle, token: string) {
    const hash = await sha256Hex(token);
    return db
      .prepare(
        `SELECT b.*, m.resource_id, m.cancelled_at, COALESCE(c.name, 'Service') AS service_name,
                COALESCE(cfg.cancel_window_hours, 24) AS cancel_window_hours
         FROM service_booking_meta m
         JOIN bookings b ON b.id = m.booking_id
         LEFT JOIN catalog_items c ON c.id = b.catalog_item_id
         LEFT JOIN service_configs cfg ON cfg.catalog_item_id = b.catalog_item_id
         WHERE m.manage_token_hash = ?`,
      )
      .bind(hash)
      .first<Record<string, any>>();
  }

  r.get('/manage/:token', async (c) => {
    const token = c.req.param('token');
    const row = await loadByToken(c.env.DB, token);
    if (!row) return c.json({ success: false, message: 'Booking link not found.' }, 404);
    const origin = new URL(c.req.url).origin;
    const hoursUntilStart = (new Date(row.start_at).getTime() - Date.now()) / 3600_000;
    const cancelWindow = Number(row.cancel_window_hours ?? 24);
    const canModify = row.status !== 'cancelled' && row.status !== 'completed' && hoursUntilStart >= cancelWindow;
    return c.json({
      booking: {
        id: row.id,
        catalog_item_id: row.catalog_item_id,
        service_name: row.service_name,
        staff_id: row.staff_id,
        customer_name: row.customer_name,
        start_at: row.start_at,
        end_at: row.end_at,
        status: row.status,
      },
      policy: {
        cancel_window_hours: cancelWindow,
        can_cancel: canModify,
        can_reschedule: canModify,
      },
      ics_url: `${origin}/api/modules/service/appointments/${row.id}/ics`,
      calendar_links: buildCalendarDeepLinks({
        summary: String(row.service_name),
        startAt: String(row.start_at),
        endAt: String(row.end_at),
      }),
    });
  });

  r.post('/manage/:token/reschedule', async (c) => {
    const token = c.req.param('token');
    const row = await loadByToken(c.env.DB, token);
    if (!row) return c.json({ success: false, message: 'Booking link not found.' }, 404);
    if (row.status === 'cancelled') return c.json({ success: false, message: 'Booking is already cancelled.' }, 400);

    const hoursUntilStart = (new Date(row.start_at).getTime() - Date.now()) / 3600_000;
    if (hoursUntilStart < Number(row.cancel_window_hours ?? 24)) {
      return c.json({ success: false, error: 'cancel_window_closed', message: 'Self-service change window has closed.' }, 409);
    }

    const body = (await c.req.json()) as { start_at?: string };
    const startMs = new Date(String(body.start_at || '')).getTime();
    if (!Number.isFinite(startMs)) return c.json({ success: false, message: 'Invalid start_at.' }, 400);

    const durMs = Math.max(15 * 60_000, new Date(row.end_at).getTime() - new Date(row.start_at).getTime());
    const newStartAt = new Date(startMs).toISOString();
    const newEndAt = new Date(startMs + durMs).toISOString();

    const conflict = row.staff_id
      ? await c.env.DB.prepare(
          "SELECT id FROM bookings WHERE id != ? AND staff_id = ? AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
        )
          .bind(row.id, row.staff_id, newEndAt, newStartAt)
          .first()
      : await c.env.DB.prepare(
          "SELECT id FROM bookings WHERE id != ? AND catalog_item_id = ? AND staff_id IS NULL AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
        )
          .bind(row.id, row.catalog_item_id, newEndAt, newStartAt)
          .first();
    if (conflict) return c.json({ success: false, error: 'slot_conflict', message: 'Selected time is unavailable.' }, 409);

    const scopes: { type: 'staff' | 'resource' | 'service'; id: string }[] = [
      row.staff_id ? { type: 'staff', id: String(row.staff_id) } : { type: 'service', id: String(row.catalog_item_id) },
    ];
    const lockKeys = buildSlotLockKeys(scopes, startMs, startMs + durMs);

    try {
      await c.env.DB.batch([
        c.env.DB.prepare('DELETE FROM service_slot_locks WHERE holder_id = ?').bind(row.id),
        c.env.DB.prepare('UPDATE bookings SET start_at = ?, end_at = ?, updated_at = ? WHERE id = ?').bind(
          newStartAt,
          newEndAt,
          new Date().toISOString(),
          row.id,
        ),
        c.env.DB.prepare('UPDATE service_booking_meta SET rescheduled_from = ? WHERE booking_id = ?').bind(row.start_at, row.id),
        ...lockKeys.map((k) =>
          c.env.DB.prepare('INSERT INTO service_slot_locks (lock_key, holder_type, holder_id, expires_at) VALUES (?, ?, ?, NULL)')
            .bind(k, 'booking', row.id),
        ),
      ]);
    } catch (err) {
      if (/UNIQUE|CONSTRAINT/i.test(String(err))) {
        return c.json({ success: false, error: 'slot_conflict', message: 'Selected time is unavailable.' }, 409);
      }
      throw err;
    }

    const biz = await c.env.DB.prepare('SELECT business_name FROM business_settings WHERE id = ?').bind('business_config').first<{ business_name: string }>();
    await sendTelegramBookingAlert(
      c.env.DB,
      {
        event: 'rescheduled',
        businessName: biz?.business_name || 'CHTH Business',
        serviceName: String(row.service_name),
        customerName: String(row.customer_name),
        customerPhone: String(row.customer_phone || ''),
        startAt: newStartAt,
      },
      fetchImpl,
    );

    return c.json({ success: true, start_at: newStartAt, end_at: newEndAt });
  });

  r.post('/manage/:token/cancel', async (c) => {
    const token = c.req.param('token');
    const row = await loadByToken(c.env.DB, token);
    if (!row) return c.json({ success: false, message: 'Booking link not found.' }, 404);
    if (row.status === 'cancelled') return c.json({ success: true, alreadyCancelled: true });

    const hoursUntilStart = (new Date(row.start_at).getTime() - Date.now()) / 3600_000;
    if (hoursUntilStart < Number(row.cancel_window_hours ?? 24)) {
      return c.json({ success: false, error: 'cancel_window_closed', message: 'Cancellation window has passed.' }, 409);
    }

    const body = (await c.req.json().catch(() => ({}))) as { reason?: string };
    const now = new Date().toISOString();
    await c.env.DB.batch([
      c.env.DB.prepare("UPDATE bookings SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now, row.id),
      c.env.DB.prepare('UPDATE service_booking_meta SET cancelled_at = ?, cancel_reason = ? WHERE booking_id = ?').bind(
        now,
        String(body.reason || ''),
        row.id,
      ),
      c.env.DB.prepare('DELETE FROM service_slot_locks WHERE holder_id = ?').bind(row.id),
    ]);

    const biz = await c.env.DB.prepare('SELECT business_name FROM business_settings WHERE id = ?').bind('business_config').first<{ business_name: string }>();
    await sendTelegramBookingAlert(
      c.env.DB,
      {
        event: 'cancelled',
        businessName: biz?.business_name || 'CHTH Business',
        serviceName: String(row.service_name),
        customerName: String(row.customer_name),
        startAt: String(row.start_at),
      },
      fetchImpl,
    );
    const offered = await offerSlotToWaitlist(c.env.DB, String(row.catalog_item_id), String(row.start_at), biz?.business_name || 'CHTH', fetchImpl);

    return c.json({ success: true, waitlist_offered: Boolean(offered) });
  });

  // --- Waitlist ---
  r.get('/waitlist', requirePermission(['admin', 'desk'], 'service.appointments.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_waitlist ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/waitlist', async (c) => {
    const body = (await c.req.json()) as {
      catalog_item_id?: string;
      preferred_date?: string;
      staff_id?: string | null;
      customer_name?: string;
      customer_phone?: string;
    };
    if (!body.catalog_item_id || !body.preferred_date || !body.customer_name || !body.customer_phone) {
      return c.json({ success: false, message: 'catalog_item_id, preferred_date, customer_name, customer_phone required.' }, 400);
    }
    const id = `wl_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      "INSERT INTO service_waitlist (id, catalog_item_id, preferred_date, staff_id, customer_name, customer_phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'waiting', ?)",
    )
      .bind(id, body.catalog_item_id, body.preferred_date.slice(0, 10), body.staff_id ?? null, body.customer_name.trim(), body.customer_phone.trim(), new Date().toISOString())
      .run();
    return c.json({ success: true, id }, 201);
  });

  // --- Group classes & session packs ---
  r.get('/classes/series', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_class_series WHERE active = 1 ORDER BY weekday, start_time').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/classes/series', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, any>;
    const titleFa = String(body.title_fa || body.title_en || '').trim();
    if (!titleFa) return c.json({ success: false, message: 'Class title required.' }, 400);
    const id = `cls_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      'INSERT INTO service_class_series (id, title_fa, title_en, staff_id, resource_id, weekday, start_time, duration_minutes, capacity, price, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)',
    )
      .bind(
        id,
        titleFa,
        String(body.title_en || titleFa),
        body.staff_id ?? null,
        body.resource_id ?? null,
        Number(body.weekday ?? 6),
        String(body.start_time || '10:00'),
        Math.max(15, Number(body.duration_minutes || 60)),
        Math.max(1, Number(body.capacity || 10)),
        Math.max(0, Number(body.price || 0)),
        new Date().toISOString(),
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.get('/classes/sessions', async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT cs.*, s.title_fa, s.title_en, s.price FROM service_class_sessions cs
       JOIN service_class_series s ON s.id = cs.series_id
       ORDER BY cs.start_at ASC LIMIT 200`,
    ).all();
    return c.json({ data: results ?? [] });
  });

  r.post('/classes/sessions', requirePermission(['admin'], 'service.schedule.write'), async (c) => {
    const body = (await c.req.json()) as { series_id?: string; start_at?: string; duration_minutes?: number; capacity?: number };
    if (!body.series_id || !body.start_at) return c.json({ success: false, message: 'series_id and start_at required.' }, 400);
    const series = await c.env.DB.prepare('SELECT duration_minutes, capacity FROM service_class_series WHERE id = ?')
      .bind(body.series_id)
      .first<{ duration_minutes: number; capacity: number }>();
    if (!series) return c.json({ success: false, message: 'Class series not found.' }, 404);
    const startMs = new Date(body.start_at).getTime();
    const durMin = Math.max(15, Number(body.duration_minutes || series.duration_minutes));
    const id = `cses_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      "INSERT INTO service_class_sessions (id, series_id, start_at, end_at, capacity, enrolled_count, status) VALUES (?, ?, ?, ?, ?, 0, 'scheduled')",
    )
      .bind(id, body.series_id, new Date(startMs).toISOString(), new Date(startMs + durMin * 60_000).toISOString(), Math.max(1, Number(body.capacity || series.capacity)))
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.post('/classes/sessions/:id/enroll', async (c) => {
    const sessionId = c.req.param('id');
    const body = (await c.req.json()) as { customer_id?: string | null; customer_name?: string; customer_phone?: string; pack_id?: string | null };
    if (!body.customer_name) return c.json({ success: false, message: 'customer_name required.' }, 400);

    const session = await c.env.DB.prepare('SELECT * FROM service_class_sessions WHERE id = ?')
      .bind(sessionId)
      .first<{ id: string; capacity: number; enrolled_count: number }>();
    if (!session) return c.json({ success: false, message: 'Class session not found.' }, 404);

    // Conditional atomic spot decrement/increment prevents overbooking capacity races
    const inc = await c.env.DB.prepare(
      'UPDATE service_class_sessions SET enrolled_count = enrolled_count + 1 WHERE id = ? AND enrolled_count < capacity',
    )
      .bind(sessionId)
      .run();
    if (!inc.meta?.changes) {
      return c.json({ success: false, error: 'class_full', message: 'Class session is full.' }, 409);
    }

    if (body.pack_id) {
      const dec = await c.env.DB.prepare(
        'UPDATE service_packs SET remaining_credits = remaining_credits - 1 WHERE id = ? AND remaining_credits > 0',
      )
        .bind(body.pack_id)
        .run();
      if (!dec.meta?.changes) {
        await c.env.DB.prepare('UPDATE service_class_sessions SET enrolled_count = MAX(0, enrolled_count - 1) WHERE id = ?').bind(sessionId).run();
        return c.json({ success: false, error: 'pack_empty', message: 'Session pack has no remaining credits.' }, 409);
      }
    }

    const id = `cen_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      "INSERT INTO service_class_enrollments (id, session_id, customer_id, customer_name, customer_phone, pack_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'enrolled', ?)",
    )
      .bind(id, sessionId, body.customer_id ?? null, body.customer_name.trim(), String(body.customer_phone || ''), body.pack_id ?? null, new Date().toISOString())
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.get('/packs', requirePermission(['admin', 'desk'], 'service.appointments.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM service_packs ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/packs', requirePermission(['admin', 'desk'], 'service.appointments.write'), async (c) => {
    const body = (await c.req.json()) as { customer_id?: string | null; customer_name?: string; customer_phone?: string; title?: string; total_credits?: number; expires_at?: string | null };
    if (!body.customer_name || !body.title) return c.json({ success: false, message: 'customer_name and title required.' }, 400);
    const credits = Math.max(1, Number(body.total_credits || 5));
    const id = `pck_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      'INSERT INTO service_packs (id, customer_id, customer_name, customer_phone, title, total_credits, remaining_credits, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, body.customer_id ?? null, body.customer_name.trim(), String(body.customer_phone || ''), body.title.trim(), credits, credits, body.expires_at ?? null, new Date().toISOString())
      .run();
    return c.json({ success: true, id }, 201);
  });

  // --- Booking Reports ---
  r.get('/reports', requirePermission(['admin', 'desk'], 'service.appointments.read'), async (c) => {
    const summary = await c.env.DB.prepare(
      `SELECT COUNT(*) AS total,
              SUM(CASE WHEN status IN ('confirmed','checked_in','completed') THEN 1 ELSE 0 END) AS active_or_completed,
              SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed,
              SUM(CASE WHEN status = 'no_show' THEN 1 ELSE 0 END) AS no_shows,
              SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
       FROM bookings`,
    ).first<Record<string, number>>();
    const byService = (
      await c.env.DB.prepare(
        `SELECT b.catalog_item_id, COALESCE(c.name, b.catalog_item_id) AS service_name,
                COUNT(*) AS count, COALESCE(SUM(c.base_price), 0) AS est_revenue
         FROM bookings b
         LEFT JOIN catalog_items c ON c.id = b.catalog_item_id
         WHERE b.status != 'cancelled'
         GROUP BY b.catalog_item_id
         ORDER BY count DESC LIMIT 20`,
      ).all()
    ).results ?? [];
    const total = Number(summary?.total || 0);
    const noShows = Number(summary?.no_shows || 0);
    return c.json({
      summary: {
        total,
        completed: Number(summary?.completed || 0),
        cancelled: Number(summary?.cancelled || 0),
        no_shows: noShows,
        no_show_rate: total > 0 ? Number((noShows / total).toFixed(3)) : 0,
      },
      by_service: byService,
    });
  });

  // --- Embeddable Booking Widget Script ---
  r.get('/embed.js', (c) => {
    const origin = new URL(c.req.url).origin;
    const js = `(function(){var d=document,el=d.currentScript&&d.currentScript.parentElement||d.body,f=d.createElement('iframe');f.src=${JSON.stringify(`${origin}/book?embed=1`)};f.style.cssText='width:100%;min-height:560px;border:1px solid #d4d4d8;border-radius:12px;';el.appendChild(f);})();\n`;
    return c.text(js, 200, { 'Content-Type': 'application/javascript; charset=utf-8' });
  });

  // --- Group Events (legacy endpoint preserved) ---
  r.get('/events', async (c) => {
    const authed = c.get('authed');
    const { results } = await c.env.DB.prepare(
      authed ? 'SELECT * FROM events ORDER BY start_date DESC' : "SELECT * FROM events WHERE visibility = 'public' AND status = 'published' ORDER BY start_date ASC",
    ).all();
    return c.json({ data: results ?? [] });
  });
}

export { parseJsonSafe };
