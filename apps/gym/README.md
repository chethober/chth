<div align="center">

<img src="public/icons/favicon.svg" alt="CHTH Gym logo" width="72" height="72">

# CHTH Gym

**Workout tracker, routine planner and training analytics, in five languages.**

Built on Cloudflare Workers with Hono, D1, KV and CHTH ID sign-in (Google or Telegram).

[![CI](https://github.com/chethober/chth.gym/actions/workflows/ci.yml/badge.svg)](https://github.com/chethober/chth.gym/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-f5b83d.svg)](LICENSE)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-4-e36002?logo=hono&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Languages](https://img.shields.io/badge/i18n-fa%20·%20en%20·%20ar%20·%20ru%20·%20es-6b819e)

[Live site](https://chth.space) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [Deploy](#deploy) · [Contributing](CONTRIBUTING.md)

<img src="docs/screenshots/desktop-dashboard.png" alt="CHTH Gym dashboard on desktop" width="100%">

</div>

---

## Features

| | |
|---|---|
| 🏋️ **Exercise library** | 68 curated exercises with animated GIFs and Persian instructions, plus 1,200+ library movements with muscle maps and English instructions |
| 🗂️ **Routine builder** | Workout splits (Push/Pull/Legs, Upper/Lower) with target sets, reps, rest periods and supersets |
| ⏱️ **Active workout tracker** | Live stopwatch, rest countdown with audio alerts, PR and estimated-1RM detection, plate calculator and warm-up ramp for barbell lifts |
| 📊 **Analytics** | Training volume charts, consistency streaks, a PR hall of fame with estimated 1RM, and a muscle recovery body map |
| 📲 **Installable, works offline** | Install it as an app (PWA) on Android, iOS and desktop. Workouts, sets, routines, check-ins and the weekly plan all work without a connection and sync when it returns (`src/frontend/offlineUi.ts`, `public/sw.js`) |
| 📅 **Weekly plan** | Drag saved routines onto the days of the week and see which ones are done |
| 🚀 **First workout setup** | Preview a starter routine, save experience level and weekly goal, and start as a guest or signed in |
| 🔁 **Repeat and share** | Repeat the last workout, see previous weights and reps, and share a result image |
| 📖 **Public program pages** | Rendered program guides at `/programs`, with canonical URLs, social metadata and a sitemap |
| 🔗 **Trainer program links** | Save and start a shared routine directly from its preview |
| 🔐 **CHTH sign-in** | One CHTH account through id.chth.wtf, with Google or Telegram, and optional Telegram workout reminders |
| 🤖 **Connect your own AI agent** | An MCP endpoint (`/mcp`) with read and write tools for your gym account, opened by revocable grants you create in Profile; see [docs/mcp.md](docs/mcp.md) |
| 🌍 **Five languages** | Persian (RTL, Persian numerals, Solar Hijri calendar), English, Arabic, Russian and Spanish; see [Languages](#languages) |
| 🧩 **Part of CHTH** | The shared CHTH brand kit and footer, linking the other CHTH sites and Telegram bots |

## Screenshots

Screenshots use a local demo account with two weeks of Push/Pull/Legs history.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop-landing.png" alt="Landing page"><br><sub><b>Landing</b>: sign in with CHTH or browse the programs</sub></td>
    <td width="50%"><img src="docs/screenshots/desktop-library.png" alt="Exercise library"><br><sub><b>Exercise library</b>: search and filter by muscle and equipment</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/desktop-programs.png" alt="Public program list"><br><sub><b>Programs</b>: public guides at <code>/programs</code></sub></td>
    <td width="50%"><img src="docs/screenshots/desktop-program.png" alt="Public program page"><br><sub><b>Program page</b>: exercises, sets and a link into the app</sub></td>
  </tr>
</table>

**On mobile**

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-dashboard.png" alt="Dashboard" width="180"><br><sub>Dashboard</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-plan.png" alt="Weekly plan" width="180"><br><sub>Weekly plan</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-library.png" alt="Exercise library" width="180"><br><sub>Exercises</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-history.png" alt="History and stats" width="180"><br><sub>History</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-presets.png" alt="Suggested programs" width="180"><br><sub>Suggestions</sub></td>
    <td align="center"><img src="docs/screenshots/mobile-profile.png" alt="Profile and appearance" width="180"><br><sub>Profile</sub></td>
  </tr>
</table>

## Tech stack

| Layer | Technology |
|---|---|
| Runtime | Cloudflare Workers |
| Backend | Hono |
| Database | Cloudflare D1 (SQLite) |
| Sessions and cache | Cloudflare KV |
| Auth | CHTH ID (id.chth.wtf): PKCE authorize flow, signed server-side code exchange |
| Frontend | Server-rendered HTML, Tailwind CSS, Chart.js, Lucide, Vazirmatn |

## Quick start

**Requirements:** [Node.js](https://nodejs.org/) 18+, npm, and a [Cloudflare](https://www.cloudflare.com/) account for D1 and KV.

```bash
git clone https://github.com/chethober/chth.gym.git
cd chth.gym
npm install
npm run d1:migrate:local   # create the local database
npm run dev                # http://localhost:8787
```

Sign-in needs `SOURCE_SECRET_GYM` (a `.dev.vars` entry locally); without it the site works as a guest and the sign-in link shows an error.
`node scripts/seed-worst-case.mjs` seeds two local accounts (kind data and worst-case data) for checking layouts.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Worker locally with Wrangler |
| `npm run build` | Check TypeScript types |
| `npm test` | Run the i18n, activation, public program, landing, appearance, progression, offline, hub and CHTH sign-in tests |
| `npm run d1:migrate:local` | Apply D1 migrations to the local database |
| `npm run d1:migrate:remote` | Apply D1 migrations to the remote database |
| `npm run deploy` | Deploy the Worker |

The tests cover setup preview and persistence, repeat-workout reconstruction, active-session protection, generated script syntax and public program routes. Image sharing and CHTH sign-in still need a check in a browser or on a device before release.

## Configuration

### CHTH sign-in and Telegram reminders

Sign-in is [CHTH ID](https://id.chth.wtf) (Worker `chth-id`, same Cloudflare account). The gym is a first-party client: `/api/auth/login` sends the visitor to id.chth.wtf with a PKCE challenge, `/api/auth/chth/callback` redeems the one-time code with a signed server call, and the gym then keeps its own session cookie. People who already signed in with Google are matched once by their verified email; everyone else becomes a new gym user. Google and Telegram are equal ways into the same CHTH account.

The workout reminder (`gym.workout_reminder`, sent from @chththcbot) is opt-in at CHTH ID: signing in never turns it on. The profile tab shows the CHTH switch once Telegram is linked, and a cron trigger (every 15 minutes, `src/reminders.ts`) sends it at the chosen Tehran time to people who have not trained that day.

Set the shared secret on both Workers, with the same value (generate one with `openssl rand -hex 32`):

```sh
npx wrangler secret put SOURCE_SECRET_GYM                          # in this repo (chth-gym)
npx wrangler secret put SOURCE_SECRET_GYM -c id/wrangler.jsonc     # from hub/ in chth.hub (chth-id)
```

| Variable | Description |
|---|---|
| `SOURCE_SECRET_GYM` | Signs the gym's calls to CHTH ID (secret) |
| `ID` | Service binding to the `chth-id` Worker (in `wrangler.jsonc`) |
| `ID_ORIGIN` | CHTH ID's URL, only to point at another id (optional, default `https://id.chth.wtf`) |
| `HUB_SECRET` | CHTH hub reporting, stats and banner (optional, secret) |
| `HUB_URL` | The hub's URL, only when not using the `HUB` service binding (optional) |

### Cloudflare resources

Point `wrangler.jsonc` at your own D1 database, KV namespace and domain:

```jsonc
{
  "d1_databases": [
    { "binding": "DB", "database_name": "jesm-db", "database_id": "<YOUR_D1_DATABASE_ID>", "migrations_dir": "migrations" }
  ],
  "kv_namespaces": [
    { "binding": "KV_SESSIONS", "id": "<YOUR_KV_NAMESPACE_ID>" }
  ],
  "routes": [
    { "pattern": "<your-domain>", "custom_domain": true }
  ]
}
```

## Deploy

```bash
npm run d1:migrate:remote
npm run deploy
```

Pushes to `master` run `.github/workflows/deploy.yml`: it runs the tests, applies D1 migrations and deploys, using the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets.

## Connect an AI agent (MCP)

`POST /mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server (Streamable HTTP) for
Cursor, Claude Desktop and other MCP clients. Sign in, open **Profile → Connect an agent**, create a
grant and paste its token into the client. The agent then reads and changes only your own gym data,
through the same code paths as the app. Setup, the tool list and the security model are in
[docs/mcp.md](docs/mcp.md). It needs migration `0012_mcp_grants.sql` and no new secrets.

## Languages

The app is written in Persian, and `src/i18n/catalog.json` maps every Persian UI string to
English, Arabic, Russian and Spanish. Pages are translated on the server before they're sent;
a small browser script translates what the app renders later (lists, toasts, dialogs), switches
`fa-IR` number and date formatting to the chosen language, and shows exercise names in English
where the library has them. `npm test` fails when a Persian string has no translation; add it to
the catalog. Visitors pick a language with `?lang=` (kept in the `chth_lang` cookie, shared by
every CHTH site); otherwise the browser's languages decide, with Persian as the fallback.

## CHTH kit and hub

`src/chth-kit/` is generated from the shared CHTH kit v2 (brand tokens, logo, languages, product
links, and the CHTH shell: the navbar, footer, theme toggle, toasts, banner and essential-cookies
notice): don't edit it here. The kit's brand accent is amber. Gym keeps the kit's own product
accent (`--chth-gym-accent`, zinc) as the default fill, and people can still pick another colour
in Profile. Focus rings use the brand amber, darker on a light page (`--chth-accent-text`). The landing, `/programs` and the app all open with the shared CHTH
navbar (`<!--chth-nav:…-->`, filled in per language by `finishPage()`); in the app the account
chip sits in it and the tabs are the bottom bar, a floating dock on wider screens.
`showNotification()` shows the shared toasts. The optional CHTH hub integration (`src/hub.ts`) reports
sign-ups, finished workouts, tagged visits and server errors, and answers the hub's signed calls:
`GET /internal/stats` (including growth, activation and retention counts for its 📣 Marketing
screen) and `POST /internal/announcement` (the site banner from the hub's 📢 Banners, kept in KV and shown
at the top of every page). Visits tagged `?ref=` are remembered for 30 days, so a later sign-up counts for that
campaign.

Set `HUB_SECRET` (`wrangler secret put HUB_SECRET`, the same value as `gym` in the hub's
`SOURCE_SECRETS`) to switch it on; without it nothing is sent and the internal routes refuse
every call. Reports go through the `HUB` service binding to the `chth-hub` Worker, or to
`HUB_URL` when that var is set. Deploying a fork to another Cloudflare account: remove the
`services` entry from `wrangler.jsonc`.

## Project structure

```
├── migrations/          D1 migrations (schema, seed data, exercise library, weekly plan)
├── src/
│   ├── auth/            CHTH ID sign-in and sessions
│   ├── chth-kit/        Generated CHTH brand kit (do not edit)
│   ├── data/            Preloaded workout programs
│   ├── db/              D1 queries
│   ├── frontend/        Server-rendered app, landing and program pages
│   ├── i18n/            Translation catalog
│   ├── lib/             Domain logic (strength and e1RM, muscle recovery)
│   ├── mcp/             MCP endpoint: grants, tools, JSON-RPC server
│   ├── routes/          API route handlers
│   ├── hub.ts           CHTH hub integration
│   └── index.ts         Hono Worker entry point
├── scripts/             Dataset build scripts, translations, dev seed
├── public/              Static assets (exercise GIFs, icons, service worker)
├── tests/               Node test scripts
├── docs/screenshots/    README screenshots
└── wrangler.jsonc       Cloudflare Workers configuration
```

## Contributing

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).

Report security issues through a [private security advisory](https://github.com/chethober/chth.gym/security/advisories/new); see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Third-party data (muscle outlines, exercise library) is credited in [NOTICE.md](NOTICE.md).
