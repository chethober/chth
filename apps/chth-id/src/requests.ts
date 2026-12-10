// login_requests: every short-lived thing of the sign-in flows, in one table keyed by the id's prefix.

import type { Env } from './env';
import { nowS, parseJson, rand } from './util';

export type RequestKind = 'authorize' | 'oauth_code' | 'google_state' | 'bot_login' | 'link_provider' | 'merge_accounts' | 'cafe_optin';
const PREFIX: Record<RequestKind, string> = {
  authorize: 'req', oauth_code: 'cod', google_state: 'ggl', bot_login: 'lgn', link_provider: 'lnk', merge_accounts: 'lnk', cafe_optin: 'opt',
};

export interface LoginRequest {
  id: string; kind: RequestKind; client_id: string; redirect_uri: string | null; scopes_json: string | null; code_challenge: string | null;
  match_code: string | null; account_id: string | null; merge_from_account_id: string | null;
  status: 'pending' | 'approved' | 'denied' | 'needs_merge' | 'consumed'; meta_json: string | null; created_at: number; expires_at: number;
}

export const metaOf = <T = Record<string, any>>(r: LoginRequest | null | undefined): T => parseJson<T>(r?.meta_json, {} as T);

export async function createRequest(env: Env, kind: RequestKind, fields: {
  clientId: string; ttl: number; redirectUri?: string; scopes?: string[]; codeChallenge?: string; matchCode?: string;
  accountId?: string; mergeFrom?: string; meta?: Record<string, unknown>; status?: LoginRequest['status'];
}): Promise<string> {
  const id = `${PREFIX[kind]}_${rand(18)}`;
  const now = nowS();
  await env.DB.prepare(`INSERT INTO login_requests (id, kind, client_id, redirect_uri, scopes_json, code_challenge, match_code, account_id, merge_from_account_id, status, meta_json, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(id, kind, fields.clientId, fields.redirectUri ?? null, fields.scopes ? JSON.stringify(fields.scopes) : null, fields.codeChallenge ?? null, fields.matchCode ?? null,
      fields.accountId ?? null, fields.mergeFrom ?? null, fields.status ?? 'pending', fields.meta ? JSON.stringify(fields.meta) : null, now, now + fields.ttl).run();
  return id;
}

export async function getRequest(env: Env, id: string | null | undefined, kinds: RequestKind[]): Promise<LoginRequest | null> {
  if (!id || !/^[a-z]{3}_[A-Za-z0-9_-]{10,64}$/.test(id)) return null;
  const row = await env.DB.prepare('SELECT * FROM login_requests WHERE id = ? AND expires_at > ?').bind(id, nowS()).first<LoginRequest>();
  return row && kinds.includes(row.kind) ? row : null;
}

export async function patchRequest(env: Env, id: string, patch: { status?: LoginRequest['status']; accountId?: string | null; mergeFrom?: string | null; meta?: Record<string, unknown> }) {
  const sets: string[] = [];
  const args: unknown[] = [];
  if (patch.status) { sets.push('status = ?'); args.push(patch.status); }
  if (patch.accountId !== undefined) { sets.push('account_id = ?'); args.push(patch.accountId); }
  if (patch.mergeFrom !== undefined) { sets.push('merge_from_account_id = ?'); args.push(patch.mergeFrom); }
  if (patch.meta) { sets.push('meta_json = ?'); args.push(JSON.stringify(patch.meta)); }
  if (!sets.length) return;
  await env.DB.prepare(`UPDATE login_requests SET ${sets.join(', ')} WHERE id = ?`).bind(...args, id).run();
}

/** Takes a request exactly once: the first caller gets the row, every later one gets null. */
export async function takeRequest(env: Env, id: string, kind: RequestKind, from: LoginRequest['status'] = 'pending'): Promise<LoginRequest | null> {
  return env.DB.prepare(`UPDATE login_requests SET status = 'consumed' WHERE id = ? AND kind = ? AND status = ? AND expires_at > ? RETURNING *`)
    .bind(id, kind, from, nowS()).first<LoginRequest>();
}
