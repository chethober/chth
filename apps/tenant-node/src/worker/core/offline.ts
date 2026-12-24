import type { Context, MiddlewareHandler } from 'hono';
import type { TenantEnv } from '../env.ts';

const IDEMPOTENCY_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const AUTH_RE = /^\/api\/(?:auth|chth)(?:\/|$)/i;

/**
 * Server-side idempotency-key middleware for mutating `/api/*` requests (ADR-016).
 * Replays stored 2xx JSON responses when the same key, method, path, and actor repeat.
 */
export const idempotencyMiddleware: MiddlewareHandler<TenantEnv> = async (c, next) => {
  const method = c.req.method.toUpperCase();
  if (!MUTATING.has(method)) {
    await next();
    return;
  }
  const path = new URL(c.req.url).pathname;
  if (AUTH_RE.test(path)) {
    await next();
    return;
  }
  const rawKey = c.req.header('Idempotency-Key')?.trim() ?? '';
  if (!rawKey || rawKey.length > 128 || !c.env?.DB) {
    await next();
    return;
  }

  const actorId = String(c.get('actorId') || '');
  const nowIso = new Date().toISOString();

  const existing = await c.env.DB.prepare(
    'SELECT method, path, actor_id, status, response_json FROM idempotency_keys WHERE key = ? AND expires_at > ?',
  )
    .bind(rawKey, nowIso)
    .first<{ method: string; path: string; actor_id: string; status: number; response_json: string }>()
    .catch(() => null);

  if (existing && existing.method === method && existing.path === path && existing.actor_id === actorId) {
    return new Response(existing.response_json, {
      status: existing.status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-CHTH-Idempotent-Replay': 'true',
        'Cache-Control': 'no-store',
      },
    });
  }

  await next();

  if (c.res.status >= 200 && c.res.status < 300) {
    const contentType = c.res.headers.get('Content-Type') || '';
    if (contentType.includes('application/json')) {
      const responseText = await c.res.clone().text().catch(() => '');
      if (responseText && responseText.length <= 256_000) {
        const expiresAt = new Date(Date.now() + IDEMPOTENCY_TTL_MS).toISOString();
        await c.env.DB.prepare(
          `INSERT OR IGNORE INTO idempotency_keys (key, method, path, actor_id, status, response_json, created_at, expires_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(rawKey, method, path, actorId, c.res.status, responseText, nowIso, expiresAt)
          .run()
          .catch(() => {});
      }
    }
  }
};

export function readBaseVersion(
  c: Context<TenantEnv>,
  body?: Record<string, unknown> | null,
): number | null {
  const fromHeader = c.req.header('X-CHTH-Base-Version')?.trim();
  const fromIfMatch = c.req.header('If-Match')?.trim().replace(/^W\//i, '').replace(/^"|"$/g, '');
  const raw =
    fromHeader ||
    fromIfMatch ||
    (body && body.base_version !== undefined && body.base_version !== null ? String(body.base_version) : '');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

export function buildConflictResponse(
  c: Context<TenantEnv>,
  params: {
    resource: 'money' | 'stock' | 'order_status' | 'setting';
    fieldPolicy: 'never_auto_overwrite' | 'lww';
    message: string;
    serverVersion: number;
    serverState: unknown;
    updatedAt?: string | null;
  },
) {
  return c.json(
    {
      success: false,
      error: 'version_conflict',
      resource: params.resource,
      fieldPolicy: params.fieldPolicy,
      message: params.message,
      serverVersion: params.serverVersion,
      serverState: params.serverState,
      updated_at: params.updatedAt ?? null,
    },
    409,
  );
}
