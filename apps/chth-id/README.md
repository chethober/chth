# CHTH ID (`id.chth.wtf`)

One login for chth.space (gym), chth.shop and CHTH cafés, and the one place that sends Telegram
notifications for them. Google and Telegram are equal ways in. Design:
`central-shared-login-design.md`; kit pieces (`.chth-auth*`, `kit/src/auth.js`,
`kit/src/auth-protocol.js`) live in `hub/kit`.

* Own Worker `chth-id` and own D1 `chth-id-db` (nothing here is shared with the hub's database).
* Accounts are `usr_<ulid>`. Sessions are the `__Host-chth_sso` cookie (30 days, sliding hourly;
  only a sha256 is stored).
* Sign in with **Telegram** is a bot approval, not the Login Widget: the site shows a QR and a
  3-character match code, the person taps ✅ Approve in `@chththcbot`.
* Sign in with **Google** is OIDC code + PKCE with a state bound to the browser.
* Products get an authorization code (PKCE, 120 s, single use). First-party products (`gym`,
  `shop`) redeem it with a signed `POST /internal/id/token`. Cafés (public clients) redeem it at
  `POST /oauth/token` for an Ed25519 `id_token` (JWKS at `/.well-known/jwks.json`) and an
  `optin_ticket`.
* Telegram is the notification channel. Logging in never turns anything on: promos, order
  updates and reminders are opt-in switches. The café phone share is on by default and only
  matters when the café asks for the `phone` scope.

## Routes

| | |
|---|---|
| Pages | `/authorize`, `/auth/*`, `/account`, `/link/*`, `/lang`, `/oauth/google/callback` |
| Café (CORS for the café's origin) | `/oauth/token`, `/api/cafe-optin`, `/api/cafe-optin/poll`, `/api/cafe-optout`, `/api/cafe-order-link`, `/api/cafe-notify` |
| First party (signed) | `/internal/id/token`, `/internal/id/notify`, `/internal/id/prefs`, `/internal/id/telegram-webapp` |
| Bot (signed) | `POST /internal/bot/<name>`: `start approve optin ord account phone sessions revoke revoke_all prefs pref.set mute_all reach ping` |
| Misc | `/health`, `/.well-known/jwks.json`, `/assets/brand.css`, `/chth-flags/*` |

Signed calls carry `X-Chth-Source`, `X-Chth-Timestamp`, `X-Chth-Signature`
(HMAC-SHA256 over `<ts>.<METHOD> <path>.<body>`, 5 minute window, a signature is accepted once).
`/internal/bot/*` accepts only source `chththcbot`; `/internal/id/*` only `gym`, `shop` and ids in
`FIRST_PARTY_CLIENTS`. The bot contract is `chththcbot/docs/id-interface.md` in chethober/bots.

## Secrets and variables

Set with `npx wrangler secret put <NAME> -c id/wrangler.jsonc` (never committed):

| Name | What | Where the value comes from |
|---|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth web client | Google Cloud Console (below) |
| `CHTHTHCBOT_TOKEN` | `@chththcbot` bot token | @BotFather |
| `ID_SIGNING_KEY` | private Ed25519 JWK for café `id_token`s | `node id/scripts/gen-signing-key.mjs` |
| `SOURCE_SECRET_CHTHTHCBOT` | signs bot -> id calls | the same value as `CHTHTHCBOT_ID_SECRET` in chethober/bots |
| `SOURCE_SECRET_SHOP`, `SOURCE_SECRET_GYM` | sign shop / gym -> id calls | the value those products hold |
| `SOURCE_SECRETS` | alternative: one JSON `{"chththcbot":"…","shop":"…","gym":"…"}` (a `SOURCE_SECRET_<ID>` wins) | |
| `ID_PREVIOUS_PUBLIC_KEYS` | optional, public JWKs of a retired signing key | rotation only |

Every source secret is at least 16 characters (`openssl rand -hex 32`). Variables in
`wrangler.jsonc`: `ID_ORIGIN` (`https://id.chth.wtf`) and the optional `FIRST_PARTY_CLIENTS`
(JSON) for more first-party clients.

Other places a value has to go:

* **chth-hub Worker**: `SOURCE_SECRET_CHTHTHCBOT` (= bots `CHTHTHCBOT_HUB_SECRET`) so the admin
  menu can talk to `@chththcbot`.
* **chethober/bots** repository secrets: `CHTHTHCBOT_ID_SECRET`, `CHTH_ID_URL`
  (`https://id.chth.wtf`).
* **Kit**: after generating the signing key, paste its public JWK into `CHTH_ID_PUBLIC_KEYS` in
  `kit/src/auth-protocol.js`, then `npm run sync` and open the sibling sync PRs. Until then it is
  empty and cafés cannot verify tokens.
* **GitHub repo** (for `.github/workflows/id.yml`): secrets `CLOUDFLARE_API_TOKEN`,
  `CLOUDFLARE_ACCOUNT_ID`; variable `CHTH_ID_DEPLOY=true` to deploy on pushes to `main`.

## One-time setup

1. `npx wrangler d1 create chth-id-db`, put the printed id in `id/wrangler.jsonc`
   (`database_id`), then `npm run id:db:init` (safe to re-run, only `IF NOT EXISTS`).
2. `chth.wtf` must be a Cloudflare zone in the same account; the custom domain `id.chth.wtf` is
   created by the first deploy.
3. Google Cloud Console: OAuth consent screen in production, a Web client with JavaScript origin
   `https://id.chth.wtf` and redirect URI `https://id.chth.wtf/oauth/google/callback`.
4. BotFather: `@chththcbot` -> `/setdomain` -> `https://id.chth.wtf` (needed for the Mini App
   `initData` check).
5. Set the secrets above, then `npm run id:deploy`.
6. In the hub, `idping` (🔗 Ping CHTH ID) confirms the bot reaches id; 🔔 sends you a test.

## Notes and limits

* Revoking a session in the bot or the account page ends the SSO session at id. Gym and shop
  keep their own product cookies until those expire.
* A `merge` deep link works from the bot, but the web pages start merges through `/link/merge`.
* `cafe_cloud:` clients are accepted as unverified; the "Verified café" badge is not wired yet.
* The `id_token` has `email` only when the café asked for the `email` scope and the account has
  a verified Google identity; `phone` only when asked, the share switch is on, and a number is
  set (`+98…` becomes `09…`).
* Notifications: promos at most 2 a week per café and person; guest `ord_` tokens at most 12
  messages; button URLs are limited to the grant's or product's origin; a blocked bot is
  remembered in `telegram_reach`.
