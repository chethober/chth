import type { Hono } from 'hono';
import { canAccessModule } from '@chth/auth-sdk';
import type { OrderType } from '@chth/types';
import type { TenantEnv } from '../env.ts';
import { buildJournalStatements } from './accounting.ts';
import { requireAuth } from './auth.ts';
import { bumpSyncVersion } from './db.ts';

interface OrderItemInput {
  catalog_item_id: string;
  quantity?: number;
  variants?: string[];
  variant_ids?: string[];
  assigned_staff_id?: string | null;
  discount_amount?: number;
  for_person?: string;
}

export function registerOrderRoutes(app: Hono<TenantEnv>) {
  app.get('/api/orders', requireAuth(['admin', 'desk']), async (c) => {
    const status = c.req.query('status');
    const stmt = status
      ? c.env.DB.prepare('SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT 200').bind(status)
      : c.env.DB.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200');
    const orders = (await stmt.all()).results ?? [];
    const items = (await c.env.DB.prepare('SELECT * FROM order_items ORDER BY id DESC LIMIT 1000').all()).results ?? [];
    return c.json({ orders, items });
  });

  app.post('/api/orders', async (c) => {
    const body = (await c.req.json()) as {
      id?: string;
      customer_id?: string | null;
      customer_name?: string;
      order_type?: OrderType;
      table_id?: string | null;
      payment_method?: string;
      shipping_fee?: number;
      tip_amount?: number;
      discount_amount?: number;
      guest_note?: string;
      pickup_at?: string | null;
      items?: OrderItemInput[];
    };

    if (!Array.isArray(body.items) || body.items.length === 0) {
      return c.json({ success: false, message: 'Order requires at least one item.' }, 400);
    }

    const orderId = body.id && /^[a-zA-Z0-9_-]{8,80}$/.test(body.id) ? body.id : `ord_${crypto.randomUUID()}`;
    const existing = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first();
    if (existing) return c.json({ success: true, data: existing, replayed: true });

    const settings = await c.env.DB.prepare('SELECT tax_rate, currency, module_configs_json FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ tax_rate: number; currency: string; module_configs_json: string }>();
    const taxRate = Number(settings?.tax_rate ?? 0);
    const currency = settings?.currency || 'USD';

    const authed = c.get('authed') === true;
    const now = new Date().toISOString();
    const orderNumber = `#${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    let subtotal = 0;
    let totalLineDiscounts = 0;
    const itemStmts: D1PreparedStatement[] = [];
    const skuDeductions: D1PreparedStatement[] = [];
    const kdsItems: { name: string; quantity: number; variants: string[] }[] = [];
    const resolvedItemIds: { id: string; quantity: number; variantIds: string[] }[] = [];

    for (const line of body.items) {
      const qty = Math.max(1, Math.round(Number(line.quantity || 1)));
      const item = await c.env.DB.prepare('SELECT * FROM catalog_items WHERE id = ? AND is_active = 1')
        .bind(line.catalog_item_id)
        .first<Record<string, any>>();
      if (!item) {
        return c.json({ success: false, message: `Item ${line.catalog_item_id} not found or inactive.` }, 400);
      }

      let unitPrice = Number(item.base_price || 0);
      const variantIds = Array.isArray(line.variant_ids) ? line.variant_ids : [];
      if (variantIds.length > 0) {
        for (const vid of variantIds) {
          const v = await c.env.DB.prepare('SELECT price_modifier FROM catalog_variants WHERE id = ? AND catalog_item_id = ?')
            .bind(vid, item.id)
            .first<{ price_modifier: number }>();
          if (v) unitPrice += Number(v.price_modifier || 0);
        }
      }

      const lineDiscount = authed ? Math.max(0, Number(line.discount_amount || 0)) : 0;
      const lineTotal = Number((qty * unitPrice - lineDiscount).toFixed(2));
      subtotal += qty * unitPrice;
      totalLineDiscounts += lineDiscount;

      itemStmts.push(
        c.env.DB.prepare(
          `INSERT INTO order_items (id, order_id, catalog_item_id, item_type, item_name, assigned_staff_id, quantity, unit_price, variants_json, discount_amount, for_person, item_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
          `oi_${crypto.randomUUID()}`,
          orderId,
          item.id,
          item.item_type,
          item.name,
          line.assigned_staff_id ?? null,
          qty,
          unitPrice,
          JSON.stringify(line.variants ?? []),
          lineDiscount,
          String(line.for_person || '').slice(0, 60),
          lineTotal,
        ),
      );

      // Direct physical SKU stock tracking (Core)
      if (item.track_inventory && item.stock_qty !== null) {
        if (Number(item.stock_qty) < qty) {
          return c.json({ success: false, message: `Insufficient stock for ${item.name}.` }, 409);
        }
        skuDeductions.push(
          c.env.DB.prepare('UPDATE catalog_items SET stock_qty = stock_qty - ?, updated_at = ? WHERE id = ?')
            .bind(qty, now, item.id),
        );
      }

      resolvedItemIds.push({ id: item.id, quantity: qty, variantIds });
      if (item.item_type === 'menu_item') {
        kdsItems.push({ name: item.name, quantity: qty, variants: line.variants ?? [] });
      }
    }

    const orderDiscount = authed ? Math.max(totalLineDiscounts, Number(body.discount_amount || 0)) : totalLineDiscounts;
    const taxableBase = Math.max(0, subtotal - orderDiscount);
    const taxAmount = Number(((taxableBase * taxRate) / 100).toFixed(2));
    const shippingFee = Math.max(0, Number(body.shipping_fee || 0));
    const tipAmount = Math.max(0, Number(body.tip_amount || 0));
    const totalAmount = Number((taxableBase + taxAmount + shippingFee).toFixed(2));
    const paymentMethod = String(body.payment_method || 'card');
    const orderType: OrderType = body.order_type || 'pos_sale';
    const status = authed && orderType === 'pos_sale' ? 'fulfilled' : 'open';

    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `INSERT INTO orders (
           id, order_number, customer_id, customer_name, order_type, table_id,
           subtotal, tax_amount, discount_amount, shipping_fee, tip_amount, deposit_applied,
           total_amount, currency, payment_method, payment_status, status, pickup_at, guest_note, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        orderId,
        orderNumber,
        body.customer_id ?? null,
        String(body.customer_name || 'Walk-in Customer').slice(0, 120),
        orderType,
        body.table_id ?? null,
        Number(subtotal.toFixed(2)),
        taxAmount,
        Number(orderDiscount.toFixed(2)),
        shippingFee,
        tipAmount,
        totalAmount,
        currency,
        paymentMethod,
        authed ? 'paid' : 'unpaid',
        status,
        body.pickup_at ?? null,
        String(body.guest_note || '').slice(0, 280),
        now,
        now,
      ),
      ...itemStmts,
      ...skuDeductions,
    ];

    // Automatic balanced double-entry journal entry for paid orders
    if (authed && totalAmount > 0) {
      const totalCents = Math.round(totalAmount * 100);
      const taxCents = Math.round(taxAmount * 100);
      const revCents = totalCents - taxCents;
      const assetAcc = paymentMethod === 'cash' ? '1000' : '1010';
      const lines = [
        { accountCode: assetAcc, debitCents: totalCents, memo: `Order ${orderNumber}` },
        ...(revCents > 0 ? [{ accountCode: '4000', creditCents: revCents, memo: 'Sales revenue' }] : []),
        ...(taxCents > 0 ? [{ accountCode: '2200', creditCents: taxCents, memo: 'Sales tax' }] : []),
      ];
      stmts.push(
        ...buildJournalStatements(c.env.DB, {
          referenceType: 'order',
          referenceId: orderId,
          description: `Order ${orderNumber} (${paymentMethod})`,
          entryDate: now.slice(0, 10),
          createdBy: c.get('actorId'),
          lines,
        }),
      );
    }

    const licenseEval = c.get('license') ?? { state: 'missing' as const, payload: null };

    // Optional Module Hook: Inventory BOM recipe deduction
    if (canAccessModule(licenseEval, 'inventory', 'POST').allowed) {
      for (const item of resolvedItemIds) {
        const recipes = (
          await c.env.DB.prepare('SELECT stock_item_id, quantity_required FROM recipes WHERE catalog_item_id = ?')
            .bind(item.id)
            .all<{ stock_item_id: string; quantity_required: number }>()
        ).results ?? [];

        for (const r of recipes) {
          const qtyUsed = Number((r.quantity_required * item.quantity).toFixed(6));
          if (qtyUsed > 0) {
            stmts.push(
              c.env.DB.prepare(
                "INSERT INTO inventory_movements (id, stock_item_id, kind, quantity, notes, order_id, reason, created_at) VALUES (?, ?, 'consumption', ?, 'Order BOM deduction', ?, '', ?)",
              ).bind(`mov_${crypto.randomUUID()}`, r.stock_item_id, -qtyUsed, orderId, now),
            );
          }
        }
      }
    }

    // Optional Module Hook: Cafe-Menu KDS kitchen ticket emission
    if (kdsItems.length > 0 && canAccessModule(licenseEval, 'cafe-menu', 'POST').allowed) {
      stmts.push(
        c.env.DB.prepare(
          "INSERT INTO kitchen_tickets (id, order_id, station, status, items_json, created_at, updated_at) VALUES (?, ?, 'bar', 'queued', ?, ?, ?)",
        ).bind(`kds_${crypto.randomUUID()}`, orderId, JSON.stringify(kdsItems), now, now),
      );
    }

    // Optional Module Hook: Loyalty points & cashback accrual
    if (authed && body.customer_id && canAccessModule(licenseEval, 'loyalty', 'POST').allowed) {
      const points = Math.floor(totalAmount);
      const cashbackCents = Math.round(totalAmount * 100 * 0.02); // default 2% cashback
      if (points > 0 || cashbackCents > 0) {
        stmts.push(
          c.env.DB.prepare(
            "INSERT INTO customer_ledger (id, customer_id, order_id, kind, stamps, points, cashback_cents, wallet_delta_cents, note, created_at) VALUES (?, ?, ?, 'earn', 1, ?, ?, ?, ?, ?)",
          ).bind(`led_${crypto.randomUUID()}`, body.customer_id, orderId, points, cashbackCents, cashbackCents, `Order ${orderNumber}`, now),
          c.env.DB.prepare('UPDATE customers SET wallet_balance_cents = wallet_balance_cents + ?, updated_at = ? WHERE id = ?')
            .bind(cashbackCents, now, body.customer_id),
        );
      }
    }

    try {
      await c.env.DB.batch(stmts);
    } catch (err) {
      if (String(err).includes('Insufficient stock')) {
        return c.json({ success: false, message: 'Insufficient ingredient stock for this order.' }, 409);
      }
      throw err;
    }

    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true, data: { id: orderId, order_number: orderNumber, total_amount: totalAmount, status } }, 201);
  });

  app.put('/api/orders/:id/status', requireAuth(['admin', 'desk']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as { status?: string };
    if (!['open', 'in_progress', 'fulfilled', 'cancelled'].includes(String(body.status))) {
      return c.json({ success: false, message: 'Invalid order status.' }, 400);
    }
    await c.env.DB.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
      .bind(body.status, new Date().toISOString(), id)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
  });
}
