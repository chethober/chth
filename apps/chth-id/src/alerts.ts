import type { Env } from './env';
import { getAccount, identityOf } from './accounts';
import { sendNotification } from './notify';
import { getPrefs } from './scopes';
import type { Locale } from '../../chth-hub/kit/src/locales.js';

/** "New sign-in" message: only for someone who turned the security switch on, only for a device not seen before. */
export async function newDeviceAlert(env: Env, accountId: string, s: { publicId: string; label: string; country: string | null; newDevice: boolean }) {
  if (!s.newDevice) return;
  const prefs = await getPrefs(env, accountId);
  if (!prefs.security_alerts) return;
  const telegram = await identityOf(env, accountId, 'telegram');
  const account = await getAccount(env, accountId);
  if (!telegram || !account) return;
  await sendNotification(env, {
    telegramId: telegram.provider_id, accountId, category: 'security', scope: 'security', key: `session:${s.publicId}`, template: 'auth.new_device',
    data: { device: s.label, ...(s.country && s.country !== 'XX' ? { country: s.country } : {}) }, locale: account.locale as Locale, session: s.publicId,
  });
}
