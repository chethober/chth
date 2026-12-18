// Prints a fresh Ed25519 signing key for café id_tokens.
//   node id/scripts/gen-signing-key.mjs
// Put the private JWK (first block) in the Worker secret ID_SIGNING_KEY; the second block is the public
// JWK to pin in packages/ui/src/kit/auth-protocol.js (CHTH_ID_PUBLIC_KEYS) so verifiers skip a fetch.
import { webcrypto as crypto } from 'node:crypto';

const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
const kid = `chth-id-${new Date().toISOString().slice(0, 10)}`;
const privateJwk = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, d: jwk.d, kid };
const publicJwk = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, kid };
console.log(`# ID_SIGNING_KEY (secret: npx wrangler secret put ID_SIGNING_KEY -c id/wrangler.jsonc)\n${JSON.stringify(privateJwk)}\n`);
console.log(`# Public key (pin in CHTH_ID_PUBLIC_KEYS, packages/ui/src/kit/auth-protocol.js)\n${JSON.stringify(publicJwk)}`);
