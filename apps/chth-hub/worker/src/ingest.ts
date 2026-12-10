// POST /ingest: signed events from CHTH products. Each source signs with its own secret
// (SOURCE_SECRETS), requests older than 5 minutes are refused, and a signature is accepted
// once, so a captured request can't be replayed.

import { verifySigned } from '../../kit/src/hub.js';
import type { Env } from './env';
import { sourceSecrets } from './env';
import { onEvents } from './alerts';
import { onCommandResult } from './commands';
import { onIdeaEvents } from './ideas';

export interface HubEvent { source: string; type: string; uid: string | null; at: number; data: Record<string, unknown> }

const MAX_EVENTS = 50;
const MAX_DATA = 4096;
const TYPE = /^[a-z][a-z0-9_.]{0,39}$/;
const UID = /^[0-9a-f]{8,64}$/;

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Turns a request body into clean events, or a reason it was refused. */
export function parseEvents(source: string, body: string, now = Date.now()): HubEvent[] | string {
  let parsed: unknown;
  try { parsed = JSON.parse(body); } catch { return 'body is not JSON'; }
  const list = (parsed as { events?: unknown })?.events;
  if (!Array.isArray(list) || list.length === 0) return 'events must be a non-empty array';
  if (list.length > MAX_EVENTS) return `at most ${MAX_EVENTS} events per request`;
  const nowS = Math.floor(now / 1000);
  const events: HubEvent[] = [];
  for (const raw of list as Record<string, unknown>[]) {
    if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string' || !TYPE.test(raw.type)) return 'every event needs a type like "start" or "order.created"';
    const data = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? (raw.data as Record<string, unknown>) : {};
    if (JSON.stringify(data).length > MAX_DATA) return 'event data is too large';
    const at = Number(raw.at);
    // Clock skew and short outages are fine; anything over a week off is the sender's clock.
    const when = Number.isFinite(at) && Math.abs(at - nowS) < 7 * 86400 ? Math.floor(at) : nowS;
    const uid = typeof raw.uid === 'string' && UID.test(raw.uid) ? raw.uid : null;
    events.push({ source, type: raw.type, uid, at: when, data });
  }
  return events;
}

export async function storeEvents(env: Env, events: HubEvent[]) {
  const stmts: D1PreparedStatement[] = [];
  for (const e of events) {
    stmts.push(env.DB.prepare('INSERT INTO events (source, type, uid, at, data) VALUES (?, ?, ?, ?, ?)')
      .bind(e.source, e.type, e.uid, e.at, JSON.stringify(e.data)));
    if (e.uid) {
      stmts.push(env.DB.prepare(`INSERT INTO users (source, uid, first_at, last_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (source, uid) DO UPDATE SET first_at = MIN(first_at, excluded.first_at), last_at = MAX(last_at, excluded.last_at)`)
        .bind(e.source, e.uid, e.at, e.at));
    }
  }
  await env.DB.batch(stmts);
}

export async function handleIngest(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  const length = Number(request.headers.get('Content-Length') ?? 0);
  if (length > 256 * 1024) return json({ ok: false, error: 'too large' }, 413);
  const secrets = sourceSecrets(env);
  const verified = await verifySigned(request, (source) => secrets[source] ?? null);
  if (!verified) return json({ ok: false, error: 'bad signature' }, 401);

  const fresh = await env.DB.prepare('INSERT OR IGNORE INTO seen (sig, at) VALUES (?, ?)')
    .bind(verified.signature, Math.floor(Date.now() / 1000)).run();
  if (!fresh.meta.changes) return json({ ok: false, error: 'replayed' }, 409);

  const events = parseEvents(verified.source, verified.body);
  if (typeof events === 'string') return json({ ok: false, error: events }, 400);
  // A command's result goes to the admin's chat. Only that it ran is kept: its details can name
  // players, and those never rest in the hub. An idea keeps only which issue it is.
  const results = events.filter((e) => e.type === 'admin.result');
  await storeEvents(env, events.map((e) => (e.type === 'admin.result'
    ? { ...e, data: { id: e.data.id, cmd: e.data.cmd, ok: e.data.ok } }
    : e.type === 'idea.new' ? { ...e, data: { repo: e.data.repo, number: e.data.number } } : e)));
  // Admin alerts (new orders, error spikes, failed deploys, ideas) go out after the response.
  ctx.waitUntil(Promise.all([onEvents(env, events), onIdeaEvents(env, events), ...results.map((e) => onCommandResult(env, e))])
    .catch((e) => console.error('alert failed', e)));
  return json({ ok: true, accepted: events.length });
}
