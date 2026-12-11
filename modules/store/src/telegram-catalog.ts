import { normalizePersianSearch, parseForgivingPrice } from './persian.ts';

export interface BotUpdatePayload {
  message?: {
    chat?: { id?: number | string };
    from?: { id?: number | string; username?: string };
    text?: string;
    caption?: string;
    photo?: { file_id?: string }[];
  };
}

export interface BotDbHandle {
  prepare(sql: string): {
    bind(...args: unknown[]): {
      first<T = Record<string, any>>(): Promise<T | null>;
      all<T = Record<string, any>>(): Promise<{ results?: T[] }>;
      run(): Promise<{ meta?: { changes?: number } }>;
    };
  };
}

/**
 * Tenant-level Telegram catalog bot flow:
 * Supports guided /add (title -> forgiving price -> photo -> saved),
 * /stock <query> <qty>, /edit <query> price=<val>, and /remove <query> -> CONFIRM.
 */
export async function handleTelegramCatalogUpdate(
  db: BotDbHandle,
  update: BotUpdatePayload,
  options: { r2?: { put(key: string, body: unknown, opts?: Record<string, unknown>): Promise<unknown> }; publicMediaBase?: string } = {},
): Promise<{ reply: string; action: string; itemId?: string }> {
  const msg = update.message;
  const chatId = msg?.chat?.id !== undefined ? String(msg.chat.id) : '';
  if (!chatId) return { reply: 'No chat id.', action: 'ignored' };

  // Authorize admin chat id against business_settings.telegram_chat_id or tenant_users RBAC
  const biz = await db
    .prepare('SELECT telegram_chat_id, telegram_events_chat_id FROM business_settings WHERE id = ?')
    .bind('business_config')
    .first<{ telegram_chat_id: string; telegram_events_chat_id: string }>()
    .catch(() => null);
  const fromId = msg?.from?.id !== undefined ? String(msg.from.id) : chatId;
  const rbacAdmin = await db
    .prepare("SELECT chth_user_id FROM tenant_users WHERE (chth_user_id = ? OR email = ?) AND role IN ('admin','owner') LIMIT 1")
    .bind(fromId, fromId)
    .first()
    .catch(() => null);

  const allowed =
    rbacAdmin !== null ||
    (biz?.telegram_chat_id && (chatId === biz.telegram_chat_id || fromId === biz.telegram_chat_id)) ||
    (biz?.telegram_events_chat_id && chatId === biz.telegram_events_chat_id);

  if (!allowed) {
    return { reply: '⛔ دسترسی فقط برای مدیر فروشگاه مجاز است.', action: 'unauthorized' };
  }

  const text = String(msg?.text || msg?.caption || '').trim();
  const photos = Array.isArray(msg?.photo) ? msg.photo : [];
  const largestPhotoId = photos.length > 0 ? String(photos[photos.length - 1]?.file_id || '') : '';
  const now = new Date().toISOString();

  if (text === '/cancel' || text === 'انصراف') {
    await db.prepare('INSERT INTO store_bot_sessions (chat_id, step, draft_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET step = excluded.step, draft_json = excluded.draft_json, updated_at = excluded.updated_at')
      .bind(chatId, 'idle', '{}', now).run();
    return { reply: 'عملیات لغو شد.', action: 'cancelled' };
  }

  if (text.startsWith('/add')) {
    const inlineTitle = text.slice(4).trim();
    if (inlineTitle) {
      await db.prepare('INSERT INTO store_bot_sessions (chat_id, step, draft_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET step = excluded.step, draft_json = excluded.draft_json, updated_at = excluded.updated_at')
        .bind(chatId, 'awaiting_price', JSON.stringify({ name: inlineTitle }), now).run();
      return { reply: `نام کالا «${inlineTitle}» ثبت شد. حالا قیمت را بفرستید (مثلاً 850k، 1.25m، ۱٬۲۵۰٬۰۰۰ یا «توافقی»):`, action: 'add_awaiting_price' };
    }
    await db.prepare('INSERT INTO store_bot_sessions (chat_id, step, draft_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET step = excluded.step, draft_json = excluded.draft_json, updated_at = excluded.updated_at')
      .bind(chatId, 'awaiting_title', '{}', now).run();
    return { reply: 'نام محصول جدید را ارسال کنید:', action: 'add_awaiting_title' };
  }

  if (text.startsWith('/stock ')) {
    const parts = text.slice(7).trim().split(/\s+/);
    const qty = Number(parts.pop());
    const query = normalizePersianSearch(parts.join(' '));
    if (!query || !Number.isFinite(qty) || qty < 0) {
      return { reply: 'فرمت صحیح: /stock <نام یا کد> <تعداد>', action: 'invalid' };
    }
    const items = (await db.prepare("SELECT id, name FROM catalog_items WHERE item_type = 'physical'").bind().all<{ id: string; name: string }>()).results ?? [];
    const match = items.find((i) => normalizePersianSearch(i.name).includes(query) || i.id === parts.join(' '));
    if (!match) return { reply: 'محصولی با این نام پیدا نشد.', action: 'not_found' };
    await db.prepare('UPDATE catalog_items SET stock_qty = ?, is_in_stock = ?, track_inventory = 1, updated_at = ? WHERE id = ?')
      .bind(Math.round(qty), qty > 0 ? 1 : 0, now, match.id).run();
    return { reply: `✅ موجودی «${match.name}» به ${Math.round(qty)} عدد تغییر یافت.`, action: 'stock_updated', itemId: match.id };
  }

  if (text.startsWith('/edit ')) {
    const rest = text.slice(6).trim();
    const eqIdx = rest.lastIndexOf(' ');
    if (eqIdx < 0) return { reply: 'فرمت: /edit <نام> <قیمت جدید>', action: 'invalid' };
    const query = normalizePersianSearch(rest.slice(0, eqIdx));
    const parsed = parseForgivingPrice(rest.slice(eqIdx + 1));
    if (parsed.price === null && !parsed.priceOnRequest) {
      return { reply: 'قیمت نامعتبر است. نمونه: 850k یا ۱.۲۵ میلیون یا توافقی', action: 'invalid' };
    }
    const items = (await db.prepare("SELECT id, name FROM catalog_items WHERE item_type = 'physical'").bind().all<{ id: string; name: string }>()).results ?? [];
    const match = items.find((i) => normalizePersianSearch(i.name).includes(query));
    if (!match) return { reply: 'محصول پیدا نشد.', action: 'not_found' };
    await db.prepare('UPDATE catalog_items SET base_price = ?, updated_at = ? WHERE id = ?')
      .bind(parsed.price ?? 0, now, match.id).run();
    await db.prepare('INSERT INTO store_product_meta (catalog_item_id, price_on_request, updated_at) VALUES (?, ?, ?) ON CONFLICT(catalog_item_id) DO UPDATE SET price_on_request = excluded.price_on_request, updated_at = excluded.updated_at')
      .bind(match.id, parsed.priceOnRequest ? 1 : 0, now).run();
    return {
      reply: parsed.priceOnRequest ? `✅ «${match.name}» روی قیمت توافقی تنظیم شد.` : `✅ قیمت «${match.name}» به ${parsed.price!.toLocaleString('en-US')} تومان تغییر کرد.`,
      action: 'edited',
      itemId: match.id,
    };
  }

  if (text.startsWith('/remove ')) {
    const query = normalizePersianSearch(text.slice(8));
    const items = (await db.prepare("SELECT id, name FROM catalog_items WHERE item_type = 'physical'").bind().all<{ id: string; name: string }>()).results ?? [];
    const match = items.find((i) => normalizePersianSearch(i.name).includes(query));
    if (!match) return { reply: 'محصول پیدا نشد.', action: 'not_found' };
    await db.prepare('INSERT INTO store_bot_sessions (chat_id, step, draft_json, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(chat_id) DO UPDATE SET step = excluded.step, draft_json = excluded.draft_json, updated_at = excluded.updated_at')
      .bind(chatId, 'confirm_remove', JSON.stringify({ id: match.id, name: match.name }), now).run();
    return { reply: `آیا از حذف «${match.name}» مطمئن هستید؟ برای تایید بنویسید: تایید حذف`, action: 'remove_confirm_pending', itemId: match.id };
  }

  // Continue active session
  const session = await db
    .prepare('SELECT step, draft_json FROM store_bot_sessions WHERE chat_id = ?')
    .bind(chatId)
    .first<{ step: string; draft_json: string }>()
    .catch(() => null);
  const step = session?.step || 'idle';
  const draft = (() => {
    try { return JSON.parse(session?.draft_json || '{}'); } catch { return {}; }
  })() as Record<string, any>;

  if (step === 'confirm_remove') {
    if (text === 'تایید حذف' || text.toLowerCase() === 'confirm') {
      await db.prepare('DELETE FROM catalog_items WHERE id = ?').bind(draft.id).run();
      await db.prepare('UPDATE store_bot_sessions SET step = ?, draft_json = ?, updated_at = ? WHERE chat_id = ?').bind('idle', '{}', now, chatId).run();
      return { reply: `🗑 محصول «${draft.name}» حذف شد.`, action: 'removed', itemId: draft.id };
    }
    return { reply: 'برای حذف «تایید حذف» و برای لغو «انصراف» را ارسال کنید.', action: 'remove_confirm_pending' };
  }

  if (step === 'awaiting_title' && text) {
    draft.name = text;
    await db.prepare('UPDATE store_bot_sessions SET step = ?, draft_json = ?, updated_at = ? WHERE chat_id = ?')
      .bind('awaiting_price', JSON.stringify(draft), now, chatId).run();
    return { reply: 'حالا قیمت محصول را بفرستید (مثلاً 850k، ۱.۲۵ میلیون، یا «توافقی»):', action: 'add_awaiting_price' };
  }

  if (step === 'awaiting_price' && text) {
    const parsed = parseForgivingPrice(text);
    if (parsed.price === null && !parsed.priceOnRequest) {
      return { reply: 'قیمت متوجه نشدم؛ لطفاً عدد یا «توافقی» بفرستید.', action: 'add_awaiting_price' };
    }
    draft.price = parsed.price ?? 0;
    draft.priceOnRequest = parsed.priceOnRequest;
    await db.prepare('UPDATE store_bot_sessions SET step = ?, draft_json = ?, updated_at = ? WHERE chat_id = ?')
      .bind('awaiting_photo', JSON.stringify(draft), now, chatId).run();
    return { reply: 'عکس محصول را ارسال کنید (یا بنویسید /skip برای بدون عکس):', action: 'add_awaiting_photo' };
  }

  if (step === 'awaiting_photo') {
    let mediaKey = '';
    let imageUrl = '';
    if (largestPhotoId) {
      mediaKey = `store/tg_${largestPhotoId}.jpg`;
      if (options.r2) {
        await options.r2.put(mediaKey, `tg_file:${largestPhotoId}`, { httpMetadata: { contentType: 'image/jpeg' } }).catch(() => {});
      }
      imageUrl = options.publicMediaBase ? `${options.publicMediaBase.replace(/\/$/, '')}/${mediaKey}` : `/api/modules/store/media/${encodeURIComponent(mediaKey)}`;
    } else if (text !== '/skip' && text !== 'رد' && text.startsWith('http')) {
      imageUrl = text;
    }

    // Ensure a default store category exists
    let cat = await db.prepare('SELECT id FROM catalog_categories LIMIT 1').bind().first<{ id: string }>();
    if (!cat) {
      const catId = `cat_${crypto.randomUUID().slice(0, 8)}`;
      await db.prepare(
        "INSERT INTO catalog_categories (id, name, slug, icon, display_order, is_private, applicable_types_json, translations) VALUES (?, 'کالاها', 'store', 'ShoppingBag', 0, 0, '[\"physical\"]', '{}')",
      ).bind(catId).run();
      cat = { id: catId };
    }

    const itemId = `itm_${crypto.randomUUID().slice(0, 12)}`;
    await db.prepare(
      `INSERT INTO catalog_items (id, category_id, item_type, name, description, base_price, cost_price, track_inventory, stock_qty, requires_shipping, is_active, is_in_stock, image_url, media_key, created_at, updated_at)
       VALUES (?, ?, 'physical', ?, '', ?, 0, 1, 10, 1, 1, 1, ?, ?, ?, ?)`,
    ).bind(itemId, cat.id, String(draft.name || 'کالای جدید'), Number(draft.price || 0), imageUrl, mediaKey, now, now).run();

    await db.prepare(
      `INSERT INTO store_product_meta (catalog_item_id, slug, price_on_request, search_text_norm, updated_at) VALUES (?, ?, ?, ?, ?)`,
    ).bind(itemId, itemId, draft.priceOnRequest ? 1 : 0, normalizePersianSearch(draft.name), now).run();

    await db.prepare('UPDATE store_bot_sessions SET step = ?, draft_json = ?, updated_at = ? WHERE chat_id = ?')
      .bind('idle', '{}', now, chatId).run();

    return { reply: `🎉 محصول «${draft.name}» با شناسه ${itemId} ثبت شد.`, action: 'product_created', itemId };
  }

  return { reply: 'دستورات: /add، /stock <نام> <تعداد>، /edit <نام> <قیمت>، /remove <نام>', action: 'help' };
}
