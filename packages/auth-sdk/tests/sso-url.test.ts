import test from 'node:test';
import assert from 'node:assert/strict';
import { createFirstPartySso, createTenantSso, joinIdentityUrl } from '../src/sso.ts';

test('identity URLs keep a /id base path', async () => {
  assert.equal(joinIdentityUrl('https://chth.app/id', '/authorize'), 'https://chth.app/id/authorize');
  assert.equal(joinIdentityUrl('https://chth.app/id/', '/.well-known/jwks.json'), 'https://chth.app/id/.well-known/jwks.json');
  assert.equal(joinIdentityUrl('https://id.chth.me', '/oauth/token'), 'https://id.chth.me/oauth/token');

  const tenant = await createTenantSso({ clientId: 'cafe_origin:https://beans.chth.app', idOrigin: 'https://chth.app/id' }).start(
    'https://beans.chth.app/api/auth/chth/callback',
  );
  const url = new URL(tenant.authorizeUrl);
  assert.equal(`${url.origin}${url.pathname}`, 'https://chth.app/id/authorize');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://beans.chth.app/api/auth/chth/callback');

  const seen: string[] = [];
  const first = createFirstPartySso({
    clientId: 'app',
    secret: 's'.repeat(32),
    idOrigin: 'https://chth.app/id',
    fetch: async (input) => {
      seen.push(String(input));
      return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
    },
  });
  await assert.rejects(() => first.exchange({ code: 'cod_x', codeVerifier: 'v', redirectUri: 'https://chth.app/api/auth/chth/callback' }));
  assert.equal(seen[0], 'https://chth.app/id/internal/id/token');
});
