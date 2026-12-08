import { Hono } from 'hono';
import { requireModule } from '@chth/auth-sdk';
import { getPaymentAdapter } from '@chth/ui/payments';
import type { PaymentProviderId } from '@chth/types';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from '../core/auth.ts';

export function createStorefrontRouter(): Hono<TenantEnv> {
  const router = new Hono<TenantEnv>();
  router.use('*', requireModule('storefront'));

  router.get('/shipping-zones', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM shipping_zones WHERE active = 1 ORDER BY name').all();
    return c.json({ data: results ?? [] });
  });

  router.post('/shipping-zones', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as {
      name?: string;
      countries?: string[];
      flat_rate?: number;
      free_over_subtotal?: number | null;
    };
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Shipping zone name required.' }, 400);
    const id = `shpz_${crypto.randomUUID()}`;
    await c.env.DB.prepare(
      'INSERT INTO shipping_zones (id, name, countries_json, flat_rate, free_over_subtotal, active) VALUES (?, ?, ?, ?, ?, 1)',
    )
      .bind(id, name, JSON.stringify(body.countries ?? []), Number(body.flat_rate || 0), body.free_over_subtotal ?? null)
      .run();
    return c.json({ success: true, id }, 201);
  });

  router.post('/checkout', async (c) => {
    const body = (await c.req.json()) as {
      order_id?: string;
      provider?: PaymentProviderId;
      return_url?: string;
      recipient?: Record<string, string>;
      zone_id?: string | null;
    };
    if (!body.order_id) return c.json({ success: false, message: 'order_id required.' }, 400);
    const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(body.order_id)
      .first<{ id: string; order_number: string; total_amount: number; currency: string }>();
    if (!order) return c.json({ success: false, message: 'Order not found.' }, 404);

    const provider: PaymentProviderId = body.provider || 'stripe';
    const adapter = getPaymentAdapter(provider);
    const origin = new URL(c.req.url).origin;
    const intent = await adapter.createCheckoutIntent(
      {
        referenceId: order.id,
        amountCents: Math.round(Number(order.total_amount) * 100),
        currency: order.currency || 'USD',
        description: `Order ${order.order_number}`,
        returnUrl: body.return_url || `${origin}/?order=${order.id}`,
      },
      {
        STRIPE_SECRET_KEY: c.env.STRIPE_SECRET_KEY || '',
        ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '',
      },
    );

    const now = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        "INSERT INTO payment_transactions (id, order_id, provider, intent_id, amount_cents, currency, status, raw_payload_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
      ).bind(
        `ptx_${crypto.randomUUID()}`,
        order.id,
        provider,
        intent.intentId,
        Math.round(Number(order.total_amount) * 100),
        order.currency || 'USD',
        JSON.stringify(intent.raw ?? {}),
        now,
        now,
      ),
    ];

    if (body.recipient) {
      stmts.push(
        c.env.DB.prepare(
          "INSERT INTO shipments (id, order_id, zone_id, status, recipient_json, created_at, updated_at) VALUES (?, ?, ?, 'pending', ?, ?, ?)",
        ).bind(`shp_${crypto.randomUUID()}`, order.id, body.zone_id ?? null, JSON.stringify(body.recipient), now, now),
      );
    }

    await c.env.DB.batch(stmts);
    return c.json({ success: true, intent }, 201);
  });

  router.post('/webhooks/:provider', async (c) => {
    const provider = c.req.param('provider') as PaymentProviderId;
    const adapter = getPaymentAdapter(provider);
    const verified = await adapter.verifyWebhook(c.req.raw, {
      STRIPE_WEBHOOK_SECRET: c.env.STRIPE_WEBHOOK_SECRET || '',
    });
    if (!verified.valid || !verified.intentId) {
      return c.json({ success: false, message: verified.error || 'Webhook verification failed.' }, 400);
    }
    const now = new Date().toISOString();
    const newStatus = verified.status === 'succeeded' ? 'succeeded' : verified.status === 'refunded' ? 'refunded' : 'failed';
    await c.env.DB.prepare('UPDATE payment_transactions SET status = ?, updated_at = ? WHERE intent_id = ?')
      .bind(newStatus, now, verified.intentId)
      .run();
    if (verified.referenceId && newStatus === 'succeeded') {
      await c.env.DB.prepare("UPDATE orders SET payment_status = 'paid', external_payment_ref = ?, updated_at = ? WHERE id = ?")
        .bind(verified.intentId, now, verified.referenceId)
        .run();
    }
    return c.json({ success: true, status: newStatus });
  });

  router.get('/shipments', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM shipments ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  router.put('/shipments/:id', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as { status?: string; carrier?: string; tracking_number?: string };
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'UPDATE shipments SET status = COALESCE(?, status), carrier = COALESCE(?, carrier), tracking_number = COALESCE(?, tracking_number), shipped_at = CASE WHEN ? = \'shipped\' THEN COALESCE(shipped_at, ?) ELSE shipped_at END, delivered_at = CASE WHEN ? = \'delivered\' THEN COALESCE(delivered_at, ?) ELSE delivered_at END, updated_at = ? WHERE id = ?',
    )
      .bind(
        body.status ?? null,
        body.carrier ?? null,
        body.tracking_number ?? null,
        body.status ?? '',
        now,
        body.status ?? '',
        now,
        now,
        c.req.param('id'),
      )
      .run();
    return c.json({ success: true });
  });

  return router;
}
