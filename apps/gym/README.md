<div align="center">

<img src="public/icons/favicon.svg" alt="CHTH Gym logo" width="72" height="72">

# CHTH Gym

**Workout tracker, routine planner and training analytics, in five languages.**

Built on Cloudflare Workers with Hono, D1, KV and CHTH ID sign-in (Google or Telegram).

This app lives in the [chethober/chth](https://github.com/chethober/chth) monorepo at `apps/gym`. It stays live until `modules/gym` reaches parity and Cheth signs off ([ADR-003](../../docs/adr/003-standalone-cafe-gym.md)).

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
| 🔐 **CHTH sign-in** | One CHTH account through `https://chth.app/id`, with Google or Telegram, and optional Telegram workout reminders |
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

**Requirements:** Node.js 22 and pnpm. Checkout `chethober/chth` and install from the root. The full platform setup is [local development](../../docs/guides/local-dev.md).

```bash
git clone https://github.com/chethober/chth.git
cd chth
pnpm install
pnpm --filter chth-gym d1:migrate:local
pnpm --filter chth-gym dev
```

`dev` is `wrangler dev` at http://localhost:8787.

Sign-in needs `SOURCE_SECRET_GYM` (a `.dev.vars` entry locally); without it the site works as a guest and the sign-in link shows an error.
`pnpm --filter chth-gym seed:worst-case` seeds two local accounts (kind data and worst-case data) for checking layouts. The worker has to be running; the script defaults to http://localhost:8787.

| Command | Purpose |
|---|---|
| `pnpm --filter chth-gym dev` | Start the Worker locally with Wrangler |
| `pnpm --filter chth-gym typecheck` | Check TypeScript types (`build` is the same `tsc --noEmit`) |
| `pnpm --filter chth-gym test` | Run the i18n, activation, public program, landing, appearance, progression, offline, hub and CHTH sign-in tests |
| `pnpm --filter chth-gym d1:migrate:local` | Apply `migrations/` to the local `jesm-db` |

The tests cover setup preview and persistence, repeat-workout reconstruction, active-session protection, generated script syntax and public program routes. Image sharing and CHTH sign-in still need a check in a browser or on a device before release.

## Configuration

### CHTH sign-in and Telegram reminders

Sign-in is CHTH identity. The public URL is `https://chth.app/id` (ADR-007, ADR-013). `id.chth.me` and `id.chth.wtf` keep answering until Cheth redirects them. The gym is a first-party client: `/api/auth/login` starts PKCE, `/api/auth/chth/callback` redeems the code, and the gym keeps its own session cookie. Google and Telegram are equal ways into the same account.

The workout reminder (`gym.workout_reminder`, sent from @chththcbot) is opt-in. Signing in leaves it off. The profile tab shows the switch once Telegram is linked. A cron in `src/reminders.ts` runs every 15 minutes.

Local sign-in needs `SOURCE_SECRET_GYM` in `apps/gym/.dev.vars`. That file is gitignored. The `ID` service binding in `wrangler.jsonc` names the `chth-id` worker. Leave routes and bindings as they are committed.

| Variable | Description |
|---|---|
| `SOURCE_SECRET_GYM` | Signs the gym's calls to CHTH identity. Local value goes in `.dev.vars` |
| `ID` | Service binding to the `chth-id` worker, already in `wrangler.jsonc` |
| `HUB_SECRET` | Optional ops-bot reporting. Local value goes in `.dev.vars` |

## Deploy

A new gym business is created in the chth.app dashboard (ADR-008). This standalone app stays live at [chth.space](https://chth.space) until ADR-003 parity. Cheth deploys that existing worker with Wrangler. Root CI runs the package scripts. No workflow deploys this app or migrates `jesm-db` (ADR-012).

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
where the library has them. `pnpm --filter chth-gym test` fails when a Persian string has no translation; add it to
the catalog. Visitors pick a language with `?lang=` (kept in the `chth_lang` cookie, shared by
every CHTH site); otherwise the browser's languages decide, with Persian as the fallback.

## UI

Screens use `@chth/ui` (ADR-014): brand tokens, the navbar, footer, theme toggle, and toasts. The product accent stays `--chth-gym-accent`. Focus rings use the brand amber, and `--chth-accent-text` on a light page. The landing, `/programs`, and the app open with the shared navbar. In the app the account chip sits in it and the tabs are the bottom bar.

`src/hub.ts` can report sign-ups, finished workouts, tagged visits, and server errors to the ops bot, and it answers `GET /internal/stats` and `POST /internal/announcement`. `HUB_SECRET` turns that on. The value stays in Wrangler, not in git. Without it the internal routes refuse every call. The `HUB` service binding names the `chth-hub` worker.

## Project structure

```
├── migrations/          D1 migrations (schema, seed data, exercise library, weekly plan)
├── src/
│   ├── auth/            CHTH ID sign-in and sessions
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

Report security issues through a [private security advisory](https://github.com/chethober/chth/security/advisories/new) on `chethober/chth`; see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE). Third-party data (muscle outlines, exercise library) is credited in [NOTICE.md](NOTICE.md).
