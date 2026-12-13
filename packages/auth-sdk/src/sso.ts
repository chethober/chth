import {
  CALLBACK_PATH,
  ID_ORIGIN,
  pkcePair,
  randomToken,
  type IdAccount,
} from '@chth/kit/auth-protocol';
import { signedHeaders, verifySigned } from '@chth/kit/hub';
import { JwksCache } from './jwks.ts';
import { verifyEdDsaJwt } from './jwt.ts';

export { signedHeaders, signedHeaders as signHeaders, verifySigned, CALLBACK_PATH, randomToken };

/**
 * Join a path onto an identity base. `new URL('/authorize', 'https://chth.app/id')` would drop
 * `/id`, so the base is concatenated. The frozen kit's authorizeUrl still has that bug; this
 * helper is what platform apps use until #6 rebuilds the kit.
 */
export function joinIdentityUrl(base: string, path: string): string {
  const root = base.replace(/\/$/, '');
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${root}${suffix}`;
}

function authorizeLocation(idOrigin: string, params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  scope: string[];
  locale?: string;
  nonce?: string;
}): string {
  const u = new URL(joinIdentityUrl(idOrigin, '/authorize'));
  u.searchParams.set('client_id', params.clientId);
  u.searchParams.set('redirect_uri', params.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('state', params.state);
  u.searchParams.set('code_challenge', params.codeChallenge);
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('scope', params.scope.join(' '));
  if (params.locale) u.searchParams.set('ui_locales', params.locale);
  if (params.nonce) u.searchParams.set('nonce', params.nonce);
  return u.toString();
}

async function readIdJson<T>(res: Response): Promise<T> {
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw Object.assign(new Error(body.error ?? `chth-id ${res.status}`), { status: res.status, body });
  }
  return body as T;
}

export interface SsoStartResult {
  authorizeUrl: string;
  state: string;
  verifier: string;
  nonce: string;
}

export function createFirstPartySso(config: {
  clientId: string;
  source?: string;
  secret: string;
  idOrigin?: string;
  fetch?: typeof fetch;
}) {
  const idOrigin = (config.idOrigin || ID_ORIGIN).replace(/\/$/, '');
  const source = config.source || config.clientId;

  return {
    async start(redirectUri: string, opts: { locale?: string; scope?: string[]; prompt?: string } = {}): Promise<SsoStartResult> {
      const { verifier, challenge } = await pkcePair();
      const state = randomToken(24);
      const nonce = randomToken(16);
      const u = new URL(
        authorizeLocation(idOrigin, {
          clientId: config.clientId,
          redirectUri,
          state,
          codeChallenge: challenge,
          scope: opts.scope ?? ['profile', 'email'],
          locale: opts.locale,
          nonce,
        }),
      );
      if (opts.prompt) u.searchParams.set('prompt', opts.prompt);
      return { authorizeUrl: u.toString(), state, verifier, nonce };
    },

    async exchange(params: { code: string; codeVerifier: string; redirectUri: string }): Promise<IdAccount> {
      const url = joinIdentityUrl(idOrigin, '/internal/id/token');
      const body = JSON.stringify({
        client_id: config.clientId,
        code: params.code,
        code_verifier: params.codeVerifier,
        redirect_uri: params.redirectUri,
      });
      const headers = await signedHeaders({ source, secret: config.secret, url, body });
      const fetchFn = config.fetch ?? fetch;
      return readIdJson<IdAccount>(await fetchFn(url, { method: 'POST', headers, body }));
    },
  };
}

export function createTenantSso(config: {
  clientId: string;
  idOrigin?: string;
  jwksCache?: JwksCache;
  fetch?: typeof fetch;
}) {
  const idOrigin = (config.idOrigin || ID_ORIGIN).replace(/\/$/, '');
  const jwks = config.jwksCache ?? new JwksCache({ jwksUrl: `${idOrigin}/.well-known/jwks.json`, fetchFn: config.fetch });

  return {
    async start(redirectUri: string, opts: { locale?: string; scope?: string[] } = {}): Promise<SsoStartResult> {
      const { verifier, challenge } = await pkcePair();
      const state = randomToken(24);
      const nonce = randomToken(16);
      const url = authorizeLocation(idOrigin, {
        clientId: config.clientId,
        redirectUri,
        state,
        codeChallenge: challenge,
        scope: opts.scope ?? ['profile', 'email'],
        locale: opts.locale,
        nonce,
      });
      return { authorizeUrl: url, state, verifier, nonce };
    },

    async exchangeAndVerify(params: {
      code: string;
      codeVerifier: string;
      redirectUri: string;
      audience: string;
      nonce?: string;
    }) {
      const tokenUrl = joinIdentityUrl(idOrigin, '/oauth/token');
      const tokenBody = JSON.stringify({
        grant_type: 'authorization_code',
        client_id: config.clientId,
        code: params.code,
        code_verifier: params.codeVerifier,
        redirect_uri: params.redirectUri,
      });
      const fetchFn = config.fetch ?? fetch;
      const tokenRes = await readIdJson<{ id_token: string; expires_in: number; optin_ticket?: string }>(
        await fetchFn(tokenUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: tokenBody }),
      );

      let keys = jwks.getPinnedKeys();
      let verified = await verifyEdDsaJwt(tokenRes.id_token, {
        keys,
        issuer: idOrigin,
        audience: params.audience,
        nonce: params.nonce,
      });
      if (!verified.ok && verified.error === 'signature') {
        keys = await jwks.getKeys(true);
        verified = await verifyEdDsaJwt(tokenRes.id_token, {
          keys,
          issuer: idOrigin,
          audience: params.audience,
          nonce: params.nonce,
        });
      }
      if (!verified.ok) {
        throw new Error(`CHTH SSO token verification failed: ${verified.error}`);
      }
      return {
        claims: verified.claims,
        optinTicket: tokenRes.optin_ticket,
        expiresIn: tokenRes.expires_in,
      };
    },
  };
}
