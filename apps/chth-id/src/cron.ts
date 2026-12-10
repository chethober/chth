import type { Env } from './env';
import { drainJobs } from './notify';
import { nowS } from './util';

/** Every minute: send what Telegram asked to wait for, then sweep what has expired. */
export async function scheduled(env: Env): Promise<void> {
  await drainJobs(env);
  const now = nowS();
  if (new Date().getUTCMinutes() % 15 !== 0) return;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM login_requests WHERE expires_at < ?').bind(now - 3600),
    env.DB.prepare('DELETE FROM auth_sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM seen WHERE at < ?').bind(now - 3600),
    env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - 86400),
    env.DB.prepare('DELETE FROM guest_order_grants WHERE expires_at < ?').bind(now - 30 * 86400),
    env.DB.prepare("DELETE FROM notification_jobs WHERE created_at < ? AND status IN ('sent', 'failed', 'skipped')").bind(now - 30 * 86400),
  ]);
}
