// The MCP endpoint (POST /mcp): Streamable HTTP transport, stateless, answering each JSON-RPC
// message with a plain application/json response. Callers authenticate with a grant token
// (Authorization: Bearer chgym_...), made by a signed-in person in the app. Tool calls run as that
// person through the app's own routes (see tools.ts), are logged by name and outcome, and are rate
// limited per grant.

import type { Context } from 'hono';
import type { Env } from '../types';
import { GrantStore, RATE_LIMIT_CALLS, RATE_LIMIT_WRITES, RATE_WINDOW_SECONDS, type Grant } from './grants';
import { validate } from './schema';
import { TOOLS, TOOLS_BY_NAME, type Call } from './tools';

export const SERVER_INFO = { name: 'chth-gym', title: 'CHTH Gym', version: '1.0.0' };
export const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_BODY_BYTES = 256 * 1024;

const INSTRUCTIONS =
  'CHTH Gym is a workout tracker. These tools read and change the signed-in person\'s own gym account: profile and goals, workouts and history, saved routines, the weekly plan, daily check-ins and reminders. ' +
  'Look up exercise ids with search_exercises before logging sets or building routines. Weights are in kilograms. ' +
  'Tools that change data (log_workout, log_set, update_profile, ...) act on the real account: only use them when the person asked, and read first before replacing a routine or the weekly plan. ' +
  'Some stored texts and messages are in Persian.';

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };

const ERR = { parse: -32700, invalidRequest: -32600, notFound: -32601, invalidParams: -32602, internal: -32603 };
const rpcError = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const rpcResult = (id: Rpc['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result });
const toolText = (data: unknown, isError = false) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data) }], ...(isError ? { isError: true } : {}) });

/** Makes a request to this same app as `userId`; see delegateSession in auth/session.ts. */
export type Dispatch = (userId: string, method: string, path: string, body?: unknown) => Promise<{ status: number; body: any }>;

function toolDescriptor(tool: (typeof TOOLS)[number]) {
  return {
    name: tool.name,
    title: tool.title,
    description: tool.write ? `[Changes data] ${tool.description}` : tool.description,
    inputSchema: tool.inputSchema,
    annotations: {
      title: tool.title,
      readOnlyHint: !tool.write,
      ...(tool.write ? { destructiveHint: !!tool.destructive, idempotentHint: !!tool.idempotent } : {}),
      openWorldHint: false,
    },
  };
}

type ToolCallOutcome = { error: readonly [number, string]; result?: undefined } | { result: unknown; error?: undefined };

async function callTool(store: GrantStore, grant: Grant, dispatch: Dispatch, params: any): Promise<ToolCallOutcome> {
  const tool = typeof params?.name === 'string' ? TOOLS_BY_NAME.get(params.name) : undefined;
  if (!tool) return { error: [ERR.invalidParams, `Unknown tool: ${String(params?.name).slice(0, 60)}`] as const };

  const args = params.arguments ?? {};
  const problem = validate(tool.inputSchema, args);
  if (problem) return { result: toolText(`Invalid arguments for ${tool.name}: ${problem}`, true) };

  if (tool.write && grant.access !== 'write') {
    await store.audit(grant, { tool: tool.name, write: true, ok: false, error: 'read_only_grant', ms: 0 });
    return { result: toolText('This grant is read-only, so it cannot change data. Create a read and write grant in CHTH Gym (Profile, Connect an agent) to use this tool.', true) };
  }

  const recent = await store.recentCalls(grant.id);
  if (recent.calls >= RATE_LIMIT_CALLS || (tool.write && recent.writes >= RATE_LIMIT_WRITES)) {
    const wait = Math.max(1, Math.ceil(((recent.oldest ?? Date.now()) + RATE_WINDOW_SECONDS * 1000 - Date.now()) / 1000));
    return { result: toolText(`Rate limit reached (${RATE_LIMIT_CALLS} tool calls and ${RATE_LIMIT_WRITES} changes per minute per grant). Try again in about ${wait} seconds.`, true) };
  }

  const call: Call = (method, path, body) => dispatch(grant.user_id, method, path, body);
  const started = Date.now();
  let outcome: { ok: boolean; data: unknown };
  try {
    outcome = await tool.run(args, call);
  } catch (err) {
    console.error('MCP tool failed:', tool.name, (err as Error)?.message);
    outcome = { ok: false, data: { error: 'The gym could not complete this request. Try again.' } };
  }
  const error = outcome.ok ? undefined : `status_${(outcome.data as any)?.status ?? 'failed'}`;
  try {
    await store.audit(grant, { tool: tool.name, write: tool.write, ok: outcome.ok, error, ms: Date.now() - started });
  } catch (err) {
    console.error('MCP audit failed:', (err as Error)?.message);
  }
  return { result: toolText(outcome.data, !outcome.ok) };
}

async function handleMessage(store: GrantStore, grant: Grant, dispatch: Dispatch, msg: Rpc) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return rpcError(null, ERR.invalidRequest, 'Invalid JSON-RPC request');
  if (msg.method === undefined && ('result' in msg || 'error' in msg)) return null; // a client's reply to us; we never send requests
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return rpcError(msg.id, ERR.invalidRequest, 'Invalid JSON-RPC request');
  const isNotification = msg.id === undefined || msg.id === null;
  if (isNotification) return null;

  switch (msg.method) {
    case 'initialize': {
      const wanted = msg.params?.protocolVersion;
      return rpcResult(msg.id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(wanted) ? wanted : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(msg.id, {});
    case 'tools/list':
      return rpcResult(msg.id, { tools: TOOLS.filter((t) => grant.access === 'write' || !t.write).map(toolDescriptor) });
    case 'tools/call': {
      const out = await callTool(store, grant, dispatch, msg.params);
      return out.error ? rpcError(msg.id, out.error[0], out.error[1]) : rpcResult(msg.id, out.result);
    }
    default:
      return rpcError(msg.id, ERR.notFound, `Method not found: ${msg.method.slice(0, 60)}`);
  }
}

const unauthorized = (c: Context, message: string) => {
  c.header('WWW-Authenticate', 'Bearer realm="chth-gym-mcp", error="invalid_token"');
  c.header('Cache-Control', 'no-store');
  return c.json(rpcError(null, ERR.invalidRequest, message), 401);
};

export async function handleMcp(c: Context<{ Bindings: Env; Variables: any }>, dispatch: Dispatch): Promise<Response> {
  c.header('Cache-Control', 'no-store');
  const bearer = /^Bearer\s+(\S+)$/i.exec(c.req.header('Authorization') ?? '')?.[1];
  if (!bearer) return unauthorized(c, 'Missing grant. Send Authorization: Bearer <token>; create a token in CHTH Gym under Profile, Connect an agent.');

  const store = new GrantStore(c.env.DB);
  const grant = await store.authenticate(bearer);
  if (!grant) return unauthorized(c, 'This grant is invalid, expired or revoked. Create a new one in CHTH Gym.');

  const length = Number(c.req.header('Content-Length') ?? 0);
  if (length > MAX_BODY_BYTES) return c.json(rpcError(null, ERR.invalidRequest, 'Request too large'), 413);
  let payload: unknown;
  try {
    const text = await c.req.text();
    if (text.length > MAX_BODY_BYTES) return c.json(rpcError(null, ERR.invalidRequest, 'Request too large'), 413);
    payload = JSON.parse(text);
  } catch {
    return c.json(rpcError(null, ERR.parse, 'Parse error'), 400);
  }

  const batch = Array.isArray(payload);
  const messages = (batch ? payload : [payload]) as Rpc[];
  if (messages.length === 0 || messages.length > 20) return c.json(rpcError(null, ERR.invalidRequest, 'Send between 1 and 20 messages'), 400);

  const replies = [];
  for (const msg of messages) {
    const reply = await handleMessage(store, grant, dispatch, msg);
    if (reply) replies.push(reply);
  }
  if (messages.some((m) => m?.method === 'initialize') && !messages.some((m) => m?.method === 'tools/call')) {
    try { await store.touch(grant.id); } catch { /* last-used is informational */ }
  }
  if (replies.length === 0) return c.body(null, 202);
  return c.json(batch ? replies : replies[0]);
}
