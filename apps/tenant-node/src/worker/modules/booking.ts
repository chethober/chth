import { Hono } from 'hono';
import { requireModule } from '@chth/auth-sdk';
import { getPaymentAdapter } from '@chth/ui/payments';
import type { PaymentProviderId } from '@chth/types';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from '../core/auth.ts';

export function createBookingRouter(): Hono<TenantEnv> {
  const router = new Hono<TenantEnv>();
  router.use('*', requireModule('booking'));

  router.get('/schedules', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM staff_schedules ORDER BY staff_id, weekday').all();
    return c.json({ data: results ?? [] });
  });

  router.put('/schedules', requireAuth(['admin']), async (c) => {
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

  router.get('/availability', async (c) => {
    const serviceId = c.req.query('catalog_item_id');
    const date = c.req.query('date') || new Date().toISOString().slice(0, 10);
    const staffId = c.req.query('staff_id');
    if (!serviceId) return c.json({ success: false, message: 'catalog_item_id required.' }, 400);

    const item = await c.env.DB.prepare('SELECT duration_minutes, buffer_minutes FROM catalog_items WHERE id = ?')
      .bind(serviceId)
      .first<{ duration_minutes: number | null; buffer_minutes: number }>();
    const durationMin = Math.max(15, Number(item?.duration_minutes || 30));

    const dayStart = `${date}T00:00:00.000Z`;
    const dayEnd = `${date}T23:59:59.999Z`;
    const existing = (
      await c.env.DB.prepare(
        staffId
          ? "SELECT start_at, end_at FROM bookings WHERE staff_id = ? AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ?"
          : "SELECT start_at, end_at FROM bookings WHERE status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ?",
      )
        .bind(...(staffId ? [staffId, dayEnd, dayStart] : [dayEnd, dayStart]))
        .all<{ start_at: string; end_at: string }>()
    ).results ?? [];

    const slots: { start_at: string; end_at: string; available: boolean }[] = [];
    for (let hour = 9; hour < 18; hour++) {
      const start = new Date(`${date}T${String(hour).padStart(2, '0')}:00:00.000Z`);
      const end = new Date(start.getTime() + durationMin * 60_000);
      const conflict = existing.some(
        (b) => new Date(b.start_at).getTime() < end.getTime() && new Date(b.end_at).getTime() > start.getTime(),
      );
      slots.push({ start_at: start.toISOString(), end_at: end.toISOString(), available: !conflict });
    }
    return c.json({ date, duration_minutes: durationMin, slots });
  });

  router.get('/appointments', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM bookings ORDER BY start_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  router.post('/appointments', async (c) => {
    const body = (await c.req.json()) as {
      catalog_item_id?: string;
      staff_id?: string | null;
      customer_id?: string | null;
      customer_name?: string;
      customer_phone?: string;
      start_at?: string;
      party_size?: number;
      deposit_provider?: PaymentProviderId;
      return_url?: string;
      notes?: string;
    };
    if (!body.catalog_item_id || !body.start_at || !body.customer_name) {
      return c.json({ success: false, message: 'catalog_item_id, start_at, and customer_name required.' }, 400);
    }

    const item = await c.env.DB.prepare('SELECT id, name, duration_minutes, buffer_minutes, deposit_amount FROM catalog_items WHERE id = ?')
      .bind(body.catalog_item_id)
      .first<{ id: string; name: string; duration_minutes: number | null; buffer_minutes: number; deposit_amount: number }>();
    if (!item) return c.json({ success: false, message: 'Bookable service not found.' }, 404);

    const startMs = new Date(body.start_at).getTime();
    if (!Number.isFinite(startMs)) return c.json({ success: false, message: 'Invalid start_at timestamp.' }, 400);
    const totalMin = Math.max(15, Number(item.duration_minutes || 30)) + Number(item.buffer_minutes || 0);
    const startAt = new Date(startMs).toISOString();
    const endAt = new Date(startMs + totalMin * 60_000).toISOString();

    // Conflict prevention check: reject overlapping active bookings for staff (or resource if unassigned)
    const overlap = body.staff_id
      ? await c.env.DB.prepare(
          "SELECT id FROM bookings WHERE staff_id = ? AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
        )
          .bind(body.staff_id, endAt, startAt)
          .first()
      : await c.env.DB.prepare(
          "SELECT id FROM bookings WHERE catalog_item_id = ? AND staff_id IS NULL AND status NOT IN ('cancelled','no_show') AND start_at < ? AND end_at > ? LIMIT 1",
        )
          .bind(item.id, endAt, startAt)
          .first();

    if (overlap) {
      return c.json(
        { success: false, error: 'slot_conflict', message: 'Selected time slot conflicts with an existing booking.' },
        409,
      );
    }

    const bookingId = `bkg_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const deposit = Number(item.deposit_amount || 0);
    let depositIntent: { intentId: string; checkoutUrl: string } | null = null;

    if (deposit > 0) {
      const adapter = getPaymentAdapter(body.deposit_provider || 'stripe');
      const intent = await adapter.createCheckoutIntent(
        {
          referenceId: bookingId,
          amountCents: Math.round(deposit * 100),
          currency: 'USD',
          description: `Deposit for ${item.name}`,
          returnUrl: body.return_url || `${new URL(c.req.url).origin}/`,
        },
        {
          STRIPE_SECRET_KEY: c.env.STRIPE_SECRET_KEY || '',
          ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '',
        },
      );
      depositIntent = { intentId: intent.intentId, checkoutUrl: intent.checkoutUrl };
    }

    await c.env.DB.prepare(
      `INSERT INTO bookings (id, catalog_item_id, staff_id, customer_id, customer_name, customer_phone, start_at, end_at, party_size, deposit_amount, deposit_paid, payment_intent_id, status, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    )
      .bind(
        bookingId,
        item.id,
        body.staff_id ?? null,
        body.customer_id ?? null,
        body.customer_name.trim(),
        String(body.customer_phone || ''),
        startAt,
        endAt,
        Math.max(1, Number(body.party_size || 1)),
        deposit,
        depositIntent?.intentId ?? null,
        deposit > 0 ? 'pending' : 'confirmed',
        String(body.notes || ''),
        now,
        now,
      )
      .run();

    return c.json({ success: true, id: bookingId, start_at: startAt, end_at: endAt, deposit: depositIntent }, 201);
  });

  // Group Events (migrated from chth.cafe)
  router.get('/events', async (c) => {
    const authed = c.get('authed');
    const { results } = await c.env.DB.prepare(
      authed ? 'SELECT * FROM events ORDER BY start_date DESC' : "SELECT * FROM events WHERE visibility = 'public' AND status = 'published' ORDER BY start_date ASC",
    ).all();
    return c.json({ data: results ?? [] });
  });

  return router;
}
