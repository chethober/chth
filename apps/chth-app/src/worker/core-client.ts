import { signHeaders } from '@chth/auth-sdk';
import { platformOrigins } from '@chth/types';

export interface CoreClientEnv {
  ID?: Fetcher;
  CHTH_ID_ORIGIN?: string;
  SOURCE_SECRET_APP?: string;
}

export async function callCoreInternal<T = Record<string, any>>(
  env: CoreClientEnv,
  path: string,
  payload: Record<string, unknown>,
): Promise<{ status: number; data: T }> {
  const origin = (env.CHTH_ID_ORIGIN || platformOrigins().id).replace(/\/$/, '');
  const url = `${origin}${path}`;
  const body = JSON.stringify(payload);
  const headers = await signHeaders({
    source: 'app',
    secret: env.SOURCE_SECRET_APP || 'dev-app-secret-123456',
    url,
    body,
  });

  try {
    const res = env.ID
      ? await env.ID.fetch(new Request(url, { method: 'POST', headers, body }))
      : await fetch(url, { method: 'POST', headers, body });

    const data = (await res.json().catch(() => ({}))) as T;
    return { status: res.status, data };
  } catch {
    return { status: 502, data: {} as T };
  }
}
