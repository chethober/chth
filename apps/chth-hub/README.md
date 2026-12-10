# CHTH hub

Private. The admin side of CHTH, and the shared kit every CHTH site and bot is built from.

| Path | What it is |
|---|---|
| `worker/` | **@chesoberbot**: a Cloudflare Worker with the admin bot, the signed `/ingest` endpoint, stats pulls and alerts |
| `kit/` | **The CHTH kit**: brand tokens and logo, the five languages, the product list, the CHTH shell (navbar, footer, theme toggle, toasts, banner, cookie notice), the signed hub client |
| `scripts/kit.mjs` | Builds the kit and copies it into the other repos (`npm run sync`) |
| `schema.sql` | The hub's D1 database |

## How the pieces talk

```
 7 Telegram bots ──(signed POST /ingest)──▶  CHTH hub  ◀── Telegram webhook ── you (admin bot)
 chth.cafe landing ─────(POST /ingest)────▶  Worker + D1
 chth.space (gym) ◀──(GET /internal/stats, service binding)──┤  cron every 15 min
 chth.shop        ◀──(GET /api/internal/stats, POST /api/internal/orders/status)
```

* **Bots** can't be called over HTTP (Telegram Serverless), so they push: `/start` with
  the CHTH link that brought the user (`?start=src_<product>`), tips, groups joined or left, and
  errors. Each bot's `tgcloud/lib/report.js` comes from `kit/templates/bots`.
* **Sites** push too (sign-ups, workouts, orders, deploys, visits tagged `?ref=`) and answer
  signed stats calls. The shop's order buttons in the bot call back into the shop.
* Every source has **its own secret** (`SOURCE_SECRETS`), requests older than 5 minutes are
  refused, and a signature is accepted once. Users are sent as per-product pseudonyms, never raw
  ids, and no message contents leave the bots.

## The admin bot

Buttons first, like the public bots: 📊 Today · 📅 Week · 🤖 Bots · 🔗 Funnel · 🛍 Shop ·
🏋️ Gym · ☕ Café · 🚨 Errors · 🔔 Alerts · 📢 Banners (also as `/today`, `/bots`, …). Alerts: new shop orders
with ✅ Confirm / 📦 Shipped / 📬 Delivered / ❌ Cancel (cancel asks twice), error spikes (10 in an
hour), failed café deploys, a site that stops answering, a bot gone quiet for 48 h, a daily
digest at `DIGEST_HOUR`, and optionally tips and sign-ups.

**🏋️ Gym → 📣 Marketing** (also `/marketing`): sign-ups over 14 days, activation (new users who
logged a workout), retention (joined 1–5 weeks ago and trained this week), dormant users,
campaign links (🔗 makes `?ref=<name>` links; the screen counts their visits → sign-ups over 30
days) and the site banner (📢 set with `text | https://link`, 🧹 clear).

**📢 Banners** (also `/banner`): the strip across the top of a site, for one site or **all of them
at once** (`text | https://link`, or 🧹 clear). Each site keeps its own (`POST /internal/announcement`,
the shop at `/api/internal/announcement`) and shows it within a minute; visitors can close it until
the text changes. The screen shows what the hub last set on each site.

When a site's stats can't be pulled, its screen shows the last error and the likely fix (a
missing or mismatched secret is the usual one: `SOURCE_SECRETS.<site>` here must equal the
site's `HUB_SECRET`). Only `ADMIN_IDS` can use it; anyone
else is told it's private, with their Telegram id (handy for finding yours).

## 📣 Release posts

Every 15 minutes the hub reads the GitHub releases of the repositories in `RELEASE_REPOS`
(`wrangler.jsonc`) and the bot posts each new one to `RELEASE_CHANNEL` (`@name`, or a private
channel's numeric id; the bot must be an admin there with the right to post). The repositories
are public and only publish a release, so they need no secret and no hub URL.

Releases are tagged `vX.Y.Z`; in a repository of several products the tag names the product
(`chthvpnbot-v1.0.3`). The release's notes are the post. A release is posted once, and the first
time a product is seen only its latest release is posted. If GitHub's API is rate limited the
releases Atom feed is read instead; a `GITHUB_TOKEN` secret (optional) lifts the limit. The
same secret lets the idea buttons change issues (see Ideas below).

## 🛠 Bot admin

Stats, bans, grants, refunds and broadcasts for **every** public bot live here (also `/botadmin`):
games, anonymous, CVE, VPN, multi-tool, music and secretary. A bot's data stays in its own
database, so the admin bot messages the bot directly with a command signed by that bot's secret
(Bot-to-Bot Communication Mode, on for @chesoberbot and every bot in @BotFather). The bot runs it
once (`hub_commands`, its `lib/hub_admin.js`) and sends the result back through `/ingest`. The
result goes to your chat and only `{ id, cmd, ok }` is stored, so player details never rest here.
Bots never reply over Telegram, so two bots can't loop. Shared read-only commands on every bot:
`stats`, `metrics`, `version`, `health` (plus `ping`). Cron pulls `metrics` hourly into
`snapshots` for charts.

Reports are still reviewed inside each bot, and `/paysupport` still reaches the bot's admins:
both carry message contents, which never leave the bots. The secretary bot answers stats only —
never business-message contents.

`POST /bots/ping` (Bearer `SETUP_TOKEN`, body `{ "bot": "chthvpnbot", "cmd": "stats" }`) sends a
read-only command to check a bot; look for its `admin.result` row in `events`. Only bots listed
in `BOT_ADMIN` are reachable.

## 📈 Charts

Week, Bots and Errors screens have a 📈 Chart button (also `/charts`). Charts are Telegram
**message widgets** (`sendWidget`, Bot API 10.4) — the same HTML widgets the public bots use
(daily bars, fleet sparklines). They fall back to text + `▁▂▃▄▅▆▇█` sparklines when widgets
aren't available. The menu button stays the command list.

## Deploy

```sh
npm install
npx wrangler d1 create chth-hub-db         # then npm run db:init
npx wrangler secret put TELEGRAM_BOT_TOKEN  # from @BotFather
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put SETUP_TOKEN
npx wrangler secret put SOURCE_SECRETS      # {"chthgamesbot":"…","shop":"…","gym":"…","cafe":"…", …}
npx wrangler secret put SOURCE_SECRET_GYM   # optional: replaces just the gym entry above (any SOURCE_SECRET_<ID>)
npm run deploy
curl -X POST -H "Authorization: Bearer $SETUP_TOKEN" https://<hub>/setup   # webhook + command menu
```

Set `ADMIN_IDS`, `SITES`, `DIGEST_HOUR` and `UTC_OFFSET_MINUTES` in `wrangler.jsonc`. Make one
random secret per product (`openssl rand -hex 32`) and give the same value to the product:

| Product | Where its secret goes |
|---|---|
| each bot | GitHub secret `<BOT>_HUB_SECRET` in chethober/bots, plus `CHTH_HUB_URL` once. `@chththcbot`: `CHTHTHCBOT_HUB_SECRET` there = `SOURCE_SECRET_CHTHTHCBOT` here |
| gym | `wrangler secret put HUB_SECRET` in chth.gym (it reports through a service binding, no URL needed) |
| café landing | `HUB_SECRET` / `HUB_URL` on the control plane Worker |
| shop | `HUB_SECRET` / `HUB_URL` in the shop's `.env` (backend) |

`SITES` reaches the gym and the café control plane through service bindings (same Cloudflare
account). The shop is reached at `https://chth.shop/api`, through the Next.js proxy; if it runs
on Cloudflare Containers behind a Worker, it can become a service binding too.

## CHTH ID

`hub/id/` is the login and notification broker at `id.chth.wtf` (its own Worker and its own D1,
`chth-id-db`, so this hub's database stays pseudonymous). See [`id/README.md`](id/README.md).
The hub only lists `@chththcbot` in the bot admin menu (🔗 Ping CHTH ID, 🔔 test notification,
counts only) and holds its signing secret (`SOURCE_SECRET_CHTHTHCBOT`).

## The kit

Edit `kit/` here, never the copies, then:

```sh
npm run sync         # rebuilds kit/dist and writes it into ../wtf, ../../chth.cafe, ../../chth.gym, ../../chth.shop, ../../bots
npm run sync:check   # fails if a repo's copy is out of date
```

chth.wtf lives next to the hub in this monorepo (`wtf/`); the other repos must be checked out next to
the monorepo. Each repo gets a generated, committed
copy (marked "do not edit"), so it builds on its own and contributors never need this private
repo:

| Repo | Gets |
|---|---|
| chth.cafe, chth.gym | `src/chth-kit/` (everything) |
| chth.shop | `frontend/chth-kit/` (everything), `backend/src/chth-kit/hub.mjs` |
| wtf/ (this monorepo) | `lib/chth-kit/` (everything but the signed hub client; the site is static) |
| bots | per bot: `tgcloud/lib/tips.js`, `report.js`, `chth_products.js`, `chth_hub.js`, `hub_secrets.example.js` |

**Rebranding** is `kit/brand/tokens.json` (colors, fonts, per-product accents, tagline; `color` and
each product's accents are for dark pages, `colorLight` and each product's `light` for light ones;
today a grey palette, warm for the café, cool for the gym, neutral for the shop) and
`kit/brand/logo-mark.svg` (a vector trace of the current mark; replace it with the designer's
file), then `npm run sync`. Sites use the `--chth-*` CSS variables from `brand.css`, and
each site's own accent points at them (the gym's default `mono` accent, the café landing's `--accent`,
chth.wtf's `--accent`; the shop's `--brand` holds the same greys), so a change here reaches every site.
A café's own menu and dashboards keep the colours that café chose.

**Adding a product** is one entry in `kit/src/products.js` (name and tagline in all five
languages); every bot's ✨ More from CHTH picks it up on the next sync. A new site also gets its
navbar words in `NAV_LEADS` (`kit/src/shell.js`) and its footer links in `SITE_LINKS`
(`kit/src/footer.js`).

### The shared shell

What makes the sites feel like one family lives in the kit, so it's changed once, here. Each
site keeps its own bar, logo, links, sidebars and pages; the shell is what goes around them:

| Piece | In the kit | On the sites |
|---|---|---|
| Navbar | `navbarHtml/Model()`: the shop's floating pill on every site. On the left the language menu, the theme toggle and words that type themselves (`NAV_LEADS`, per product and language, linking to the site's main page; hidden on small phones); the CHTH mark in the middle; on the right the site's own icons (`extra`) and the profile. It narrows once the page scrolls; sticky by default, `overlay` floats it | gym (landing, /programs, the app), café landing and dashboard, shop, wtf `/classic/`, case studies and policies |
| Footer | `footerHtml/Model()`: a call to CHTH (the mark, a pitch, Explore CHTH → chth.wtf), then source code, docs, API docs, privacy and terms (`SITE_LINKS`; privacy and terms default to chth.wtf/privacy and /terms) | all four; a café's own menu leaves out privacy and terms |
| Theme | `themeToggleHtml()`, `THEME_INIT_JS` (before paint), `setTheme()`: saved as `chth_theme` (localStorage and a cookie), painted as `data-theme`, `.dark`/`.light` and `color-scheme`, spreading out from the button. A site with its own engine sets `window.chthApplyTheme` (the gym does); `formAction` makes it a form that works without scripts (the café landing) | all four (wtf: not the desktop) |
| Toasts | `toast(message, { type, duration, action })`, `toast.success / danger / warning / info / accent / milestone`, `toast.close(id)`: bottom centre, at most three, a time-left line, pause on hover, RTL | gym (`showNotification`), café app, shop (`@/lib/toast`) |
| Banner | `parseAnnouncement()`, `bannerHtml()`: one accent strip, closable until the text changes | gym, café landing, shop |
| Cookie notice | `cookieNoticeHtml()`: every CHTH site uses essential cookies only, so it's a corner card with nothing to accept | gym, café landing, shop, wtf `/classic/` |

The browser side is one small script, `kit/src/shell-runtime.js`, wired by `data-chth-*`
attributes, so the same markup works server-rendered (inline `SHELL_JS` from `shell-script.js`,
hashable for a CSP) or from React (import `shell.js` once). Menus are `<details>`, so they open
without it. Styles are in `kit/brand/components.css` (part of `brand.css`); sites tune them with
`--chth-line`, `--chth-control-size` and the product accent. The navbar, tab bar, toasts, cookie
notice, banner and menus share one liquid glass (`--chth-glass-*`).

Deployed cafés (each café's own menu and dashboards) keep their own header, and get the theme
toggle, toasts and the footer without privacy and terms: their pages belong to the café, not to CHTH.

### Tokens

Tokens are v2: a primitive palette and scales, semantic colours (the brand accent is amber, with a darker amber for text on light pages), and component tokens. The numbered `--chth-*` steps below are still emitted, including the deprecated 2px space steps, so existing sites keep resolving. See [`kit/README.md`](kit/README.md) for the layers, the accessible pairs, and how to migrate off the old neutral accent (`--chth-accent-v1`).

Besides colours and fonts, `tokens.json` holds the scales every component and site is built on,
written into `brand.css` (and `tokens.css`, the variables alone) as `--chth-*` variables. The
numbered steps are named by their size in px at the default text size, on a 2px grid that covers
what every CHTH site uses; prefer the 4px steps for new work.

| Scale | Variables | Use |
|---|---|---|
| `space` | `--chth-space-2` … `--chth-space-48` (every 2px), `-56`, `-64`, `-72`, `-80`, `-96` | padding, margins, gaps |
| `text` | `--chth-text-10` … `--chth-text-18` (every 1px), `-20`, `-22`, `-24`, `-26`, `-28`, `-32`, `-36`, `-40` | font sizes |
| `radius` | `--chth-radius-sm / md / lg / xl / full` (8, 10, 14, 20px, pill), and `-2`, `-4`, `-6`, `-12`, `-16`, `-18`, `-22`, `-24`, `-26`, `-28`, `-32` | corners |
| `duration` | `--chth-dur-100` … `--chth-dur-3000`, and `--chth-dur-fast / base / slow / glass` | transitions and animations |
| `motion` | `--chth-ease-out`, `--chth-ease-in-out`, `--chth-ease-glass`, `--chth-ease-spring` | easing |
| `shadow` | `--chth-shadow-sm / md / lg` | cards, sheets |
| `z` | `--chth-z-menu / nav / banner / cookies / toast` | the shell's layers; a site's own go between |

Every status colour has a soft tint (`--chth-success-soft`, `--chth-warning-soft`,
`--chth-danger-soft`, `--chth-telegram-soft`) and the product accent has `--chth-product-accent-soft`,
for badges, icon circles and highlighted rows.

**Moving a site onto the tokens** is `scripts/tokens.mjs`:

```sh
node scripts/tokens.mjs audit ../chth.gym/src   # per kind: values already on tokens, ones it could swap, ones left
node scripts/tokens.mjs apply ../chth.gym/src   # swaps them
```

It swaps spacing, font sizes (including `font:` and camelCase style objects), corners, durations
and the kit's easing curves for the step of the same size, and moves a value off the scale to the
nearest step within 1px (20% for durations). It leaves hairlines under 2px, 1ms reduced-motion
tricks, anything inside parentheses (`calc()`, `clamp()`, `var()` fallbacks), positions and widths,
and media queries. `--exact` swaps only lengths already on a step and moves none (durations still snap), for a
pixel-art skin whose odd pixels are the look (chth.wtf's XP desktop and phone). It also skips files
whose CSS no branded page reads: generated or vendored files, Satori images (`next/og`), and
anything marked `chth-tokens: off` (the café's Excel export). What's left after `apply` (a hero
size, a one-off layout length, a spring) is a person's call: a new step here, or the site's own look. The kit's own CSS has nothing left to swap
(a test checks).

### Content pieces (`ui.js`)

The shell goes around a site's pages; these go inside them. Like the shell, each is `*Html()` for
server-rendered pages and `*Model()` for React, with the same classes. Each works without a script;
the shell's script (on every CHTH page already) adds the rest through `data-chth-*` attributes, with
listeners on the document, so markup React renders later works too.

| Piece | In the kit | What it's for |
|---|---|---|
| Empty state | `emptyStateHtml/Model({ icon, title, text, action: { label, href \| id }, compact })`, `.chth-empty` | a list with nothing in it yet, with one way forward (log a first workout, add a first product) |
| Skeleton | `skeletonHtml(locale, { lines \| shape: 'circle' \| 'block', width, height })`, `.chth-skeleton` | placeholders while content loads; screen readers hear "Loading…" once. Put `aria-busy="true"` on the container being filled |
| Progress ring | `ringHtml/Model(locale, { value, max, label, title, size: 'sm' \| 'md' \| 'lg' })`, `.chth-ring` | a week's training days, the steps of a first menu, a goal; turns the success colour when full. Update it live with `el.style.cssText = ringStyle(value, max)` |
| Milestone | `toast.milestone(title, { detail })` | a moment worth celebrating (a first workout, a 7-day streak, a first order): a taller glass toast with a medal and a burst of sparks, 6 s |
| Stepper | `stepperHtml/Model(locale, { value, min, max, step, name, label, unit, size: 'sm' })`, `.chth-stepper` | a number with − and + around it (reps, weight, servings, quantity). A real `<input type="number">`, so it types and submits like one; the script steps it (Shift: ten steps), repeats while held, stops at `min`/`max` and fires the input's own `input` and `change` |
| Upload area | `dropzoneHtml/Model(locale, { name, accept, multiple, maxSize, maxFiles })`, `.chth-drop` | drop files or click to pick. A `<label>` around a real file input, so picking works without the script; with it, dragging, checks on type, size and count (with messages), and a list with thumbnails and remove buttons. The input holds only the accepted files and fires `change`; the area fires `chth:files` |
| Button | `buttonHtml/Model({ label, variant: 'primary' \| 'secondary' \| 'ghost' \| 'danger', size, icon, iconOnly, href, loading })`, `.chth-btn` | every action. A link with `href`; icon-only buttons take the label as their name; `loading` spins, keeps the width and can't be pressed |
| Field | `fieldHtml/Model(locale, { label, name, type, value, hint, error, required, maxLength, options })`, `.chth-field`, `.chth-input`, `.chth-select`, `.chth-textarea` | text, email, password, number, url, search, tel, a textarea, or a select (`options`). Label, hint and error tied to the control; "(optional)" when not required; a live counter with `maxLength` |
| Segmented control | `segmentedHtml/Model({ name, label, options, value })`, `.chth-seg` | one of a few (week, month, year). Radio buttons, so it submits and takes arrow keys |
| Switch | `switchHtml/Model({ label, hint, name, checked })`, `.chth-switch` | a setting that applies at once. A checkbox with `role="switch"` |
| Rating | `ratingHtml/Model(locale, { value, max, name, count, size })`, `.chth-rating` | with `name`, stars to pick (radio buttons); without, a score shown with halves ("4.5 out of 5") |
| Copy, share | `copyButtonHtml(locale, { text \| from })`, `shareButtonHtml(locale, { url, ref, title })`, `withRef(url, ref)` | copy shows a tick and a toast; share opens the device's share sheet, or copies the link where there's none. `ref` adds `?ref=` so the hub counts it |
| Dialog, sheet | `dialogHtml/Model(locale, { id, title, description, body, actions, sheet, size })`, `opensDialog(id)`; `openDialog(id)`, `closeDialog(id, value)` in shell.js | a native `<dialog>` in the glass: focus, Escape and the backdrop from the browser, closes on a click outside, locks the page's scroll. With `sheet`, phones get a bottom sheet you drag down to close. `returnValue` is the value of the button that closed it |
| Tooltip | `tooltipAttr(text)` → `data-chth-tip` | a short label on hover (after a moment) or keyboard focus, above or below, linked with `aria-describedby` |
| Popover | `popoverHtml/Model({ id, trigger, content, align })`, `.chth-popover`, `.chth-menu` | a small panel from a button (a menu, a note, a filter): the browser's popover (top layer, light dismiss), placed under its button and kept on screen |
| Badge | `badgeHtml({ label, tone, dot, solid })`, `.chth-badge` | a status or count: neutral, accent, success, warning, danger, info |
| Chip | `chipHtml(locale, { label, name, selected, removable, count })`, `.chth-chip` | with `name`, a filter to toggle (a checkbox); with `removable`, an × that removes it and fires `chth:chip-remove` |
| Avatar | `avatarHtml/Model({ name, src, size, status })`, `avatarGroupHtml(locale, { people, max })`, `initials()`, `nameHue()` | the photo, or initials on a colour from the name (also when the photo fails); a status dot; overlapping stacks with "+N" |
| Tabs | `tabsHtml/Model({ id, label, tabs, selected })`, `.chth-tabset` | tabs inside a page, with an underline that slides; arrow keys (mirrored in RTL), Home and End; fires `chth:tab`. Without the script only the selected panel shows |
| Onboarding checklist | `checklistHtml/Model(locale, { id, title, steps })`; `completeStep(id, stepId)` in shell.js | first steps with a progress ring and "2 of 4 done". Closes for good with its × until the steps change; the last step completed gets a milestone toast |
| Date picker | `datePickerHtml/Model(locale, { name, value, min, max, calendar, time })`, `formatDate(iso, locale, calendar)` | the browser's date field, turned into a calendar in the page's language: Solar Hijri on Persian pages (or `calendar: 'persian'` anywhere), the week starting where the locale starts it, keyboard (arrows, Page Up/Down, Home, End), min and max. The field keeps an ISO date, so servers never see a calendar. `time` adds a time field |

Toasts also pause while held on a phone, and their region is labelled in the page's language.

The builders live in `controls.js`, `overlays.js`, `display.js`, `datepicker.js` and `ui.js`; import
them all from `ui.js`. Their browser side is `ui-runtime.js`, loaded by `shell.js` and inlined in
`SHELL_JS` after the shell's own script; it is also `window.chthUi` (`openDialog`, `closeDialog`,
`completeStep`, `scan`). Markup passed in as `body`, `content`, `panel`, `actions` or `icon` is
trusted HTML (the kit's own builders, or the page's escaped markup).

**Seeing it all:** `npm run kit:preview` writes `kit/preview/index.html` and `fa.html` (git-ignored):
every piece on one page, in English and in Persian, with the theme toggle.

### Keeping copies in sync

The **kit-sync** workflow (`.github/workflows/kit.yml`) checks out the public sites next to this
repo and runs `sync --check` against their default branches and `wtf/`, so it goes red until a kit
change is synced and merged there.

## Ideas: Google Tasks → issues → the bot → Claude

`.github/workflows/ideas.yml` runs `hub/scripts/ideas.mjs` hourly (or by hand from Actions, with
dry-run and announce switches). Only Google Tasks lists named exactly after a repo are read:
every task in a list called `chth.gym` becomes an `idea` issue in chth.gym. Other lists are never
fetched, and there are no `#tags`.

Each new issue is sent to you by the hub bot with four buttons:

| Button | What happens |
|---|---|
| 📝 Plan | label `claude:plan`: in the build queue, for a plan |
| 🔨 Build | label `claude:build`: in the build queue, to build |
| ✅ Done | the issue is closed as completed, and the sync ticks the task |
| 🗑 Delete | asks once more, then the sync deletes the task in Google and then the issue |

After every tap the hub starts the sync workflow, so the queue and Google catch up within a minute
or so. Ticking a task in Google still closes its issue, and closing an issue (or merging the PR
that closes it) still ticks the task. Deleting an issue needs admin rights on its repo: if the
token can't, the issue stays closed as not planned.

The **Build queue (Claude)** issue here lists every open `claude:plan` and `claude:build` issue,
oldest first, as `ready`, `pr-open` or `needs-info`. Nothing runs on a schedule: start your agent
when you want, and point it at that issue. A prompt that works:

> Read the open `claude:queue` issue in chethober/chth.hub. For each `[ready]` item under **Plans**,
> read the issue and its repo (README.md, CLAUDE.md, the code it touches) and post one comment with
> a plan: goal, approach, files, data changes, tests, risks, size. For each `[ready]` item under
> **Builds**, implement it (following an earlier plan comment if there is one) on a new
> `claude/issue-<number>-<slug>` branch, run the repo's checks until they pass, open a PR with
> "Closes #<number>" and label the issue `claude:pr-open`; if it's too unclear, comment questions
> and label it `claude:needs-info`. Never merge or push to main.

Press 🔨 Build on an idea after reading its plan to have it built.

**Setup, once** (works from a phone browser):

1. [Google Cloud console](https://console.cloud.google.com/) → new project → APIs & Services →
   Library → enable **Google Tasks API**.
2. OAuth consent screen → External → app name, your email → add yourself as a test user → then
   **Publish app** (otherwise the token dies after 7 days; the "unverified app" warning is fine).
3. Credentials → Create credentials → OAuth client ID → **Web application**, authorised redirect
   URI `https://developers.google.com/oauthplayground` → copy the client ID and secret.
4. [OAuth Playground](https://developers.google.com/oauthplayground) → ⚙️ → *Use your own OAuth
   credentials* → paste them → in the scope box type `https://www.googleapis.com/auth/tasks` →
   Authorize APIs → sign in → **Exchange authorization code for tokens** → copy the refresh token.
   (On a computer you can instead use a Desktop app client and `npm run ideas:auth`.)
5. [New fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new):
   owner chethober, **All repositories**, *Issues: read and write* (Metadata read comes with it),
   plus *Administration: read and write* if 🗑 Delete should really delete issues. Expiry as long
   as you're comfortable with.
6. The bot: pick a long random string as the ideas secret and add it to the hub Worker as
   `wrangler secret put SOURCE_SECRET_IDEAS`. Give the Worker a `GITHUB_TOKEN` secret that can
   change issues and start the sync: fine-grained, owner chethober, **All repositories**,
   *Issues: read and write*, *Actions: read and write* (it can be the same token as step 5 if
   you add Actions to it).
7. This repo → Settings → Secrets and variables → Actions → New repository secret:
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `IDEAS_GH_TOKEN`, and for the
   bot `HUB_URL` (the hub Worker's address) and `IDEAS_HUB_SECRET` (the secret from step 6).
8. Rename or create task lists after your repos, then Actions → Ideas sync → Run workflow with
   dry run ticked, check the log, and run it for real. Tick *announce open* once to have the bot
   send you the ideas that were already open.

## Tests

`npm test` runs the kit tests (languages, links, signing, sync), the hub Worker in Miniflare
the CHTH ID Worker (`id/`) in Miniflare against fake Google and Telegram, the hub Worker in Miniflare
against a fake Telegram and fake sites (ingest, replay protection, screens, order buttons,
pulls, alerts, digest, setup), the idea buttons (plan, build, done, delete), and the ideas sync planner (routing, create/close/tick, delete, queue).
