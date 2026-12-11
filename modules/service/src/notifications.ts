export interface SmsBookingHook {
  send(input: { to: string; message: string }): Promise<{ ok: boolean; error?: string }>;
}

export interface WhatsAppBookingHook {
  send(input: { to: string; message: string }): Promise<{ ok: boolean; error?: string }>;
}

export interface BookingNotificationPayload {
  event: 'booked' | 'rescheduled' | 'cancelled' | 'reminder_24h' | 'reminder_2h' | 'waitlist_offer';
  businessName: string;
  serviceName: string;
  customerName: string;
  customerPhone?: string;
  startAt: string;
  manageUrl?: string;
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function sendTelegramBookingAlert(
  db: {
    prepare: (sql: string) => {
      bind: (...args: unknown[]) => { first: <T = Record<string, unknown>>() => Promise<T | null> };
    };
  },
  payload: BookingNotificationPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<{ sent: boolean; skipped?: string; error?: string }> {
  const settings = await db
    .prepare('SELECT telegram_bot_token, telegram_chat_id FROM business_settings WHERE id = ?')
    .bind('business_config')
    .first<{ telegram_bot_token: string; telegram_chat_id: string }>()
    .catch(() => null);

  const token = settings?.telegram_bot_token || '';
  const chatId = settings?.telegram_chat_id || '';
  if (!token || !chatId) return { sent: false, skipped: 'not_configured' };

  const titles: Record<BookingNotificationPayload['event'], string> = {
    booked: '📅 NEW BOOKING',
    rescheduled: '🔄 BOOKING RESCHEDULED',
    cancelled: '❌ BOOKING CANCELLED',
    reminder_24h: '⏰ 24H REMINDER',
    reminder_2h: '🔔 2H REMINDER',
    waitlist_offer: '✨ WAITLIST SLOT OFFERED',
  };

  const text = [
    `<b>${titles[payload.event]}</b>`,
    `<b>Business:</b> ${escapeHtml(payload.businessName)}`,
    `<b>Service:</b> ${escapeHtml(payload.serviceName)}`,
    `<b>Customer:</b> ${escapeHtml(payload.customerName)}`,
    payload.customerPhone ? `<b>Phone:</b> ${escapeHtml(payload.customerPhone)}` : '',
    `<b>Start:</b> ${escapeHtml(payload.startAt)}`,
    payload.manageUrl ? `<b>Manage:</b> ${escapeHtml(payload.manageUrl)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) return { sent: false, error: `telegram_http_${res.status}` };
    return { sent: true };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : 'telegram_error' };
  }
}
