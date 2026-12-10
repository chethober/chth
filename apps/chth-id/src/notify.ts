// Notifications. CHTH ID sends them itself with @chththcbot's token (CHTHTHCBOT_TOKEN): a job is stored,
// sent at once, and left for the cron to retry if Telegram says "later". Every message carries a Mute
// button (callback_data "mute:<scope>") that the bot turns into a pref.set call. The words, the
// language and the buttons belong to CHTH ID: a product only names a template and its data.

import { translator, type Locale, type Text } from '../../chth-hub/kit/src/locales.js';
import type { Env } from './env';
import { escHtml, nowS, parseJson, rand } from './util';

export type Template = 'shop.order_paid' | 'shop.order_status' | 'shop.seller_sale' | 'shop.payout_sent' | 'gym.workout_reminder'
  | 'cafe.order_status' | 'cafe.booking_status' | 'cafe.promotion' | 'auth.new_device' | 'test';

const T: Record<string, Text> = {
  'shop.order_paid': { en: 'Order <b>{order}</b> is paid. Thank you!', fa: 'سفارش <b>{order}</b> پرداخت شد. سپاس!', ar: 'تم دفع الطلب <b>{order}</b>. شكراً لك!', ru: 'Заказ <b>{order}</b> оплачен. Спасибо!', es: 'Pedido <b>{order}</b> pagado. ¡Gracias!' },
  'shop.order_status': { en: 'Order <b>{order}</b>: {status}.', fa: 'سفارش <b>{order}</b>: {status}.', ar: 'الطلب <b>{order}</b>: {status}.', ru: 'Заказ <b>{order}</b>: {status}.', es: 'Pedido <b>{order}</b>: {status}.' },
  'shop.seller_sale': { en: 'New sale: <b>{item}</b>{qty}{amount}.', fa: 'فروش جدید: <b>{item}</b>{qty}{amount}.', ar: 'عملية بيع جديدة: <b>{item}</b>{qty}{amount}.', ru: 'Новая продажа: <b>{item}</b>{qty}{amount}.', es: 'Nueva venta: <b>{item}</b>{qty}{amount}.' },
  'shop.payout_sent': { en: 'Payout of <b>{amount}</b> sent{dest}.', fa: 'پرداخت <b>{amount}</b> ارسال شد{dest}.', ar: 'تم إرسال دفعة بقيمة <b>{amount}</b>{dest}.', ru: 'Выплата <b>{amount}</b> отправлена{dest}.', es: 'Pago de <b>{amount}</b> enviado{dest}.' },
  'gym.workout_reminder': { en: 'Time to train{routine}.', fa: 'وقت تمرین است{routine}.', ar: 'حان وقت التمرين{routine}.', ru: 'Пора тренироваться{routine}.', es: 'Hora de entrenar{routine}.' },
  'cafe.order_status': { en: '<b>{cafe}</b>: order <b>{order}</b> is {status}.', fa: '<b>{cafe}</b>: سفارش <b>{order}</b> {status}.', ar: '<b>{cafe}</b>: الطلب <b>{order}</b> {status}.', ru: '<b>{cafe}</b>: заказ <b>{order}</b> — {status}.', es: '<b>{cafe}</b>: el pedido <b>{order}</b> está {status}.' },
  'cafe.booking_status': { en: '<b>{cafe}</b>: {event} is {status}.', fa: '<b>{cafe}</b>: {event} {status}.', ar: '<b>{cafe}</b>: {event} {status}.', ru: '<b>{cafe}</b>: {event} — {status}.', es: '<b>{cafe}</b>: {event} está {status}.' },
  'cafe.promotion': { en: '<b>{cafe}</b>: {title}{discount}', fa: '<b>{cafe}</b>: {title}{discount}', ar: '<b>{cafe}</b>: {title}{discount}', ru: '<b>{cafe}</b>: {title}{discount}', es: '<b>{cafe}</b>: {title}{discount}' },
  'auth.new_device': { en: 'New sign-in to CHTH ID from <b>{device}</b>{country}. Not you? Sign it out below.', fa: 'ورود تازه به CHTH ID از <b>{device}</b>{country}. شما نیستید؟ از دکمهٔ زیر خارجش کنید.', ar: 'تسجيل دخول جديد إلى CHTH ID من <b>{device}</b>{country}. لست أنت؟ سجّل خروجه أدناه.', ru: 'Новый вход в CHTH ID с <b>{device}</b>{country}. Не вы? Завершите сеанс ниже.', es: 'Nuevo inicio de sesión en CHTH ID desde <b>{device}</b>{country}. ¿No fuiste tú? Ciérralo abajo.' },
  test: { en: 'Test notification from CHTH ID.', fa: 'اعلان آزمایشی از CHTH ID.', ar: 'إشعار تجريبي من CHTH ID.', ru: 'Тестовое уведомление от CHTH ID.', es: 'Notificación de prueba de CHTH ID.' },
};
const STATUS: Record<string, Text> = {
  processing: { en: 'being processed', fa: 'در حال پردازش', ar: 'قيد المعالجة', ru: 'в обработке', es: 'en proceso' },
  shipped: { en: 'shipped', fa: 'ارسال شد', ar: 'تم الشحن', ru: 'отправлен', es: 'enviado' },
  delivered: { en: 'delivered', fa: 'تحویل شد', ar: 'تم التسليم', ru: 'доставлен', es: 'entregado' },
  cancelled: { en: 'cancelled', fa: 'لغو شد', ar: 'أُلغي', ru: 'отменён', es: 'cancelado' },
  confirmed: { en: 'confirmed', fa: 'تأیید شد', ar: 'تم التأكيد', ru: 'подтверждено', es: 'confirmado' },
  declined: { en: 'declined', fa: 'رد شد', ar: 'مرفوض', ru: 'отклонено', es: 'rechazado' },
  preparing: { en: 'being prepared', fa: 'در حال آماده‌سازی', ar: 'قيد التحضير', ru: 'готовится', es: 'en preparación' },
  ready: { en: 'ready', fa: 'آماده است', ar: 'جاهز', ru: 'готов', es: 'listo' },
  completed: { en: 'completed', fa: 'تکمیل شد', ar: 'اكتمل', ru: 'завершён', es: 'completado' },
};
const UI = {
  open: { en: 'Open', fa: 'باز کردن', ar: 'فتح', ru: 'Открыть', es: 'Abrir' },
  mute: { en: '🔕 Mute {what}', fa: '🔕 بی‌صدا: {what}', ar: '🔕 كتم {what}', ru: '🔕 Заглушить: {what}', es: '🔕 Silenciar {what}' },
  signOut: { en: '🚪 Sign out', fa: '🚪 خروج', ar: '🚪 تسجيل الخروج', ru: '🚪 Выйти', es: '🚪 Cerrar sesión' },
  shop_buyer: { en: 'order updates', fa: 'وضعیت سفارش‌ها', ar: 'تحديثات الطلبات', ru: 'статусы заказов', es: 'novedades de pedidos' },
  shop_seller: { en: 'sales and payouts', fa: 'فروش و پرداخت', ar: 'المبيعات والدفعات', ru: 'продажи и выплаты', es: 'ventas y pagos' },
  gym: { en: 'workout reminders', fa: 'یادآور تمرین', ar: 'تذكيرات التمرين', ru: 'напоминания', es: 'recordatorios' },
  security: { en: 'sign-in alerts', fa: 'هشدار ورود', ar: 'تنبيهات الدخول', ru: 'оповещения о входе', es: 'avisos de acceso' },
  order: { en: 'this order', fa: 'این سفارش', ar: 'هذا الطلب', ru: 'этот заказ', es: 'este pedido' },
} satisfies Record<string, Text>;

const clip = (v: unknown, n = 160) => escHtml(String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n));
const httpsUrl = (u: unknown) => { try { const x = new URL(String(u)); return x.protocol === 'https:' ? x.toString() : null; } catch { return null; } };

export interface Message { text: string; keyboard: { text: string; url?: string; callback_data?: string }[][] }

export function render(template: Template, locale: Locale, data: Record<string, unknown>, o: { scope: string; cafe?: string; session?: string }): Message | null {
  const tpl = T[template];
  if (!tpl) return null;
  const ui = translator(UI as Record<string, Text & { en: string }>, locale);
  const status = String(data.status ?? '');
  const statusText = STATUS[status] ? (STATUS[status][locale] ?? STATUS[status].en) : clip(status, 60);
  const cafe = clip(o.cafe ?? data.cafe, 60);
  const text = (tpl[locale] ?? tpl.en)
    .replace('{order}', clip(data.order, 40)).replace('{status}', statusText).replace('{item}', clip(data.item, 80))
    .replace('{qty}', data.qty ? ` ×${clip(data.qty, 8)}` : '').replace('{amount}', data.amount ? ` · ${clip(data.amount, 30)}` : '')
    .replace('{dest}', data.dest ? ` → ${clip(data.dest, 40)}` : '').replace('{routine}', data.routine ? `: ${clip(data.routine, 60)}` : '')
    .replace('{event}', clip(data.event, 80)).replace('{title}', clip(data.title, 120)).replace('{discount}', data.discount ? ` · <b>${clip(data.discount, 30)}</b>` : '')
    .replace('{cafe}', cafe).replace('{device}', clip(data.device, 60)).replace('{country}', data.country ? ` (${clip(data.country, 40)})` : '');
  const rows: Message['keyboard'] = [];
  const url = httpsUrl(data.url);
  if (url && template !== 'auth.new_device') rows.push([{ text: `🔗 ${ui('open')}`, url }]);
  if (template === 'auth.new_device' && o.session) rows.push([{ text: ui('signOut'), callback_data: `rv:${o.session}` }]);
  const what = o.scope.startsWith('cafe') ? cafe : o.scope.startsWith('ord_') ? ui('order') : (UI as Record<string, Text>)[o.scope] ? ((UI as Record<string, Text>)[o.scope][locale] ?? (UI as Record<string, Text>)[o.scope].en) : '';
  rows.push([{ text: ui('mute', { what }).trim().slice(0, 64), callback_data: `mute:${o.scope}` }]);
  return { text: text.slice(0, 3800), keyboard: rows };
}

export interface Outgoing {
  telegramId: string; accountId?: string | null; category: string; scope: string; cafeOrigin?: string | null; key?: string;
  template: Template; data: Record<string, unknown>; locale: Locale; cafe?: string; session?: string;
}

export async function isBlocked(env: Env, telegramId: string) {
  return !!(await env.DB.prepare('SELECT 1 AS b FROM telegram_reach WHERE telegram_id = ? AND blocked = 1').bind(telegramId).first());
}
export async function setReach(env: Env, telegramId: string, blocked: boolean) {
  await env.DB.prepare('INSERT INTO telegram_reach (telegram_id, blocked, at) VALUES (?, ?, ?) ON CONFLICT(telegram_id) DO UPDATE SET blocked = excluded.blocked, at = excluded.at')
    .bind(telegramId, blocked ? 1 : 0, nowS()).run();
}

interface Job { id: string; telegram_id: string; payload_json: string; attempts: number }

async function deliver(env: Env, job: Job): Promise<'sent' | 'blocked' | 'retry' | 'failed'> {
  const message = parseJson<Message>(job.payload_json, { text: '', keyboard: [] });
  const res = await fetch(`https://api.telegram.org/bot${env.CHTHTHCBOT_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: Number(job.telegram_id), text: message.text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, reply_markup: { inline_keyboard: message.keyboard } }),
  }).catch(() => null);
  const status = nowS();
  if (!res) return 'retry';
  if (res.ok) {
    await env.DB.prepare("UPDATE notification_jobs SET status = 'sent', sent_at = ?, attempts = attempts + 1 WHERE id = ?").bind(status, job.id).run();
    return 'sent';
  }
  const body = await res.json().catch(() => ({})) as { parameters?: { retry_after?: number } };
  if (res.status === 403) {
    await setReach(env, job.telegram_id, true);
    await env.DB.prepare("UPDATE notification_jobs SET status = 'failed', attempts = attempts + 1 WHERE id = ?").bind(job.id).run();
    return 'blocked';
  }
  if (res.status === 429 || res.status >= 500) {
    const wait = Math.min(Math.max(body.parameters?.retry_after ?? 30, 5), 600);
    await env.DB.prepare('UPDATE notification_jobs SET attempts = attempts + 1, not_before = ? WHERE id = ?').bind(status + wait, job.id).run();
    return 'retry';
  }
  await env.DB.prepare("UPDATE notification_jobs SET status = 'failed', attempts = attempts + 1 WHERE id = ?").bind(job.id).run();
  return 'failed';
}

/** Stores a message and sends it. A duplicate idempotency key is accepted and ignored. */
export async function sendNotification(env: Env, o: Outgoing): Promise<{ ok: boolean; queued?: boolean; skipped?: string }> {
  if (await isBlocked(env, o.telegramId)) return { ok: false, skipped: 'unreachable' };
  const message = render(o.template, o.locale, o.data, { scope: o.scope, cafe: o.cafe, session: o.session });
  if (!message) return { ok: false, skipped: 'invalid' };
  const id = `job_${rand(12)}`;
  const inserted = await env.DB.prepare(`INSERT OR IGNORE INTO notification_jobs (id, idempotency_key, telegram_id, account_id, category, scope, cafe_origin, payload_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, o.key ?? id, o.telegramId, o.accountId ?? null, o.category, o.scope, o.cafeOrigin ?? null, JSON.stringify(message), nowS()).run();
  if (!inserted.meta.changes) return { ok: true, queued: false };
  const result = await deliver(env, { id, telegram_id: o.telegramId, payload_json: JSON.stringify(message), attempts: 0 });
  if (result === 'blocked') return { ok: false, skipped: 'unreachable' };
  return { ok: true, queued: result === 'retry' };
}

/** Cron: retries what Telegram asked to wait for. Returns how many were sent. */
export async function drainJobs(env: Env): Promise<number> {
  const limit = Math.min(Math.max(Number(env.DRAIN_BATCH) || 40, 1), 45);
  const jobs = (await env.DB.prepare("SELECT id, telegram_id, payload_json, attempts FROM notification_jobs WHERE status = 'queued' AND not_before <= ? ORDER BY created_at LIMIT ?")
    .bind(nowS(), limit).all<Job>()).results ?? [];
  let sent = 0;
  for (const job of jobs) {
    if (job.attempts >= 6) { await env.DB.prepare("UPDATE notification_jobs SET status = 'failed' WHERE id = ?").bind(job.id).run(); continue; }
    if ((await deliver(env, job)) === 'sent') sent++;
    await new Promise((r) => setTimeout(r, 50));
  }
  return sent;
}
