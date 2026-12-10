import type { Env } from './env';

export async function getState(env: Env, key: string): Promise<string | null> {
  const row = await env.DB.prepare('SELECT value FROM state WHERE key = ?').bind(key).first<{ value: string }>();
  return row?.value ?? null;
}

export async function setState(env: Env, key: string, value: string) {
  await env.DB.prepare('INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
    .bind(key, value).run();
}

export const deleteState = (env: Env, key: string) => env.DB.prepare('DELETE FROM state WHERE key = ?').bind(key).run();

/** The alerts admins can switch on and off in 🔔 Alerts, with their defaults. */
export const ALERTS = {
  orders: { label: '🛍 New shop orders', on: true },
  errors: { label: '🚨 Error spikes', on: true },
  deploys: { label: '☁️ Failed café deploys', on: true },
  sites: { label: '🌐 Site unreachable', on: true },
  silence: { label: '💤 Bot gone quiet', on: true },
  metrics: { label: '📡 Bot not answering metrics', on: true },
  digest: { label: '📰 Daily digest', on: true },
  tips: { label: '⭐ Tips', on: false },
  signups: { label: '👋 Sign-ups', on: false },
} as const;
export type AlertName = keyof typeof ALERTS;

export async function alertOn(env: Env, name: AlertName): Promise<boolean> {
  const v = await getState(env, `alert:${name}`);
  return v === null ? ALERTS[name].on : v === '1';
}

export async function toggleAlert(env: Env, name: AlertName) {
  await setState(env, `alert:${name}`, (await alertOn(env, name)) ? '0' : '1');
}
