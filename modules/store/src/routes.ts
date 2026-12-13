import { hasModulePermission, type ModuleRouter } from '@chth/module-sdk';
import { calculateStoreCheckout, type PromotionSpec, type ShippingZoneSpec } from './checkout.ts';
import { exportStoreCsv, parseStoreCsv } from './csv.ts';
import { createStorePaymentIntent, verifyZarinpalGatewayPayment, type StorePaymentMethod } from './payments.ts';
import { normalizePersianSearch } from './persian.ts';
import { handleTelegramCatalogUpdate, type BotUpdatePayload } from './telegram-catalog.ts';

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

export interface StoreRouteContext {
  env: {
    DB: DbHandle;
    KV?: unknown;
    R2?: {
      put(key: string, body: unknown, opts?: Record<string, unknown>): Promise<unknown>;
      get?(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
    };
    STRIPE_SECRET_KEY?: string;
    STRIPE_WEBHOOK_SECRET?: string;
    ZARINPAL_MERCHANT_ID?: string;
    R2_PUBLIC_URL?: string;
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
}

type Handler = (c: StoreRouteContext, next?: () => Promise<void>) => Response | Promise<Response | void>;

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

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  try {
    if (typeof raw !== 'string' || !raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function sendStoreTelegramNotice(
  db: DbHandle,
  htmlText: string,
  fetchImpl: typeof fetch,
): Promise<void> {
  const settings = await db
    .prepare('SELECT telegram_bot_token, telegram_chat_id FROM business_settings WHERE id = ?')
    .bind('business_config')
    .first<{ telegram_bot_token: string; telegram_chat_id: string }>()
    .catch(() => null);
  const token = settings?.telegram_bot_token || '';
  const chatId = settings?.telegram_chat_id || '';
  if (!token || !chatId) return;
  await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: htmlText, parse_mode: 'HTML', disable_web_page_preview: true }),
  }).catch(() => {});
}

export function registerStoreRoutes(router: ModuleRouter, options: { fetchImpl?: typeof fetch } = {}): void {
  const fetchImpl = options.fetchImpl ?? fetch;
  const r = router as {
    get(path: string, ...handlers: Handler[]): void;
    post(path: string, ...handlers: Handler[]): void;
    put(path: string, ...handlers: Handler[]): void;
    patch(path: string, ...handlers: Handler[]): void;
    delete(path: string, ...handlers: Handler[]): void;
  };

  // --- Legacy & Shipping Zones Routes (preserved for storefront compatibility) ---
  r.get('/shipping-zones', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM shipping_zones WHERE active = 1 ORDER BY name').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/shipping-zones', requirePermission(['admin'], 'store.shipping.write'), async (c) => {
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

  r.delete('/shipping-zones/:id', requirePermission(['admin'], 'store.shipping.write'), async (c) => {
    await c.env.DB.prepare('UPDATE shipping_zones SET active = 0 WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
  });

  r.post('/checkout', async (c) => {
    const body = (await c.req.json()) as {
      order_id?: string;
      provider?: StorePaymentMethod;
      return_url?: string;
      recipient?: Record<string, string>;
      zone_id?: string | null;
    };
    if (!body.order_id) return c.json({ success: false, message: 'order_id required.' }, 400);
    const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(body.order_id)
      .first<{ id: string; order_number: string; total_amount: number; currency: string }>();
    if (!order) return c.json({ success: false, message: 'Order not found.' }, 404);

    const provider: StorePaymentMethod = body.provider || 'stripe';
    const origin = new URL(c.req.url).origin;
    const intent = await createStorePaymentIntent(
      {
        provider,
        referenceId: order.id,
        amountCents: Math.round(Number(order.total_amount) * 100),
        currency: order.currency || 'USD',
        description: `Order ${order.order_number}`,
        returnUrl: body.return_url || `${origin}/store?order=${order.id}`,
      },
      {
        STRIPE_SECRET_KEY: c.env.STRIPE_SECRET_KEY || '',
        ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '',
      },
      fetchImpl,
    );

    const now = new Date().toISOString();
    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare(
        "INSERT INTO payment_transactions (id, order_id, provider, intent_id, amount_cents, currency, status, raw_payload_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)",
      ).bind(
        `ptx_${crypto.randomUUID()}`,
        order.id,
        intent.dbProvider,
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

  r.post('/webhooks/:provider', async (c) => {
    const provider = c.req.param('provider');
    const now = new Date().toISOString();
    if (provider === 'zarinpal') {
      const payload = (await c.req.json().catch(() => ({}))) as {
        authority?: string;
        reference_id?: string;
        amount?: number;
        status?: string;
      };
      if (!payload.authority) return c.json({ success: false, message: 'authority required.' }, 400);
      const tx = await c.env.DB.prepare('SELECT order_id, amount_cents FROM payment_transactions WHERE intent_id = ?')
        .bind(payload.authority)
        .first<{ order_id: string; amount_cents: number }>();
      const verified = await verifyZarinpalGatewayPayment(
        {
          authority: payload.authority,
          amount: Number(payload.amount || tx?.amount_cents || 1000),
          status: String(payload.status || ''),
        },
        { ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '' },
        fetchImpl,
      );
      const newStatus = verified.status === 'succeeded' ? 'succeeded' : 'failed';
      await c.env.DB.prepare('UPDATE payment_transactions SET status = ?, updated_at = ? WHERE intent_id = ?')
        .bind(newStatus, now, payload.authority)
        .run();
      const targetOrderId = verified.valid ? (payload.reference_id || tx?.order_id) : null;
      if (targetOrderId && newStatus === 'succeeded') {
        await c.env.DB.prepare("UPDATE orders SET payment_status = 'paid', external_payment_ref = ?, updated_at = ? WHERE id = ?")
          .bind(verified.refId || payload.authority, now, targetOrderId)
          .run();
        await c.env.DB.prepare("UPDATE store_order_meta SET fulfillment_status = CASE WHEN fulfillment_status = 'pending_payment' THEN 'paid' ELSE fulfillment_status END, updated_at = ? WHERE order_id = ?")
          .bind(now, targetOrderId)
          .run();
      }
      return c.json({ success: verified.valid, status: newStatus, ref_id: verified.refId });
    }

    const payload = (await c.req.json().catch(() => ({}))) as Record<string, any>;
    const obj = payload?.data?.object ?? payload;
    const intentId = String(obj?.id || payload.intent_id || '');
    const orderId = String(obj?.client_reference_id || payload.reference_id || '');
    if (!intentId) return c.json({ success: false, message: 'Missing intent id.' }, 400);
    const failed = String(payload?.type || payload?.status || '').includes('failed');
    const newStatus = failed ? 'failed' : 'succeeded';
    await c.env.DB.prepare('UPDATE payment_transactions SET status = ?, updated_at = ? WHERE intent_id = ?')
      .bind(newStatus, now, intentId)
      .run();
    if (orderId && newStatus === 'succeeded') {
      await c.env.DB.prepare("UPDATE orders SET payment_status = 'paid', external_payment_ref = ?, updated_at = ? WHERE id = ?")
        .bind(intentId, now, orderId)
        .run();
      await c.env.DB.prepare("UPDATE store_order_meta SET fulfillment_status = 'paid', updated_at = ? WHERE order_id = ?")
        .bind(now, orderId)
        .run();
    }
    return c.json({ success: true, status: newStatus });
  });

  r.get('/shipments', requirePermission(['admin', 'desk'], 'store.shipments.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM shipments ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  r.put('/shipments/:id', requirePermission(['admin', 'desk'], 'store.shipments.write'), async (c) => {
    const body = (await c.req.json()) as { status?: string; carrier?: string; tracking_number?: string };
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      "UPDATE shipments SET status = COALESCE(?, status), carrier = COALESCE(?, carrier), tracking_number = COALESCE(?, tracking_number), shipped_at = CASE WHEN ? = 'shipped' THEN COALESCE(shipped_at, ?) ELSE shipped_at END, delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, ?) ELSE delivered_at END, updated_at = ? WHERE id = ?",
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

  // --- Store Settings ---
  r.get('/settings', async (c) => {
    const row = await c.env.DB.prepare('SELECT * FROM store_settings WHERE id = ?').bind('default').first();
    return c.json({
      data: row ?? {
        id: 'default',
        card_to_card_number: '',
        card_to_card_holder: '',
        cod_enabled: 1,
        card_to_card_enabled: 1,
        gateway_enabled: 1,
        whatsapp_number: '',
        telegram_username: '',
        telegram_bot_enabled: 0,
      },
    });
  });

  r.put('/settings', requirePermission(['admin'], 'store.shipping.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, any>;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO store_settings (
        id, card_to_card_number, card_to_card_holder, cod_enabled, card_to_card_enabled,
        gateway_enabled, whatsapp_number, telegram_username, telegram_bot_enabled, updated_at
      ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        card_to_card_number = excluded.card_to_card_number,
        card_to_card_holder = excluded.card_to_card_holder,
        cod_enabled = excluded.cod_enabled,
        card_to_card_enabled = excluded.card_to_card_enabled,
        gateway_enabled = excluded.gateway_enabled,
        whatsapp_number = excluded.whatsapp_number,
        telegram_username = excluded.telegram_username,
        telegram_bot_enabled = excluded.telegram_bot_enabled,
        updated_at = excluded.updated_at`,
    )
      .bind(
        String(body.card_to_card_number || ''),
        String(body.card_to_card_holder || ''),
        body.cod_enabled === false ? 0 : 1,
        body.card_to_card_enabled === false ? 0 : 1,
        body.gateway_enabled === false ? 0 : 1,
        String(body.whatsapp_number || ''),
        String(body.telegram_username || ''),
        body.telegram_bot_enabled ? 1 : 0,
        now,
      )
      .run();
    return c.json({ success: true });
  });

  // --- Store Product Catalog, Variants & Persian-Normalized Search ---
  r.get('/products', async (c) => {
    const qRaw = String(c.req.query('q') || '').trim();
    const qNorm = normalizePersianSearch(qRaw);
    const categoryId = String(c.req.query('category_id') || '').trim();
    const inStockOnly = c.req.query('in_stock') === '1' || c.req.query('in_stock') === 'true';

    const items = (
      await c.env.DB.prepare(
        `SELECT ci.*, spm.slug, spm.attributes_json AS store_attributes_json, spm.gallery_json,
                spm.price_on_request, spm.allow_backorder, spm.low_stock_threshold, spm.search_text_norm
         FROM catalog_items ci
         LEFT JOIN store_product_meta spm ON spm.catalog_item_id = ci.id
         WHERE ci.item_type = 'physical' AND ci.is_active = 1
         ORDER BY ci.display_order ASC, ci.name ASC`,
      ).all<Record<string, any>>()
    ).results ?? [];

    const variants = (
      await c.env.DB.prepare('SELECT * FROM store_variants WHERE active = 1 ORDER BY title_fa ASC').all<Record<string, any>>()
    ).results ?? [];

    const variantsByItem = new Map<string, Record<string, any>[]>();
    for (const v of variants) {
      const list = variantsByItem.get(v.catalog_item_id) ?? [];
      list.push({
        ...v,
        options: parseJsonSafe<Record<string, string>>(v.options_json, {}),
      });
      variantsByItem.set(v.catalog_item_id, list);
    }

    const enriched = items
      .map((item): Record<string, any> => {
        const itemVariants = variantsByItem.get(item.id) ?? [];
        const variantStock = itemVariants.reduce((sum, v) => sum + Number(v.stock_qty || 0), 0);
        const totalStock =
          itemVariants.length > 0
            ? variantStock
            : item.stock_qty !== null && item.stock_qty !== undefined
              ? Number(item.stock_qty)
              : item.is_in_stock
                ? 999
                : 0;
        const allowBackorder = Boolean(item.allow_backorder);
        const soldOut = totalStock <= 0 && !allowBackorder;
        const searchBlob = normalizePersianSearch(
          `${item.name} ${item.description} ${item.sku || ''} ${item.search_text_norm || ''} ${itemVariants.map((v) => `${v.title_fa} ${v.title_en} ${v.sku}`).join(' ')}`,
        );
        return {
          ...item,
          attributes: parseJsonSafe<Record<string, string>>(item.store_attributes_json || item.attributes_json, {}),
          gallery: parseJsonSafe<string[]>(item.gallery_json, []),
          price_on_request: Boolean(item.price_on_request),
          allow_backorder: allowBackorder,
          sold_out: soldOut,
          effective_stock: totalStock,
          variants: itemVariants,
          search_blob: searchBlob,
        };
      })
      .filter((p) => {
        if (categoryId && p.category_id !== categoryId) return false;
        if (inStockOnly && p.sold_out) return false;
        if (qNorm && !p.search_blob.includes(qNorm)) return false;
        return true;
      });

    return c.json({ data: enriched });
  });

  r.put('/products/:id/meta', requirePermission(['admin'], 'store.shipping.write'), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, any>;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO store_product_meta (
        catalog_item_id, slug, attributes_json, gallery_json, price_on_request,
        allow_backorder, low_stock_threshold, search_text_norm, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(catalog_item_id) DO UPDATE SET
        slug = excluded.slug,
        attributes_json = excluded.attributes_json,
        gallery_json = excluded.gallery_json,
        price_on_request = excluded.price_on_request,
        allow_backorder = excluded.allow_backorder,
        low_stock_threshold = excluded.low_stock_threshold,
        search_text_norm = excluded.search_text_norm,
        updated_at = excluded.updated_at`,
    )
      .bind(
        id,
        String(body.slug || id),
        JSON.stringify(body.attributes ?? {}),
        JSON.stringify(Array.isArray(body.gallery) ? body.gallery : []),
        body.price_on_request ? 1 : 0,
        body.allow_backorder ? 1 : 0,
        Math.max(0, Number(body.low_stock_threshold ?? 3)),
        normalizePersianSearch(body.search_keywords || ''),
        now,
      )
      .run();
    return c.json({ success: true });
  });

  r.post('/variants', requirePermission(['admin'], 'store.shipping.write'), async (c) => {
    const body = (await c.req.json()) as Record<string, any>;
    if (!body.catalog_item_id || (!body.title_fa && !body.title_en)) {
      return c.json({ success: false, message: 'catalog_item_id and title_fa required.' }, 400);
    }
    const id = String(body.id || `svar_${crypto.randomUUID().slice(0, 12)}`);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO store_variants (id, catalog_item_id, sku, title_fa, title_en, options_json, price, stock_qty, reserved_qty, active, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)`,
    )
      .bind(
        id,
        String(body.catalog_item_id),
        String(body.sku || ''),
        String(body.title_fa || body.title_en),
        String(body.title_en || body.title_fa),
        JSON.stringify(body.options ?? {}),
        Math.max(0, Number(body.price || 0)),
        Math.max(0, Math.round(Number(body.stock_qty || 0))),
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  r.patch('/variants/:id', requirePermission(['admin', 'desk'], 'store.shipments.write'), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as { price?: number; stock_qty?: number; active?: boolean };
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'UPDATE store_variants SET price = COALESCE(?, price), stock_qty = COALESCE(?, stock_qty), active = COALESCE(?, active), updated_at = ? WHERE id = ?',
    )
      .bind(
        body.price !== undefined ? Math.max(0, Number(body.price)) : null,
        body.stock_qty !== undefined ? Math.max(0, Math.round(Number(body.stock_qty))) : null,
        body.active !== undefined ? (body.active ? 1 : 0) : null,
        now,
        id,
      )
      .run();
    return c.json({ success: true });
  });

  // --- Store Cart Preview & Coupon Validation ---
  r.post('/cart/quote', async (c) => {
    const body = (await c.req.json()) as {
      items?: { catalog_item_id: string; variant_id?: string | null; quantity: number }[];
      coupon_code?: string;
      zone_id?: string | null;
    };
    const rawItems = Array.isArray(body.items) ? body.items : [];
    const lines = [];
    for (const entry of rawItems) {
      const item = await c.env.DB.prepare('SELECT id, category_id, name, base_price, requires_shipping FROM catalog_items WHERE id = ?')
        .bind(entry.catalog_item_id)
        .first<Record<string, any>>();
      if (!item) continue;
      let price = Number(item.base_price || 0);
      if (entry.variant_id) {
        const v = await c.env.DB.prepare('SELECT price FROM store_variants WHERE id = ?').bind(entry.variant_id).first<{ price: number }>();
        if (v) price = Number(v.price);
      }
      lines.push({
        catalog_item_id: item.id,
        category_id: item.category_id,
        name: item.name,
        unit_price: price,
        quantity: Math.max(1, Number(entry.quantity || 1)),
        requires_shipping: Boolean(item.requires_shipping ?? 1),
      });
    }

    let coupon: PromotionSpec | null = null;
    if (body.coupon_code) {
      coupon = await c.env.DB.prepare('SELECT * FROM promotions WHERE UPPER(TRIM(name)) = UPPER(TRIM(?)) AND active = 1 LIMIT 1')
        .bind(body.coupon_code)
        .first<PromotionSpec>();
    }
    let zone: ShippingZoneSpec | null = null;
    if (body.zone_id) {
      zone = await c.env.DB.prepare('SELECT * FROM shipping_zones WHERE id = ? AND active = 1')
        .bind(body.zone_id)
        .first<ShippingZoneSpec>();
    }
    const biz = await c.env.DB.prepare('SELECT tax_rate FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ tax_rate: number }>()
      .catch(() => null);

    const totals = calculateStoreCheckout({ lines, coupon, shippingZone: zone, taxRate: biz?.tax_rate || 0 });
    return c.json({ data: totals });
  });

  // --- Atomic Store Checkout (idempotency + stock race protection + COD / card-to-card / Zarinpal) ---
  r.post('/store-checkout', async (c) => {
    const body = (await c.req.json()) as {
      idempotency_key?: string;
      customer_id?: string | null;
      customer_name?: string;
      customer_phone?: string;
      address?: Record<string, string>;
      zone_id?: string | null;
      coupon_code?: string;
      payment_method?: StorePaymentMethod;
      receipt_url?: string;
      return_url?: string;
      note?: string;
      items?: { catalog_item_id: string; variant_id?: string | null; quantity: number }[];
    };

    const itemsIn = Array.isArray(body.items) ? body.items : [];
    if (!itemsIn.length) return c.json({ success: false, message: 'Cart is empty.' }, 400);

    if (body.idempotency_key) {
      const existing = await c.env.DB.prepare(
        `SELECT o.id, o.order_number, o.total_amount, som.tracking_code, som.payment_method, som.fulfillment_status
         FROM store_order_meta som JOIN orders o ON o.id = som.order_id
         WHERE som.idempotency_key = ? LIMIT 1`,
      )
        .bind(body.idempotency_key)
        .first<Record<string, any>>();
      if (existing) {
        return c.json({ success: true, idempotent: true, data: existing }, 200);
      }
    }

    const now = new Date().toISOString();
    const resolvedLines: {
      catalog_item_id: string;
      variant_id: string | null;
      category_id: string;
      name: string;
      unit_price: number;
      quantity: number;
      allow_backorder: boolean;
      track_inventory: boolean;
      low_threshold: number;
      remaining_after: number | null;
    }[] = [];

    for (const reqLine of itemsIn) {
      const qty = Math.max(1, Math.round(Number(reqLine.quantity || 1)));
      const item = await c.env.DB.prepare(
        `SELECT ci.*, spm.price_on_request, spm.allow_backorder, spm.low_stock_threshold
         FROM catalog_items ci
         LEFT JOIN store_product_meta spm ON spm.catalog_item_id = ci.id
         WHERE ci.id = ? AND ci.is_active = 1`,
      )
        .bind(reqLine.catalog_item_id)
        .first<Record<string, any>>();
      if (!item) return c.json({ success: false, message: `Item not found: ${reqLine.catalog_item_id}` }, 404);
      if (item.price_on_request) {
        return c.json({ success: false, error: 'price_on_request', message: `Use RFQ quote for "${item.name}".` }, 400);
      }

      const allowBackorder = Boolean(item.allow_backorder);
      if (reqLine.variant_id) {
        const variant = await c.env.DB.prepare('SELECT * FROM store_variants WHERE id = ? AND catalog_item_id = ?')
          .bind(reqLine.variant_id, item.id)
          .first<Record<string, any>>();
        if (!variant) return c.json({ success: false, message: 'Variant not found.' }, 404);
        if (!allowBackorder && Number(variant.stock_qty) < qty) {
          return c.json({ success: false, error: 'out_of_stock', message: `${item.name} (${variant.title_fa}) is out of stock.` }, 409);
        }
        resolvedLines.push({
          catalog_item_id: item.id,
          variant_id: variant.id,
          category_id: item.category_id,
          name: `${item.name} — ${variant.title_fa}`,
          unit_price: Number(variant.price || item.base_price || 0),
          quantity: qty,
          allow_backorder: allowBackorder,
          track_inventory: true,
          low_threshold: Number(item.low_stock_threshold ?? 3),
          remaining_after: Math.max(0, Number(variant.stock_qty) - qty),
        });
      } else {
        const currentQty = item.stock_qty !== null && item.stock_qty !== undefined ? Number(item.stock_qty) : null;
        if (!item.is_in_stock && !allowBackorder) {
          return c.json({ success: false, error: 'out_of_stock', message: `${item.name} is sold out.` }, 409);
        }
        if (item.track_inventory && currentQty !== null && !allowBackorder && currentQty < qty) {
          return c.json({ success: false, error: 'out_of_stock', message: `${item.name} has insufficient stock.` }, 409);
        }
        resolvedLines.push({
          catalog_item_id: item.id,
          variant_id: null,
          category_id: item.category_id,
          name: item.name,
          unit_price: Number(item.base_price || 0),
          quantity: qty,
          allow_backorder: allowBackorder,
          track_inventory: Boolean(item.track_inventory && currentQty !== null),
          low_threshold: Number(item.low_stock_threshold ?? 3),
          remaining_after: currentQty !== null ? Math.max(0, currentQty - qty) : null,
        });
      }
    }

    const coupon = body.coupon_code
      ? await c.env.DB.prepare('SELECT * FROM promotions WHERE UPPER(TRIM(name)) = UPPER(TRIM(?)) AND active = 1 LIMIT 1')
          .bind(body.coupon_code)
          .first<PromotionSpec>()
      : null;
    const zone = body.zone_id
      ? await c.env.DB.prepare('SELECT * FROM shipping_zones WHERE id = ? AND active = 1').bind(body.zone_id).first<ShippingZoneSpec>()
      : null;
    const biz = await c.env.DB.prepare('SELECT currency, tax_rate, business_name FROM business_settings WHERE id = ?')
      .bind('business_config')
      .first<{ currency: string; tax_rate: number; business_name: string }>()
      .catch(() => null);

    const totals = calculateStoreCheckout({
      lines: resolvedLines.map((l) => ({
        catalog_item_id: l.catalog_item_id,
        category_id: l.category_id,
        name: l.name,
        unit_price: l.unit_price,
        quantity: l.quantity,
        requires_shipping: true,
      })),
      coupon,
      shippingZone: zone,
      taxRate: biz?.tax_rate || 0,
    });

    const orderId = `ord_${crypto.randomUUID()}`;
    const orderNumber = `ST-${Math.floor(100000 + Math.random() * 900000)}`;
    const trackingCode = `TRK-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    const paymentMethod: StorePaymentMethod = body.payment_method || 'cod';
    const currency = biz?.currency || 'تومان';
    const origin = new URL(c.req.url).origin;

    const intent = await createStorePaymentIntent(
      {
        provider: paymentMethod,
        referenceId: orderId,
        amountCents: Math.round(totals.totalAmount * 100),
        currency,
        description: `Order ${orderNumber}`,
        returnUrl: body.return_url || `${origin}/store/track/${trackingCode}`,
        customerPhone: body.customer_phone,
      },
      {
        STRIPE_SECRET_KEY: c.env.STRIPE_SECRET_KEY || '',
        ZARINPAL_MERCHANT_ID: c.env.ZARINPAL_MERCHANT_ID || '',
      },
      fetchImpl,
    );

    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare(
        `INSERT INTO orders (
          id, order_number, customer_id, customer_name, order_type, subtotal, tax_amount,
          discount_amount, shipping_fee, total_amount, currency, payment_method, payment_status,
          external_payment_ref, status, guest_note, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'shipping', ?, ?, ?, ?, ?, ?, ?, 'unpaid', ?, 'open', ?, ?, ?)`,
      ).bind(
        orderId,
        orderNumber,
        body.customer_id ?? null,
        String(body.customer_name || 'Guest').trim(),
        totals.subtotal,
        totals.taxAmount,
        totals.discountAmount,
        totals.shippingFee,
        totals.totalAmount,
        currency,
        paymentMethod,
        intent.intentId,
        String(body.note || ''),
        now,
        now,
      ),
      ...resolvedLines.map((l) =>
        c.env.DB.prepare(
          `INSERT INTO order_items (id, order_id, catalog_item_id, item_type, item_name, quantity, unit_price, variants_json, item_total)
           VALUES (?, ?, ?, 'physical', ?, ?, ?, ?, ?)`,
        ).bind(
          `ori_${crypto.randomUUID()}`,
          orderId,
          l.catalog_item_id,
          l.name,
          l.quantity,
          l.unit_price,
          JSON.stringify(l.variant_id ? [{ variant_id: l.variant_id }] : []),
          Number((l.unit_price * l.quantity).toFixed(2)),
        ),
      ),
      c.env.DB.prepare(
        `INSERT INTO store_order_meta (
          order_id, tracking_code, fulfillment_status, payment_method, receipt_url, receipt_status,
          address_json, shipping_zone_id, shipping_fee, discount_amount, coupon_code, idempotency_key, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        orderId,
        trackingCode,
        paymentMethod === 'cod' ? 'paid' : 'pending_payment',
        paymentMethod,
        String(body.receipt_url || ''),
        body.receipt_url ? 'submitted' : '',
        JSON.stringify(body.address ?? {}),
        body.zone_id ?? null,
        totals.shippingFee,
        totals.discountAmount,
        totals.couponApplied ?? '',
        body.idempotency_key || null,
        now,
      ),
      c.env.DB.prepare(
        `INSERT INTO payment_transactions (id, order_id, provider, intent_id, amount_cents, currency, status, raw_payload_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      ).bind(
        `ptx_${crypto.randomUUID()}`,
        orderId,
        intent.dbProvider,
        intent.intentId,
        Math.round(totals.totalAmount * 100),
        currency,
        JSON.stringify(intent.raw),
        now,
        now,
      ),
      c.env.DB.prepare(
        "INSERT INTO shipments (id, order_id, zone_id, status, recipient_json, created_at, updated_at) VALUES (?, ?, ?, 'pending', ?, ?, ?)",
      ).bind(
        `shp_${crypto.randomUUID()}`,
        orderId,
        body.zone_id ?? null,
        JSON.stringify({ name: body.customer_name || 'Guest', phone: body.customer_phone || '', ...(body.address ?? {}) }),
        now,
        now,
      ),
    ];

    const reservedCatalogItems: { id: string; quantity: number }[] = [];
    for (const l of resolvedLines) {
      if (!l.variant_id && l.track_inventory && !l.allow_backorder) {
        const resv = await c.env.DB.prepare(
          'UPDATE catalog_items SET stock_qty = stock_qty - ?, is_in_stock = CASE WHEN stock_qty - ? > 0 THEN 1 ELSE 0 END, updated_at = ? WHERE id = ? AND COALESCE(stock_qty, 0) >= ?',
        )
          .bind(l.quantity, l.quantity, now, l.catalog_item_id, l.quantity)
          .run();
        if (!resv.meta?.changes) {
          for (const prev of reservedCatalogItems) {
            await c.env.DB.prepare('UPDATE catalog_items SET stock_qty = stock_qty + ?, is_in_stock = 1, updated_at = ? WHERE id = ?')
              .bind(prev.quantity, now, prev.id)
              .run()
              .catch(() => {});
          }
          return c.json({ success: false, error: 'out_of_stock', message: `${l.name} was just purchased by another customer.` }, 409);
        }
        reservedCatalogItems.push({ id: l.catalog_item_id, quantity: l.quantity });
      }
    }

    for (const l of resolvedLines) {
      if (l.variant_id && !l.allow_backorder) {
        stmts.push(
          c.env.DB.prepare('UPDATE store_variants SET stock_qty = stock_qty - ?, updated_at = ? WHERE id = ?').bind(l.quantity, now, l.variant_id),
        );
      }
    }

    try {
      await c.env.DB.batch(stmts);
    } catch (err) {
      for (const prev of reservedCatalogItems) {
        await c.env.DB.prepare('UPDATE catalog_items SET stock_qty = stock_qty + ?, is_in_stock = 1, updated_at = ? WHERE id = ?')
          .bind(prev.quantity, now, prev.id)
          .run()
          .catch(() => {});
      }
      if (/CHECK|CONSTRAINT|UNIQUE/i.test(String(err))) {
        return c.json({ success: false, error: 'out_of_stock', message: 'One or more items were just purchased by another customer.' }, 409);
      }
      throw err;
    }

    // Check low stock threshold alerts to Telegram
    for (const l of resolvedLines) {
      if (l.remaining_after !== null && l.remaining_after <= l.low_threshold) {
        await sendStoreTelegramNotice(
          c.env.DB,
          `⚠️ <b>LOW STOCK</b>\n${l.name}\nRemaining: ${l.remaining_after}`,
          fetchImpl,
        );
      }
    }

    await sendStoreTelegramNotice(
      c.env.DB,
      `🛍 <b>NEW ORDER ${orderNumber}</b>\nTracking: ${trackingCode}\nMethod: ${paymentMethod}\nTotal: ${totals.totalAmount} ${currency}`,
      fetchImpl,
    );

    return c.json(
      {
        success: true,
        id: orderId,
        order_number: orderNumber,
        tracking_code: trackingCode,
        totals,
        intent,
      },
      201,
    );
  });

  // --- Order Workflow, Receipt Approval, Restock & Partial Refund Ledger ---
  r.get('/orders', requirePermission(['admin', 'desk'], 'store.shipments.read'), async (c) => {
    const { results } = await c.env.DB.prepare(
      `SELECT o.*, som.tracking_code, som.fulfillment_status, som.payment_method AS store_payment_method,
              som.receipt_url, som.receipt_status, som.address_json, som.coupon_code,
              s.id AS shipment_id, s.carrier, s.tracking_number, s.status AS shipment_status
       FROM orders o
       LEFT JOIN store_order_meta som ON som.order_id = o.id
       LEFT JOIN shipments s ON s.order_id = o.id
       WHERE o.order_type = 'shipping' OR som.order_id IS NOT NULL
       ORDER BY o.created_at DESC LIMIT 200`,
    ).all();
    return c.json({ data: results ?? [] });
  });

  r.get('/track/:code', async (c) => {
    const code = c.req.param('code');
    const row = await c.env.DB.prepare(
      `SELECT o.id, o.order_number, o.customer_name, o.subtotal, o.discount_amount, o.shipping_fee,
              o.tax_amount, o.total_amount, o.currency, o.payment_status, o.status, o.created_at,
              som.tracking_code, som.fulfillment_status, som.payment_method, som.receipt_url, som.receipt_status,
              s.carrier, s.tracking_number, s.status AS shipment_status, s.shipped_at, s.delivered_at
       FROM store_order_meta som
       JOIN orders o ON o.id = som.order_id
       LEFT JOIN shipments s ON s.order_id = o.id
       WHERE som.tracking_code = ? OR o.order_number = ? LIMIT 1`,
    )
      .bind(code, code)
      .first<Record<string, any>>();
    if (!row) return c.json({ success: false, message: 'Tracking code not found.' }, 404);
    const items = (await c.env.DB.prepare('SELECT * FROM order_items WHERE order_id = ?').bind(row.id).all()).results ?? [];
    return c.json({ order: row, items });
  });

  r.post('/orders/:id/receipt', async (c) => {
    const orderId = c.req.param('id');
    const body = (await c.req.json()) as { receipt_url?: string; note?: string };
    if (!body.receipt_url) return c.json({ success: false, message: 'receipt_url required.' }, 400);
    const now = new Date().toISOString();
    await c.env.DB.prepare("UPDATE store_order_meta SET receipt_url = ?, receipt_note = ?, receipt_status = 'submitted', updated_at = ? WHERE order_id = ?")
      .bind(String(body.receipt_url), String(body.note || ''), now, orderId)
      .run();
    return c.json({ success: true });
  });

  r.post('/orders/:id/receipt/review', requirePermission(['admin'], 'store.shipments.write'), async (c) => {
    const orderId = c.req.param('id');
    const body = (await c.req.json()) as { decision?: 'approved' | 'rejected'; note?: string };
    const decision = body.decision === 'approved' ? 'approved' : 'rejected';
    const now = new Date().toISOString();
    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare('UPDATE store_order_meta SET receipt_status = ?, receipt_note = ?, fulfillment_status = CASE WHEN ? = \'approved\' THEN \'paid\' ELSE fulfillment_status END, updated_at = ? WHERE order_id = ?')
        .bind(decision, String(body.note || ''), decision, now, orderId),
    ];
    if (decision === 'approved') {
      stmts.push(c.env.DB.prepare("UPDATE orders SET payment_status = 'paid', updated_at = ? WHERE id = ?").bind(now, orderId));
      stmts.push(c.env.DB.prepare("UPDATE payment_transactions SET status = 'succeeded', updated_at = ? WHERE order_id = ?").bind(now, orderId));
    }
    await c.env.DB.batch(stmts);
    return c.json({ success: true, receipt_status: decision });
  });

  r.patch('/orders/:id/status', requirePermission(['admin', 'desk'], 'store.shipments.write'), async (c) => {
    const orderId = c.req.param('id');
    const body = (await c.req.json()) as {
      fulfillment_status?: 'pending_payment' | 'paid' | 'packing' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
      carrier?: string;
      tracking_number?: string;
    };
    const nextStatus = body.fulfillment_status;
    if (!nextStatus) return c.json({ success: false, message: 'fulfillment_status required.' }, 400);

    const existing = await c.env.DB.prepare('SELECT fulfillment_status FROM store_order_meta WHERE order_id = ?')
      .bind(orderId)
      .first<{ fulfillment_status: string }>();
    if (!existing) return c.json({ success: false, message: 'Store order not found.' }, 404);

    const now = new Date().toISOString();
    const orderStatus =
      nextStatus === 'cancelled' || nextStatus === 'returned'
        ? 'cancelled'
        : nextStatus === 'delivered'
          ? 'fulfilled'
          : nextStatus === 'packing' || nextStatus === 'shipped'
            ? 'in_progress'
            : 'open';

    const stmts: DbPreparedStatement[] = [
      c.env.DB.prepare('UPDATE store_order_meta SET fulfillment_status = ?, updated_at = ? WHERE order_id = ?').bind(nextStatus, now, orderId),
      c.env.DB.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?').bind(orderStatus, now, orderId),
      c.env.DB.prepare(
        "UPDATE shipments SET status = ?, carrier = COALESCE(?, carrier), tracking_number = COALESCE(?, tracking_number), shipped_at = CASE WHEN ? = 'shipped' THEN COALESCE(shipped_at, ?) ELSE shipped_at END, delivered_at = CASE WHEN ? = 'delivered' THEN COALESCE(delivered_at, ?) ELSE delivered_at END, updated_at = ? WHERE order_id = ?",
      ).bind(
        nextStatus === 'packing' ? 'packed' : nextStatus === 'shipped' ? 'shipped' : nextStatus === 'delivered' ? 'delivered' : nextStatus === 'returned' ? 'returned' : 'pending',
        body.carrier ?? null,
        body.tracking_number ?? null,
        nextStatus,
        now,
        nextStatus,
        now,
        now,
        orderId,
      ),
    ];

    // Auto-restock on transition into cancelled or returned (guard against duplicate restock)
    const alreadyRestocked = existing.fulfillment_status === 'cancelled' || existing.fulfillment_status === 'returned';
    if ((nextStatus === 'cancelled' || nextStatus === 'returned') && !alreadyRestocked) {
      const lines = (await c.env.DB.prepare('SELECT catalog_item_id, quantity, variants_json FROM order_items WHERE order_id = ?').bind(orderId).all<Record<string, any>>()).results ?? [];
      for (const l of lines) {
        const vars = parseJsonSafe<{ variant_id?: string }[]>(l.variants_json, []);
        if (vars[0]?.variant_id) {
          stmts.push(
            c.env.DB.prepare('UPDATE store_variants SET stock_qty = stock_qty + ?, updated_at = ? WHERE id = ?').bind(Number(l.quantity), now, vars[0].variant_id),
          );
        } else {
          stmts.push(
            c.env.DB.prepare('UPDATE catalog_items SET stock_qty = CASE WHEN stock_qty IS NOT NULL THEN stock_qty + ? ELSE stock_qty END, is_in_stock = 1, updated_at = ? WHERE id = ?')
              .bind(Number(l.quantity), now, l.catalog_item_id),
          );
        }
      }
    }

    await c.env.DB.batch(stmts);
    await sendStoreTelegramNotice(c.env.DB, `📦 <b>Order Update</b>\nOrder: ${orderId}\nStatus: ${nextStatus}`, fetchImpl);
    return c.json({ success: true, fulfillment_status: nextStatus });
  });

  r.post('/orders/:id/refund', requirePermission(['admin'], 'store.shipments.write'), async (c) => {
    const orderId = c.req.param('id');
    const body = (await c.req.json()) as { amount?: number; reason?: string };
    const amount = Number(body.amount || 0);
    if (!Number.isFinite(amount) || amount <= 0) return c.json({ success: false, message: 'Positive refund amount required.' }, 400);

    const order = await c.env.DB.prepare('SELECT id, order_number, total_amount FROM orders WHERE id = ?')
      .bind(orderId)
      .first<{ id: string; order_number: string; total_amount: number }>();
    if (!order) return c.json({ success: false, message: 'Order not found.' }, 404);

    const amountCents = Math.round(amount * 100);
    const now = new Date().toISOString();
    const entryId = `jrn_${crypto.randomUUID()}`;
    const nextPayStatus = amount >= Number(order.total_amount) ? 'refunded' : 'partially_refunded';

    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO journal_entries (id, reference_type, reference_id, description, entry_date, created_by, created_at) VALUES (?, 'order', ?, ?, ?, 'store_refund', ?)",
      ).bind(entryId, orderId, `Refund ${order.order_number}: ${String(body.reason || 'Store partial refund')}`, now.slice(0, 10), now),
      c.env.DB.prepare(
        "INSERT INTO journal_lines (id, entry_id, account_code, debit_cents, credit_cents, memo) VALUES (?, ?, '4000', ?, 0, 'Revenue refund reversal')",
      ).bind(`jln_${crypto.randomUUID()}`, entryId, amountCents),
      c.env.DB.prepare(
        "INSERT INTO journal_lines (id, entry_id, account_code, debit_cents, credit_cents, memo) VALUES (?, ?, '1010', 0, ?, 'Refund cash/bank outflow')",
      ).bind(`jln_${crypto.randomUUID()}`, entryId, amountCents),
      c.env.DB.prepare('UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?').bind(nextPayStatus, now, orderId),
    ]);

    return c.json({ success: true, journal_entry_id: entryId, payment_status: nextPayStatus, amount_cents: amountCents }, 201);
  });

  // --- Quotes / RFQ Flow ---
  r.get('/rfq', requirePermission(['admin', 'desk'], 'store.shipments.read'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM store_rfqs ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  r.post('/rfq', async (c) => {
    const body = (await c.req.json()) as {
      customer_name?: string;
      customer_phone?: string;
      customer_email?: string;
      notes?: string;
      items?: { catalog_item_id: string; name?: string; quantity?: number }[];
    };
    if (!body.customer_name || !body.customer_phone) {
      return c.json({ success: false, message: 'customer_name and customer_phone required.' }, 400);
    }
    const id = `rfq_${crypto.randomUUID().slice(0, 12)}`;
    const trackingCode = `RFQ-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      "INSERT INTO store_rfqs (id, tracking_code, customer_name, customer_phone, customer_email, notes, items_json, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)",
    )
      .bind(
        id,
        trackingCode,
        body.customer_name.trim(),
        body.customer_phone.trim(),
        String(body.customer_email || ''),
        String(body.notes || ''),
        JSON.stringify(Array.isArray(body.items) ? body.items : []),
        now,
        now,
      )
      .run();

    await sendStoreTelegramNotice(c.env.DB, `💬 <b>NEW RFQ ${trackingCode}</b>\n${body.customer_name} (${body.customer_phone})`, fetchImpl);
    return c.json({ success: true, id, tracking_code: trackingCode }, 201);
  });

  r.post('/rfq/:id/convert', requirePermission(['admin'], 'store.shipments.write'), async (c) => {
    const rfqId = c.req.param('id');
    const body = (await c.req.json()) as { unit_price?: number; notes?: string };
    const rfq = await c.env.DB.prepare('SELECT * FROM store_rfqs WHERE id = ?').bind(rfqId).first<Record<string, any>>();
    if (!rfq) return c.json({ success: false, message: 'RFQ not found.' }, 404);
    const unitPrice = Math.max(0, Number(body.unit_price || 0));
    if (unitPrice <= 0) return c.json({ success: false, message: 'Positive quoted price required.' }, 400);

    const items = parseJsonSafe<{ catalog_item_id: string; name?: string; quantity?: number }[]>(rfq.items_json, []);
    const qty = Math.max(1, Number(items[0]?.quantity || 1));
    const total = unitPrice * qty;
    const orderId = `ord_${crypto.randomUUID()}`;
    const orderNumber = `ST-${Math.floor(100000 + Math.random() * 900000)}`;
    const trackingCode = `TRK-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    const now = new Date().toISOString();

    await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO orders (id, order_number, customer_name, order_type, subtotal, total_amount, currency, payment_method, payment_status, status, guest_note, created_at, updated_at) VALUES (?, ?, ?, 'shipping', ?, ?, 'تومان', 'card_to_card', 'unpaid', 'open', ?, ?, ?)",
      ).bind(orderId, orderNumber, rfq.customer_name, total, total, String(body.notes || rfq.notes || ''), now, now),
      c.env.DB.prepare(
        "INSERT INTO order_items (id, order_id, catalog_item_id, item_type, item_name, quantity, unit_price, variants_json, item_total) VALUES (?, ?, ?, 'physical', ?, ?, ?, '[]', ?)",
      ).bind(`ori_${crypto.randomUUID()}`, orderId, items[0]?.catalog_item_id || 'rfq_custom', items[0]?.name || 'Custom Quote Item', qty, unitPrice, total),
      c.env.DB.prepare(
        "INSERT INTO store_order_meta (order_id, tracking_code, fulfillment_status, payment_method, updated_at) VALUES (?, ?, 'pending_payment', 'card_to_card', ?)",
      ).bind(orderId, trackingCode, now),
      c.env.DB.prepare("UPDATE store_rfqs SET status = 'converted', converted_order_id = ?, updated_at = ? WHERE id = ?").bind(orderId, now, rfqId),
    ]);

    return c.json({ success: true, order_id: orderId, order_number: orderNumber, tracking_code: trackingCode }, 201);
  });

  // --- Bulk CSV Export / Import ---
  r.get('/csv/export', requirePermission(['admin'], 'store.shipping.read'), async (c) => {
    const items = (
      await c.env.DB.prepare(
        `SELECT ci.id AS catalog_item_id, '' AS variant_id, COALESCE(ci.sku, '') AS sku, ci.name, '' AS title_fa,
                ci.base_price AS price, COALESCE(ci.stock_qty, 0) AS stock_qty, COALESCE(spm.price_on_request, 0) AS price_on_request
         FROM catalog_items ci
         LEFT JOIN store_product_meta spm ON spm.catalog_item_id = ci.id
         WHERE ci.item_type = 'physical'
         UNION ALL
         SELECT v.catalog_item_id, v.id AS variant_id, v.sku, ci.name, v.title_fa,
                v.price, v.stock_qty, 0 AS price_on_request
         FROM store_variants v
         JOIN catalog_items ci ON ci.id = v.catalog_item_id`,
      ).all<Record<string, any>>()
    ).results ?? [];

    const csv = exportStoreCsv(
      items.map((r) => ({
        catalog_item_id: String(r.catalog_item_id),
        ...(r.variant_id ? { variant_id: String(r.variant_id) } : {}),
        sku: String(r.sku || ''),
        name: String(r.name || ''),
        title_fa: String(r.title_fa || ''),
        price: Number(r.price || 0),
        stock_qty: Number(r.stock_qty || 0),
        price_on_request: Boolean(r.price_on_request),
      })),
    );
    return c.text(csv, 200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="store-catalog.csv"',
    });
  });

  r.post('/csv/import', requirePermission(['admin'], 'store.shipping.write'), async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { csv?: string };
    const rows = parseStoreCsv(String(body.csv || ''));
    if (!rows.length) return c.json({ success: false, message: 'No valid CSV rows found.' }, 400);

    const now = new Date().toISOString();
    const stmts: DbPreparedStatement[] = [];
    for (const row of rows) {
      if (row.variant_id) {
        stmts.push(
          c.env.DB.prepare('UPDATE store_variants SET price = ?, stock_qty = ?, updated_at = ? WHERE id = ?').bind(
            row.price,
            row.stock_qty,
            now,
            row.variant_id,
          ),
        );
      } else if (row.catalog_item_id) {
        stmts.push(
          c.env.DB.prepare(
            'UPDATE catalog_items SET base_price = ?, stock_qty = ?, track_inventory = 1, is_in_stock = ?, updated_at = ? WHERE id = ?',
          ).bind(row.price, row.stock_qty, row.stock_qty > 0 ? 1 : 0, now, row.catalog_item_id),
        );
        stmts.push(
          c.env.DB.prepare(
            'INSERT INTO store_product_meta (catalog_item_id, price_on_request, updated_at) VALUES (?, ?, ?) ON CONFLICT(catalog_item_id) DO UPDATE SET price_on_request = excluded.price_on_request, updated_at = excluded.updated_at',
          ).bind(row.catalog_item_id, row.price_on_request ? 1 : 0, now),
        );
      }
    }
    if (stmts.length) await c.env.DB.batch(stmts);
    return c.json({ success: true, updated: rows.length });
  });

  // --- Media Upload (R2 or URL fallback) ---
  r.post('/media', requirePermission(['admin'], 'store.shipping.write'), async (c) => {
    const body = (await c.req.json()) as { filename?: string; content_base64?: string; url?: string; catalog_item_id?: string };
    const key = `store/${crypto.randomUUID().slice(0, 8)}_${String(body.filename || 'image.jpg').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    let finalUrl = String(body.url || '');
    if (body.content_base64 && c.env.R2) {
      await c.env.R2.put(key, body.content_base64, { httpMetadata: { contentType: 'application/octet-stream' } });
      finalUrl = c.env.R2_PUBLIC_URL ? `${c.env.R2_PUBLIC_URL.replace(/\/$/, '')}/${key}` : `/api/modules/store/media/${encodeURIComponent(key)}`;
    }
    if (body.catalog_item_id && finalUrl) {
      await c.env.DB.prepare('UPDATE catalog_items SET image_url = ?, media_key = ?, updated_at = ? WHERE id = ?')
        .bind(finalUrl, key, new Date().toISOString(), body.catalog_item_id)
        .run();
    }
    return c.json({ success: true, media_key: key, url: finalUrl }, 201);
  });

  // --- Store Reports ---
  r.get('/reports', requirePermission(['admin', 'desk'], 'store.shipments.read'), async (c) => {
    const byDay = (
      await c.env.DB.prepare(
        `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS orders, COALESCE(SUM(total_amount), 0) AS revenue
         FROM orders WHERE order_type = 'shipping' AND status != 'cancelled'
         GROUP BY substr(created_at, 1, 10) ORDER BY day DESC LIMIT 30`,
      ).all()
    ).results ?? [];

    const topProducts = (
      await c.env.DB.prepare(
        `SELECT oi.catalog_item_id, oi.item_name, SUM(oi.quantity) AS units_sold, COALESCE(SUM(oi.item_total), 0) AS gross_revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.order_type = 'shipping' AND o.status != 'cancelled'
         GROUP BY oi.catalog_item_id ORDER BY gross_revenue DESC LIMIT 15`,
      ).all()
    ).results ?? [];

    return c.json({ by_day: byDay, top_products: topProducts });
  });

  // --- Tenant Telegram Catalog Bot Webhook ---
  r.post('/telegram/webhook', async (c) => {
    const update = (await c.req.json().catch(() => ({}))) as BotUpdatePayload;
    const res = await handleTelegramCatalogUpdate(c.env.DB, update, {
      r2: c.env.R2,
      publicMediaBase: c.env.R2_PUBLIC_URL,
    });
    return c.json({ success: true, ...res });
  });
}
