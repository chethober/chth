<div align="center">

<img src="public/favicon.svg" alt="CHTH Cafe logo" width="72" height="72">

# CHTH Cafe

**Café management: a public menu with ordering, a staff panel for the day, and an admin workspace for the books.**

Built with React, TypeScript and Tailwind CSS, served by Hono on Cloudflare Workers, D1 and KV.

[![CI](https://github.com/chethober/chth.cafe/actions/workflows/ci.yml/badge.svg)](https://github.com/chethober/chth.cafe/actions/workflows/ci.yml)
[![Release](https://github.com/chethober/chth.cafe/actions/workflows/release.yml/badge.svg)](https://github.com/chethober/chth.cafe/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-f5b83d.svg)](LICENSE)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)
![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Languages](https://img.shields.io/badge/i18n-en%20·%20fa%20·%20ar%20·%20ru%20·%20es-6b819e)

[Café Cloud](https://chth.cafe) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [Deploy](#deploy) · [Contributing](CONTRIBUTING.md)

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/chethober/chth.cafe)

<img src="docs/screenshots/panel.png" alt="Daily panel live order board" width="100%">

</div>

---

## Features

| | |
|---|---|
| ☕ **Public menu** | Categories, search, filters, favourites, "Spin for me", happy-hour prices, pickup times, ordering and order tracking with a printable receipt, opening hours and events |
| 📋 **Daily panel** | A live order board (waiting, preparing, ready), a full-screen kitchen display, new orders at the till with options, tips and club rewards, the checklist, the customer club and clock in/out |
| 📈 **Finances** | Revenue, expenses, wages and margin, payment mix, tips, best sellers, waste and shrinkage, and closing the day |
| 🍰 **Menu and stock** | Items in your own order with options that change price and recipe, promotions, cost, margin and availability, names in every language, and private categories only staff see; raw materials with recipes, automatic deduction, suppliers, purchase orders and low-stock alerts |
| 🎟️ **Customer club** | Stamp cards and points, earned on completed orders and spent at the till |
| 👥 **Staff and shifts** | Team rates, clocked shifts and wages |
| 🤖 **Telegram bot** | Sales, shift, checklist and low-stock alerts, plus commands to run the café from the chat |
| ☁️ **One-click deploys** | CHTH Café Cloud deploys and updates a café in the owner's own Cloudflare account |
| 🌍 **Five languages** | Menu, admin and panel in English, Persian, Arabic, Russian and Spanish, right-to-left where needed |
| 🧩 **Part of CHTH** | The shared CHTH brand kit and "Part of CHTH" footer |

## Screenshots

Screenshots use the demo menu from `schema.sql` with two weeks of sample orders, shown as a café that hasn't uploaded photos yet.

<table>
  <tr>
    <td width="72%"><img src="docs/screenshots/menu.png" alt="Public menu on desktop"></td>
    <td width="28%"><img src="docs/screenshots/menu-mobile.png" alt="Public menu on mobile"></td>
  </tr>
  <tr>
    <td colspan="2"><sub><b>Public menu</b>: what guests see on the café's own domain, on desktop and phone</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/panel-pos.png" alt="Panel new order screen"><br><sub><b>Panel, new order</b>: take orders at the till by category</sub></td>
    <td width="50%"><img src="docs/screenshots/admin-financials.png" alt="Admin finances"><br><sub><b>Admin, finances</b>: revenue, expenses, profit and payment mix</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-menu.png" alt="Admin menu editor"><br><sub><b>Admin, menu</b>: cost, margin and availability per item</sub></td>
    <td width="50%"><img src="docs/screenshots/admin-stock.png" alt="Admin stock"><br><sub><b>Admin, stock</b>: raw materials with low-stock alerts</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-staff.png" alt="Admin staff and shifts"><br><sub><b>Admin, staff and shifts</b>: who's on shift, hours and wages</sub></td>
    <td width="50%"><img src="docs/screenshots/cloud-landing.png" alt="CHTH Café Cloud landing page"><br><sub><b>Café Cloud</b>: sign in with Cloudflare and deploy in one click</sub></td>
  </tr>
</table>

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | Cloudflare Workers |
| Backend | Hono, Drizzle ORM |
| Database | Cloudflare D1 (SQLite) |
| Cache and state | Cloudflare KV |
| Frontend | React 18, Vite, Tailwind CSS 4, Lucide |
| Control plane | A separate Worker in [`control-plane/`](control-plane/README.md) |

## Quick start

**Requirements:** Node.js 22+ and npm.

```bash
git clone https://github.com/chethober/chth.cafe.git
cd chth.cafe
npm install
npm run db:seed
npm start
```

`npm start` (or `npm run dev`) generates fresh random admin and panel passwords on every startup and prints both to stdout. It also rotates `SESSION_SECRET`, invalidating previous sessions and order tracking tokens. Credentials are saved in the Git-ignored `.dev.vars` with owner-only permissions; other local bindings are preserved.

Database seed staff credentials are random and demo staff PINs are unset; set staff PINs in the admin workspace before using clock actions.

| App | URL |
|---|---|
| Menu | http://localhost:3000 |
| Admin | http://admin.localhost:3000 or http://localhost:3000/admin |
| Daily panel | http://panel.localhost:3000 or http://localhost:3000/panel |

Vite runs on port 3000 and proxies `/api` to the local Worker on port 8787. The startup scripts enable `CAFE_DEV_PROXY` locally to preserve the staff subdomain through Wrangler; do not enable this binding in deployment. Staff apps use their subdomains; because `wrangler.jsonc` sets `CAFE_WORKSPACE_PATHS`, they also open at `/admin` and `/panel`, as on workers.dev.

| Command | Purpose |
|---|---|
| `npm start` / `npm run dev` | Generate passwords and start the UI and Worker together |
| `npm run dev:ui` | Start only Vite |
| `npm run dev:worker` | Start only the local Worker (build first) |
| `npm run db:seed` | Initialize the local database from `schema.sql` |
| `npm run db:migrate:local` | Apply `backup.sql` to the local database |
| `npm test` | Run Worker/D1 integration, setup, control plane and release tests |
| `npm run check` | Check TypeScript types |
| `npm run build` | Check types and build production assets |
| `npm run release` | Build and package a versioned release for the control plane in `release/` |
| `npm run deploy:control-plane` | Package a release and deploy the control plane |

## Staff apps and access

Admin and panel use separate passwords and sessions. Admin manages finances, menu, inventory, staff and settings. Panel manages daily orders, menu availability, tasks and clock actions; its API access cannot change admin settings or financial and staff records. Set `PANEL_PASSWORD` separately from `ADMIN_PASSWORD`.

## Deploy

There are three ways to put a café online. Each café gets its own Worker, D1 database and KV namespace.

### One click from CHTH Café Cloud

The control plane in [`control-plane/`](control-plane/README.md) lets owners sign in with their own Cloudflare account (with Cloudflare's consent screen or an API token), with no separate account to create, and deploy or update a café with one click. The café runs in the owner's account; the control plane never sees its passwords.

### Deploy button

Use the button above to start the [Cloudflare deployment flow](https://developers.cloudflare.com/workers/platform/deploy-buttons/). Use `npm run deploy` as the deploy command, and enter any long random value for `SETUP_TOKEN` when asked. Wrangler creates the database and namespace, and the Worker creates its tables on first use. Then open `https://<worker>.<subdomain>.workers.dev/admin`, enter the setup code, and choose the admin and panel passwords.

### From the CLI

```bash
npx wrangler login
npx wrangler secret put SETUP_TOKEN
npm run deploy
```

`wrangler.jsonc` serves the café on workers.dev, with the admin at `/admin` and the panel at `/panel` (`CAFE_WORKSPACE_PATHS`). To use your own domain, add custom domain routes for the main domain and its `admin` and `panel` subdomains, and remove `CAFE_WORKSPACE_PATHS` so the staff apps stay on their subdomains. Keep that configuration in a Git-ignored `wrangler.production.jsonc` and deploy with `npx wrangler deploy -c wrangler.production.jsonc`.

To start with the demo menu instead of an empty café, run `npm run db:seed:remote` before the first visit.

## Configuration

Passwords chosen at setup can be changed later in **Settings → Sign-in**. Set the café timezone and opening hours in Settings before accepting orders.

| Variable | Description |
|---|---|
| `SETUP_TOKEN` | One-time code for choosing the admin and panel passwords on the first visit to `/admin` (secret) |
| `ADMIN_PASSWORD`, `PANEL_PASSWORD` | Optional fixed passwords instead of setup; the admin cannot change them then (secrets) |
| `SESSION_SECRET` | Optional; without it the Worker generates one and keeps it in D1 (secret) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Optional Telegram notifications, also settable in **Settings → Notifications** |
| `CHTH_LOGIN` | Set to `off` to hide customer sign-in on the public menu (on by default) |
| `CAFE_MCP` | Set to `off` to disable the customer AI-agent (MCP) endpoint (on whenever customer sign-in is on) |
| `CHTH_ID_ORIGIN`, `CHTH_ID_PUBLIC_KEYS` | Optional: another CHTH ID origin, and a JSON array of its public JWKs (defaults to `https://id.chth.wtf` and the key pinned in the CHTH kit) |

See [`.dev.vars.example`](.dev.vars.example) for local values.

## Customer sign-in with CHTH ID

Guests can order without an account. A customer who signs in on the public menu (the round account button beside the language picker) does so through `id.chth.wtf` with Google or Telegram, with nothing to set up: the café is a public client of that service and no secret is stored. Signing in links their orders to the club balance (staff see the member with a CHTH ID tag; a member without a phone number is allowed), and lets them switch on Telegram updates for order status and, at most twice a week, offers. Messages come from `@chththcbot`, never a café-specific bot, and only after the customer opts in. A guest can also follow a single order in `@chththcbot` from the receipt. Staff can send a running promotion to opted-in subscribers from **Promotions**. The control plane keeps Cloudflare sign-in only; this is for each café's own customers.

## AI agents (MCP)

Signed-in customers can connect their own AI agent (Cursor or any MCP client that supports Streamable HTTP) to their café account. Every café serves its own endpoint at its public origin:

```
https://<your-café-origin>/mcp
```

It is stateless JSON-RPC over `POST`. The `admin.` and `panel.` hosts do not serve it, and it is off when `CHTH_LOGIN=off` or `CAFE_MCP=off`.

**Connect.** Sign in on the café's public menu, open the account button, and under **AI agents** create an access token: pick a name, **Read only** or **Read and place orders**, and how long it lasts (1 to 365 days, up to 10 active). The token (`cmcp_…`) is shown once. Remove it from the same place at any time. Then add the café to Cursor's `.cursor/mcp.json` (or `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "my-cafe": {
      "url": "https://<your-café-origin>/mcp",
      "headers": { "Authorization": "Bearer ${env:CAFE_MCP_TOKEN}" }
    }
  }
}
```

Keep the token in the `CAFE_MCP_TOKEN` environment variable, or paste it in place of `${env:CAFE_MCP_TOKEN}`.

**Tools.**

| Tool | Access | What it does |
|---|---|---|
| `get_cafe_info` | read | Café name, currency, tax, hours, whether it is open, pickup times, offers |
| `get_menu` | read | Public menu with prices and options; optional `query`, `category`, `includeUnavailable` |
| `get_profile` | read | The customer's name, club balance and Telegram settings |
| `list_orders` | read | The customer's own orders, newest first |
| `get_order` | read | One of the customer's own orders by id or number |
| `place_order` | read and place orders | Places an order, paid at the café |

**How it stays safe.** The token is bound to one customer and one café origin, is stored only as a SHA-256 hash, expires, and works only on `/mcp` (it is not a sign-in for the rest of the site). A tool runs the café's own public routes on the customer's behalf, so opening hours, stock, option rules, prices, promotions, private categories and pickup slots are enforced exactly as on the menu, and nothing reaches staff routes. `place_order` takes an `idempotencyKey` so a retry never double-orders. Limits: 60 requests a minute per token, 10 order attempts an hour per customer, and failed sign-ins are limited per IP. The app has no customer-side cancel or edit of orders (only staff can), so there are no such tools.

**Per café.** Each café has its own database, so a token works only on the café and origin where it was created. A café reached on a custom domain and on `workers.dev` has two origins; create a token on the one the agent will use.

**Deploying.** There are no new secrets. The two new tables (`customer_mcp_grants`, `mcp_rate_limits`) are created on first use, and `migrations/0012_customer_mcp.sql` and `schema.sql` carry the same definitions for those who run migrations.

## Telegram bot

Add a bot token and chat ID in **Settings → Notifications** (or set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`) to receive sales, shift, checklist and low-stock alerts. Pending orders arrive with buttons to start, finish or cancel them.

To manage the café from the chat, deploy over HTTPS and press **Connect bot commands**. That registers `/telegram/webhook` with Telegram, protected by a secret derived from `SESSION_SECRET`. Only the configured chat can use the commands; any other chat can only send `/chatid` to find its ID.

| Command | What it does |
|---|---|
| `/today` | Revenue, expenses, payment mix and top sellers so far |
| `/orders` | Open orders, with a button to move each one along |
| `/stock`, `/stock all` | Ingredients at or below their reorder level, or everything |
| `/restock milk 12` | Record a purchase in the ingredient's own unit |
| `/reorder` | What to order, grouped by supplier, with a button to draft the purchase orders |
| `/menu latte`, `/soldout` | Mark menu items sold out or back on |
| `/staff` | Who is clocked in, and for how long |
| `/tasks` | Open checklist tasks; tap to complete |
| `/expense 250 milk` | Log a cash expense for today |
| `/week`, `/report [YYYY-MM-DD]` | Last 7 days, or a full daily report (yesterday by default) |
| `/status`, `/alerts` | Open or closed now; turn each alert on or off |

Customers who open their receipt on the order page can press **Get it on Telegram**: the link starts the bot with a signed payload, and the bot replies with the receipt in that private chat.

The cron runs hourly. After midnight café time it sends yesterday's report, and from 09:00 it sends a low-stock check. Each runs once a day, tracked in KV.

## Languages

The whole café comes in English, Persian, Arabic, Russian and Spanish, with right-to-left layout
for Persian and Arabic: what customers see (the menu, ordering, order tracking, events and opening
hours), the admin and daily panel, and the chth.cafe landing page. Guests pick a language from the
menu's language picker or the footer, staff from the sidebar or the sign-in screen; otherwise it
follows `?lang=`, the `chth_lang` cookie shared by CHTH sites, or the browser.

Strings are keyed by their English text, so a missing translation shows English:
`src/i18n/public.ts` for customers, `src/i18n/staff.ts` for the admin and panel (loaded only when a
workspace opens, so customers never download it), and `control-plane/src/i18n.ts` for the landing
page. In code, wrap text in `tr('Saved {count} items', { count })` from `src/i18n`; dates and times
follow the chosen language. Layout uses logical CSS properties (`margin-inline-start`, `inset-inline-end`,
`text-align: start`), so new styles mirror on their own. Categories and menu items can carry their own name
(and an item its description) in each language, under **Other languages** in the menu editor;
guests see them in their language and the café's own text otherwise, and orders keep the café's
name. Other text the café enters is shown as written, laid out in its own direction. The Telegram bot and server error
messages are English.

## CHTH kit and hub

`src/chth-kit/` is generated from the shared CHTH kit: don't edit it here. It holds the brand
tokens, logo, languages and product links, the CHTH footer (under the public menu without CHTH's
privacy and terms, since the menu is the café's), and the CHTH shell (`shell.js`): the theme toggle
(the saved `chth_theme`, used by the menu and the dashboards), toasts, and for chth.cafe's own
pages the CHTH navbar (`cafeNav()` in `control-plane/src/design.ts`), the banner and the
essential-cookies notice. The landing's only script is the shell, allowed by its hash in the
CSP; its theme toggle still works without it (it posts to `/theme`). The control
plane can report landing visits from other CHTH products, sign-ins and deploys to a CHTH hub and
answer signed `GET /internal/stats` and `POST /internal/announcement` (the banner across the
landing and dashboard pages, from the hub's 📢 Banners); set `HUB_URL` and `HUB_SECRET` to switch that on. Without
them nothing is sent and `/internal/stats` refuses every call. Self-hosted cafés send nothing.

## Project structure

```
├── control-plane/       CHTH Café Cloud: sign in with Cloudflare, deploy and update cafés
├── migrations/          D1 migrations
├── public/              Static assets (favicon, manifest, service worker)
├── scripts/             Dev startup, release packaging, control plane deploy
├── src/
│   ├── components/      Public menu, panel and admin screens
│   ├── chth-kit/        Generated CHTH brand kit (do not edit)
│   ├── db/              Drizzle schema, offline store and seed
│   ├── i18n/            Translations (customers, staff)
│   ├── services/        API clients
│   ├── App.tsx          Menu, admin and panel shell
│   └── server.ts        Hono Worker: API, auth, Telegram, cron
├── tests/               Node integration tests
├── schema.sql           Database schema and demo data
├── docs/screenshots/    README screenshots
└── wrangler.jsonc       Cloudflare Workers configuration
```

## Contributing

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).

Report security issues through a [private security advisory](https://github.com/chethober/chth.cafe/security/advisories/new); see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE).
