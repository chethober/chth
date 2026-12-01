# Connect your own AI agent (MCP)

CHTH Gym runs an [MCP](https://modelcontextprotocol.io) server, so an AI agent you use (Cursor,
Claude Desktop, Claude Code, MCP Inspector, ...) can read and change **your own** gym account:
log a workout, adjust your weekly plan, review your history, update goals and reminders.

|  |  |
|---|---|
| Endpoint | `https://chth.space/mcp` |
| Transport | Streamable HTTP (`POST`, JSON responses, stateless) |
| Auth | `Authorization: Bearer chgym_...`, a grant token you create in the app |
| Protocol versions | `2025-06-18`, `2025-03-26`, `2024-11-05` |

## 1. Create a grant

1. Sign in to [chth.space](https://chth.space) with your CHTH account (Google or Telegram).
2. Open **Profile** and find the **Connect an agent** card.
3. Give it a name (for example "Cursor on my laptop"), pick the access level and expiry, and press
   **Create grant**.
   - **Read and write**: all tools.
   - **Read only**: only the tools that read; every tool that changes data is hidden and refused.
   - Expiry: 30 days, 90 days (default), one year or none.
4. Copy the token. **It is shown once**; only its hash is stored. The card also shows a config snippet
   ready to paste.
5. To cut an agent off, press **Revoke** on its grant. It stops working at once. You can have up to
   10 active grants (for example one per device or tool).

A grant belongs to your gym account and can only ever act as you. Grants are created and revoked
only from the signed-in web app: an agent token cannot create, list or revoke grants.

## 2. Add it to your client

### Cursor

`~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project):

```json
{
  "mcpServers": {
    "chth-gym": {
      "url": "https://chth.space/mcp",
      "headers": { "Authorization": "Bearer chgym_YOUR_TOKEN" }
    }
  }
}
```

### Claude Desktop

Claude Desktop starts local servers, so bridge to the remote one with
[`mcp-remote`](https://www.npmjs.com/package/mcp-remote). In `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "chth-gym": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote", "https://chth.space/mcp",
        "--header", "Authorization:${CHTH_GYM_AUTH}"
      ],
      "env": { "CHTH_GYM_AUTH": "Bearer chgym_YOUR_TOKEN" }
    }
  }
}
```

(Claude clients that support remote servers with custom headers can use the same `url` + `headers`
block as Cursor.)

### Claude Code

```bash
claude mcp add --transport http chth-gym https://chth.space/mcp \
  --header "Authorization: Bearer chgym_YOUR_TOKEN"
```

## Tools

Exercise ids come from `search_exercises`; routine and workout ids from the list tools. Weights are
kilograms. Tools marked **write** need a read and write grant.

| Tool | | What it does |
|---|---|---|
| `get_profile` | read | Account name, body metrics, level, goal, targets, reminder time, last 30 check-ins |
| `get_dashboard` | read | Streak, totals, top muscles, recent workouts, latest PRs, workout in progress |
| `get_workout_history` | read | Completed workouts with sets (`limit`) |
| `get_workout` | read | One workout by id |
| `get_active_workout` | read | The workout in progress, if any |
| `get_last_sets` | read | Last sets per exercise, for progressive overload |
| `get_personal_records` | read | PRs with estimated 1RM |
| `get_volume_progression` | read | Daily volume over N days |
| `get_muscle_recovery` | read | Recovery state and weekly sets per muscle |
| `list_routines` / `get_routine` | read | Saved routines |
| `get_weekly_plan` | read | Routines per weekday (0 = Saturday) |
| `get_daily_logs` | read | Daily weight / water / notes |
| `search_exercises` / `get_exercise` | read | Exercise library lookup |
| `get_workout_suggestions` | read | Suggested programs for the profile (BMI, goal, level) |
| `get_reminder_settings` | read | Telegram reminder switch and time |
| `log_workout` | **write** | Log a finished workout in one call (start, all sets, finish; can backdate up to 14 days) |
| `start_workout` / `log_set` / `finish_workout` | **write** | Live workout flow |
| `delete_set` / `discard_workout` | **write** (destructive) | Remove a set or a whole workout |
| `create_routine` / `update_routine` / `delete_routine` | **write** | Manage saved routines |
| `import_program` | **write** | Save a suggested program as a routine |
| `set_weekly_plan` | **write** | Replace the weekly plan |
| `update_profile` | **write** | Body metrics, level, goal, weekly targets |
| `log_daily_checkin` | **write** | Weight, water, notes for a day |
| `set_reminders` | **write** | Telegram reminder on/off and time (through CHTH ID) |

Tools carry MCP annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`) so clients can ask
for confirmation before risky calls.

## Security and limits

- **User-scoped grants only.** A token maps to one gym user; every tool runs the app's own `/api`
  route as that user, so ownership checks, validation and personal-record logic are the same as in
  the app. No service-role secret, database credential or CHTH ID secret ever reaches a client.
- **Tokens are stored hashed** (SHA-256) and can be revoked or expire. The web API ignores them: they
  open `/mcp` and nothing else.
- **Rate limits** per grant: 60 tool calls and 20 changes per minute. Over the limit, the tool answers
  with an error that says when to retry.
- **Audit log.** Each tool call is recorded in `mcp_audit` (grant, tool name, outcome, duration; never
  arguments or results) and kept 30 days. The grant list shows when each was last used.
- Inputs are validated against the schema each tool advertises; lengths are capped like the app's own.
- Reminder changes send Telegram messages to your phone, so agents are told to change them only when
  asked.

## Operations

- **Migration**: `0012_mcp_grants.sql` (tables `mcp_grants`, `mcp_audit`). The deploy workflow applies
  migrations; locally run `npm run d1:migrate:local`.
- **Secrets**: none new. Signing in and reminders keep using the existing CHTH ID configuration.
- The cron trigger (`*/15 * * * *`) also prunes audit rows older than 30 days.

## Try it locally

```bash
npm install
npm run d1:migrate:local
npm run dev                          # http://localhost:8787
node scripts/mcp-dev-grant.mjs write # prints a token for a demo user in the LOCAL database
```

Signing in with CHTH ID does not work locally (no `SOURCE_SECRET_GYM`), so the script inserts the demo
user and grant into the local D1 database. Then:

```bash
TOKEN=chgym_...   # from the script
curl -s http://localhost:8787/mcp -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'

npx @modelcontextprotocol/inspector   # transport: Streamable HTTP, URL: http://localhost:8787/mcp,
                                      # header: Authorization: Bearer <token>
```

Point Cursor at it with `"url": "http://localhost:8787/mcp"`. `npm test` includes `tests/mcp.test.cjs`
(grants, protocol, read-only grants, validation, rate limit, revocation).

## Design notes

- Stateless Streamable HTTP: each `POST` is answered with one JSON body (or `202` for notifications);
  `GET /mcp` returns 405 (no server-initiated stream) and there are no sessions to manage.
- Tools call the app's routes in-process with `app.fetch`. The grant's owner is attached to that
  internal `Request` object (a `WeakMap` in `src/auth/session.ts`), so a client cannot claim an
  identity through a header or cookie.
- Not included yet: OAuth for MCP (clients that only support OAuth cannot connect; bearer-header
  clients such as Cursor, Claude Code and `mcp-remote` can).
