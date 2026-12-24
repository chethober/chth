import type { Hono } from 'hono';
import type { OrderType } from '@chth/types';
import { formatMoney } from '@chth/ui/money';
import { formatDigits, formatDisplayDate, formatTime24h } from '@chth/ui/jalali';
import type { TenantEnv } from '../env.ts';
import { buildJournalStatements } from './accounting.ts';
import { requireAuth } from './auth.ts';
import { bumpSyncVersion, ensureTenantSeeds } from './db.ts';
import { buildConflictResponse, readBaseVersion } from './offline.ts';

function escHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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

    let settings = await c.env.DB.prepare('SELECT tax_rate, currency, module_configs_json FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ tax_rate: number; currency: string; module_configs_json: string }>();
    if (!settings) {
      await ensureTenantSeeds(c.env.DB, c.env);
      settings = await c.env.DB.prepare('SELECT tax_rate, currency, module_configs_json FROM business_settings WHERE id = ?')
        .bind('business_config')
        .first<{ tax_rate: number; currency: string; module_configs_json: string }>();
    }
    const taxRate = Number(settings?.tax_rate ?? 0);
    const currency = settings?.currency || 'IRT';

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

    // Automatic balanced double-entry journal entry for ALL orders (paid -> 1000/1010, unpaid public -> 1100 AR)
    let journalStmts: D1PreparedStatement[] = [];
    if (totalAmount > 0) {
      const totalCents = Math.round(totalAmount * 100);
      const taxCents = Math.round(taxAmount * 100);
      const revCents = totalCents - taxCents;
      const debitAcc = authed ? (paymentMethod === 'cash' ? '1000' : '1010') : '1100';
      const lines = [
        { accountCode: debitAcc, debitCents: totalCents, memo: `Order ${orderNumber}` },
        ...(revCents > 0 ? [{ accountCode: '4000', creditCents: revCents, memo: 'Sales revenue' }] : []),
        ...(taxCents > 0 ? [{ accountCode: '2200', creditCents: taxCents, memo: 'Sales tax' }] : []),
      ];
      journalStmts = buildJournalStatements(c.env.DB, {
        referenceType: 'order',
        referenceId: orderId,
        description: `Order ${orderNumber} (${authed ? paymentMethod : 'unpaid'})`,
        entryDate: now.slice(0, 10),
        createdBy: c.get('actorId'),
        lines,
      });
    }

    // Core Catalog Hook: Inventory BOM recipe deduction (always active)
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

    // Cafe Product Hook: KDS kitchen ticket emission
    if (kdsItems.length > 0) {
      stmts.push(
        c.env.DB.prepare(
          "INSERT INTO kitchen_tickets (id, order_id, station, status, items_json, created_at, updated_at) VALUES (?, ?, 'bar', 'queued', ?, ?, ?)",
        ).bind(`kds_${crypto.randomUUID()}`, orderId, JSON.stringify(kdsItems), now, now),
      );
    }

    // Core CRM Hook: Loyalty points & cashback accrual (always active)
    if (authed && body.customer_id) {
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

    if (journalStmts.length > 0) {
      try {
        await c.env.DB.batch(journalStmts);
      } catch (err) {
        console.error('Order saved but ledger posting failed:', err);
        return c.json(
          {
            success: false,
            order_saved: true,
            error: 'ledger_posting_failed',
            message: `Order was saved, but ledger posting failed: ${err instanceof Error ? err.message : String(err)}`,
            data: { id: orderId, order_number: orderNumber, total_amount: totalAmount, status },
          },
          500,
        );
      }
    }

    return c.json({ success: true, data: { id: orderId, order_number: orderNumber, total_amount: totalAmount, status } }, 201);
  });

  app.get('/api/orders/:id/receipt', requireAuth(['admin', 'desk']), async (c) => {
    const id = c.req.param('id');
    const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first<Record<string, any>>();
    if (!order) return c.text('Order not found', 404);
    const items = (
      await c.env.DB.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
        .bind(id)
        .all<Record<string, any>>()
    ).results ?? [];
    const settings = await c.env.DB.prepare('SELECT business_name, contact_phone, address, city, currency FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<Record<string, any>>();

    const lang: 'fa' | 'en' = c.req.query('lang') === 'en' ? 'en' : 'fa';
    const dir = lang === 'fa' ? 'rtl' : 'ltr';
    const currency = String(order.currency || settings?.currency || 'IRT');
    const businessName = String(settings?.business_name || (lang === 'fa' ? 'کافه نمونه' : 'Sample Cafe'));
    const money = (v: number) => escHtml(formatMoney(Number(v || 0), { currency, locale: lang }));
    const qtyText = (v: number) => escHtml(formatDigits(String(v), lang));
    const dateStr = escHtml(formatDisplayDate(String(order.created_at), lang));
    const timeStr = escHtml(formatTime24h(String(order.created_at), lang));

    const payLabel = lang === 'fa'
      ? (order.payment_method === 'cash' ? 'نقدی' : 'کارت‌خوان')
      : (order.payment_method === 'cash' ? 'Cash' : 'Card');

    const rowsHtml = items.map((item) => {
      let variants: string[] = [];
      try {
        const parsed = JSON.parse(String(item.variants_json || '[]'));
        if (Array.isArray(parsed)) variants = parsed.map(String);
      } catch { /* ignore */ }
      const variantLine = variants.length ? `<div class="muted">${escHtml(variants.join('، '))}</div>` : '';
      return `
        <div class="row">
          <div class="item">
            <span>${qtyText(Number(item.quantity || 1))}× ${escHtml(item.item_name)}</span>
            ${variantLine}
          </div>
          <div class="num">${money(Number(item.item_total || 0))}</div>
        </div>
      `;
    }).join('');

    const html = `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escHtml(order.order_number)} · ${escHtml(businessName)}</title>
  <style>
    @page { size: 80mm auto; margin: 0; }
    * { box-sizing: border-box; }
    body {
      font-family: Vazirmatn, system-ui, -apple-system, sans-serif;
      margin: 0 auto;
      padding: 12px;
      width: 80mm;
      max-width: 100%;
      color: #111;
      background: #fff;
      font-size: 12px;
      line-height: 1.5;
    }
    .center { text-align: center; }
    h1 { font-size: 16px; margin: 0 0 2px; }
    .muted { color: #555; font-size: 11px; }
    .hr { border-top: 1px dashed #999; margin: 8px 0; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; margin: 4px 0; }
    .num { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .total { font-weight: 700; font-size: 14px; }
    .actions { margin-top: 14px; text-align: center; }
    button { padding: 6px 14px; font-family: inherit; font-size: 12px; cursor: pointer; border: 1px solid #111; background: #111; color: #fff; border-radius: 6px; }
    @media print { .actions { display: none; } body { padding: 4mm; } }
  </style>
</head>
<body>
  <div class="center">
    <h1>${escHtml(businessName)}</h1>
    ${settings?.address ? `<div class="muted">${escHtml(settings.address)}</div>` : ''}
    ${settings?.contact_phone ? `<div class="muted" dir="ltr">${escHtml(settings.contact_phone)}</div>` : ''}
  </div>
  <div class="hr"></div>
  <div class="row"><span>${lang === 'fa' ? 'شماره سفارش' : 'Order'}</span><strong class="num" dir="ltr">${escHtml(order.order_number)}</strong></div>
  <div class="row"><span>${lang === 'fa' ? 'تاریخ' : 'Date'}</span><span class="num">${dateStr} · ${timeStr}</span></div>
  <div class="row"><span>${lang === 'fa' ? 'مشتری' : 'Customer'}</span><span>${escHtml(order.customer_name || '')}</span></div>
  <div class="row"><span>${lang === 'fa' ? 'پرداخت' : 'Payment'}</span><span>${escHtml(payLabel)}</span></div>
  <div class="hr"></div>
  ${rowsHtml}
  <div class="hr"></div>
  <div class="row"><span>${lang === 'fa' ? 'جمع جزء' : 'Subtotal'}</span><span class="num">${money(Number(order.subtotal || 0))}</span></div>
  ${Number(order.discount_amount || 0) > 0 ? `<div class="row"><span>${lang === 'fa' ? 'تخفیف' : 'Discount'}</span><span class="num">-${money(Number(order.discount_amount))}</span></div>` : ''}
  ${Number(order.tax_amount || 0) > 0 ? `<div class="row"><span>${lang === 'fa' ? 'مالیات' : 'Tax'}</span><span class="num">${money(Number(order.tax_amount))}</span></div>` : ''}
  ${Number(order.shipping_fee || 0) > 0 ? `<div class="row"><span>${lang === 'fa' ? 'ارسال' : 'Shipping'}</span><span class="num">${money(Number(order.shipping_fee))}</span></div>` : ''}
  <div class="hr"></div>
  <div class="row total"><span>${lang === 'fa' ? 'جمع کل' : 'Total'}</span><span class="num">${money(Number(order.total_amount || 0))}</span></div>
  ${order.guest_note ? `<div class="hr"></div><div class="muted">${escHtml(order.guest_note)}</div>` : ''}
  <div class="center muted" style="margin-top:10px">${lang === 'fa' ? 'از خرید شما سپاسگزاریم' : 'Thank you for your order'}</div>
  <div class="actions"><button type="button" onclick="window.print()">${lang === 'fa' ? 'چاپ رسید' : 'Print receipt'}</button></div>
</body>
</html>`;

    return c.html(html);
  });

  app.put('/api/orders/:id/status', requireAuth(['admin', 'desk']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as { status?: string; base_version?: number };
    if (!['open', 'in_progress', 'fulfilled', 'cancelled'].includes(String(body.status))) {
      return c.json({ success: false, message: 'Invalid order status.' }, 400);
    }
    const existing = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>();
    if (!existing) {
      return c.json({ success: false, message: 'Order not found.' }, 404);
    }
    const currentVersion = Number(existing.version ?? 1);
    const baseVersion = readBaseVersion(c, body);
    if (baseVersion !== null && baseVersion !== currentVersion) {
      return buildConflictResponse(c, {
        resource: 'order_status',
        fieldPolicy: 'never_auto_overwrite',
        message: 'Order status changed on another device. Please review both versions.',
        serverVersion: currentVersion,
        serverState: existing,
        updatedAt: typeof existing.updated_at === 'string' ? existing.updated_at : null,
      });
    }
    const nextVersion = currentVersion + 1;
    await c.env.DB.prepare('UPDATE orders SET status = ?, version = ?, updated_at = ? WHERE id = ?')
      .bind(body.status, nextVersion, new Date().toISOString(), id)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true, version: nextVersion });
  });
}
