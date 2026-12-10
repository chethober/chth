import { b64urlEncode } from '../../chth-hub/kit/src/auth-protocol.js';
import type { Env } from './env';

export const nowS = () => Math.floor(Date.now() / 1000);

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Random URL-safe text with 24 bytes of entropy by default. */
export const rand = (bytes = 24) => b64urlEncode(crypto.getRandomValues(new Uint8Array(bytes)));

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
/** A ULID: 48 bits of time, 80 bits of randomness, 26 Crockford base32 characters. */
export function ulid(now = Date.now()): string {
  let t = now;
  let time = '';
  for (let i = 0; i < 10; i++) { time = CROCKFORD[t % 32] + time; t = Math.floor(t / 32); }
  const r = crypto.getRandomValues(new Uint8Array(16));
  let random = '';
  for (let i = 0; i < 16; i++) random += CROCKFORD[r[i] % 32];
  return time + random;
}

/** No 0/O/1/I/L: the three characters are read aloud and compared by eye. */
const MATCH_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function matchCode(): string {
  const r = crypto.getRandomValues(new Uint8Array(3));
  return [...r].map((b) => MATCH_ALPHABET[b % MATCH_ALPHABET.length]).join('');
}

export function cookies(request: Request): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (request.headers.get('Cookie') ?? '').split(/;\s*/)) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i)] = part.slice(i + 1);
  }
  return out;
}

export const setCookie = (name: string, value: string, maxAge: number, extra = '') =>
  `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax${extra}`;
export const clearCookie = (name: string) => `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** Fixed-window counter in D1. Returns false once `limit` is passed in the window. */
export async function allow(env: Env, key: string, limit: number, windowS: number): Promise<boolean> {
  const now = nowS();
  const start = now - (now % windowS);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start = ?2 THEN count + 1 ELSE 1 END, window_start = ?2
     RETURNING count`,
  ).bind(key, start).first<{ count: number }>();
  return (row?.count ?? 1) <= limit;
}

export const clientIp = (request: Request) => request.headers.get('CF-Connecting-IP') ?? 'unknown';

/** A Safari · iPhone style label for the device list. */
export function deviceLabel(ua: string): string {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Telegram/i.test(ua) ? 'Telegram' : 'Browser';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} · ${os}` : browser;
}

export const escHtml = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export const parseJson = <T>(text: string | null | undefined, fallback: T): T => {
  try { return text ? (JSON.parse(text) as T) : fallback; } catch { return fallback; }
};
