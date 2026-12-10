import { verifySigned } from '../../chth-hub/kit/src/hub.js';
import type { Env } from './env';
import { sourceSecrets } from './env';
import { json, nowS } from './util';

/**
 * Checks an /internal/* request: signed with the source's own secret, fresh, and never seen before.
 * Resolves to the source and the body text, or a ready 401/403 response.
 */
export async function internalRequest(request: Request, env: Env, allowed: string[]): Promise<{ source: string; body: string } | Response> {
  if (request.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  if (Number(request.headers.get('Content-Length') ?? 0) > 64 * 1024) return json({ ok: false, error: 'too large' }, 413);
  const secrets = sourceSecrets(env);
  const verified = await verifySigned(request, (source: string) => (allowed.includes(source) ? secrets[source.toLowerCase()] : null));
  if (!verified) return json({ ok: false, error: 'unauthorized' }, 401);
  const claimed = await env.DB.prepare('INSERT OR IGNORE INTO seen (sig, at) VALUES (?, ?)').bind(verified.signature, nowS()).run();
  if (!claimed.meta.changes) return json({ ok: false, error: 'replay' }, 401);
  return { source: verified.source.toLowerCase(), body: verified.body };
}

export const parseBody = <T>(body: string): T | null => { try { const v = JSON.parse(body); return v && typeof v === 'object' ? v as T : null; } catch { return null; } };
