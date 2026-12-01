// Agent grants: the bearer tokens people give their own AI agents to use the gym through the MCP
// endpoint. A grant belongs to one signed-in person, is read-only or read and write, can expire,
// and can be revoked at any time. Only the SHA-256 of a token is stored; the token itself is shown
// once, when it is created. Tool calls are logged (name and outcome only) and rate limited here.

export const TOKEN_PREFIX = 'chgym_';
export const MAX_ACTIVE_GRANTS = 10;
export const RATE_WINDOW_SECONDS = 60;
export const RATE_LIMIT_CALLS = 60;
export const RATE_LIMIT_WRITES = 20;
export const AUDIT_RETENTION_DAYS = 30;

export type GrantAccess = 'read' | 'write';

export interface Grant {
  id: string;
  user_id: string;
  name: string;
  token_prefix: string;
  access: GrantAccess;
  created_at: string;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
}

/** A grant as the settings screen sees it. */
export type PublicGrant = Omit<Grant, 'user_id'> & { status: 'active' | 'expired' | 'revoked' };

const COLUMNS = 'id, user_id, name, token_prefix, access, created_at, expires_at, last_used_at, revoked_at';

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function newToken(): string {
  return TOKEN_PREFIX + base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export function statusOf(grant: Pick<Grant, 'expires_at' | 'revoked_at'>, now = Date.now()): PublicGrant['status'] {
  if (grant.revoked_at) return 'revoked';
  if (grant.expires_at && Date.parse(grant.expires_at) <= now) return 'expired';
  return 'active';
}

export const toPublic = ({ user_id: _u, ...grant }: Grant, now = Date.now()): PublicGrant => ({ ...grant, status: statusOf(grant, now) });

export class GrantStore {
  constructor(private db: D1Database) {}

  async listForUser(userId: string): Promise<Grant[]> {
    const { results } = await this.db
      .prepare(`SELECT ${COLUMNS} FROM mcp_grants WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`)
      .bind(userId)
      .all<Grant>();
    return results ?? [];
  }

  async countActive(userId: string, now = new Date()): Promise<number> {
    const row = await this.db
      .prepare('SELECT COUNT(*) AS n FROM mcp_grants WHERE user_id = ? AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?)')
      .bind(userId, now.toISOString())
      .first<{ n: number }>();
    return row?.n ?? 0;
  }

  /** Creates a grant and returns it with its token, which is not kept anywhere. */
  async create(userId: string, input: { name: string; access: GrantAccess; expiresInDays: number | null }, now = new Date()) {
    const token = newToken();
    const grant: Grant = {
      id: `mcg_${crypto.randomUUID()}`,
      user_id: userId,
      name: input.name,
      token_prefix: token.slice(0, TOKEN_PREFIX.length + 6),
      access: input.access,
      created_at: now.toISOString(),
      expires_at: input.expiresInDays ? new Date(now.getTime() + input.expiresInDays * 86_400_000).toISOString() : null,
      last_used_at: null,
      revoked_at: null,
    };
    await this.db
      .prepare('INSERT INTO mcp_grants (id, user_id, name, token_hash, token_prefix, access, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(grant.id, userId, grant.name, await hashToken(token), grant.token_prefix, grant.access, grant.created_at, grant.expires_at)
      .run();
    return { grant, token };
  }

  /** The grant a bearer token belongs to, when it is active. */
  async authenticate(token: string, now = Date.now()): Promise<Grant | null> {
    if (!token.startsWith(TOKEN_PREFIX) || token.length > 128) return null;
    const grant = await this.db
      .prepare(`SELECT ${COLUMNS} FROM mcp_grants WHERE token_hash = ?`)
      .bind(await hashToken(token))
      .first<Grant>();
    return grant && statusOf(grant, now) === 'active' ? grant : null;
  }

  async revoke(userId: string, grantId: string, now = new Date()): Promise<boolean> {
    const res = await this.db
      .prepare('UPDATE mcp_grants SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL')
      .bind(now.toISOString(), grantId, userId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  /** Recent tool calls of a grant, for the rate limit. Calls refused by the limit are not logged. */
  async recentCalls(grantId: string, now = Date.now()): Promise<{ calls: number; writes: number; oldest: number | null }> {
    const since = new Date(now - RATE_WINDOW_SECONDS * 1000).toISOString();
    const row = await this.db
      .prepare('SELECT COUNT(*) AS calls, COALESCE(SUM(is_write), 0) AS writes, MIN(created_at) AS oldest FROM mcp_audit WHERE grant_id = ? AND created_at > ?')
      .bind(grantId, since)
      .first<{ calls: number; writes: number; oldest: string | null }>();
    return { calls: row?.calls ?? 0, writes: row?.writes ?? 0, oldest: row?.oldest ? Date.parse(row.oldest) : null };
  }

  async audit(grant: Grant, entry: { tool: string; write: boolean; ok: boolean; error?: string; ms: number }, now = new Date()) {
    const at = now.toISOString();
    await this.db.batch([
      this.db
        .prepare('INSERT INTO mcp_audit (grant_id, user_id, tool, is_write, ok, error, ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(grant.id, grant.user_id, entry.tool, entry.write ? 1 : 0, entry.ok ? 1 : 0, entry.error?.slice(0, 120) ?? null, entry.ms, at),
      this.db.prepare('UPDATE mcp_grants SET last_used_at = ? WHERE id = ?').bind(at, grant.id),
    ]);
  }

  async touch(grantId: string, now = new Date()) {
    await this.db.prepare('UPDATE mcp_grants SET last_used_at = ? WHERE id = ?').bind(now.toISOString(), grantId).run();
  }
}

/** Drops audit rows past their retention; run from the cron trigger. */
export async function pruneAudit(db: D1Database, now = Date.now()): Promise<void> {
  const cutoff = new Date(now - AUDIT_RETENTION_DAYS * 86_400_000).toISOString();
  await db.prepare('DELETE FROM mcp_audit WHERE created_at < ?').bind(cutoff).run();
}
