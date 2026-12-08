import {
  CALLBACK_PATH,
  ID_ORIGIN,
  authorizeUrl,
  exchangeCafeCode,
  exchangeFirstPartyCode,
  pkcePair,
  randomToken,
  type IdAccount,
} from '@chth/kit/auth-protocol';
import { signedHeaders, verifySigned } from '@chth/kit/hub';
import { JwksCache } from './jwks.ts';
import { verifyEdDsaJwt } from './jwt.ts';

export { signedHeaders, signedHeaders as signHeaders, verifySigned, CALLBACK_PATH, randomToken };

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
        authorizeUrl({
          idOrigin,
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

    exchange(params: { code: string; codeVerifier: string; redirectUri: string }): Promise<IdAccount> {
      return exchangeFirstPartyCode({
        idOrigin,
        source,
        secret: config.secret,
        clientId: config.clientId,
        code: params.code,
        codeVerifier: params.codeVerifier,
        redirectUri: params.redirectUri,
        fetch: config.fetch,
      });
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
      const url = authorizeUrl({
        idOrigin,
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
      const tokenRes = await exchangeCafeCode({
        idOrigin,
        clientId: config.clientId,
        code: params.code,
        codeVerifier: params.codeVerifier,
        redirectUri: params.redirectUri,
        fetch: config.fetch,
      });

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
