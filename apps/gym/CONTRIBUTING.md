# Contributing to CHTH Gym

Thank you for your interest in contributing to CHTH Gym! We welcome contributions from the community.

## Getting Started

1. Fork [chethober/chth](https://github.com/chethober/chth)
2. Clone your fork and work in `apps/gym`
3. Install from the repo root: `pnpm install`
4. Create a new branch: `git checkout -b feature/your-feature-name`

Setup, D1, and the dev server: [local development](../../docs/guides/local-dev.md).

## Development

### Prerequisites

- Node.js 22
- pnpm 12
- A Cloudflare account when you touch remote D1 or KV. Local D1 does not need one.

### Local Development

```bash
pnpm --filter chth-gym dev
pnpm --filter chth-gym typecheck
pnpm --filter chth-gym d1:migrate:local
```

## Project Structure

```
├── migrations/          # D1 database migrations
│   ├── 0001_initial_schema.sql
│   ├── 0002_seed_exercises.sql
│   └── 0003_user_profile_and_daily_logs.sql
├── src/
│   ├── auth/           # CHTH identity sign-in and sessions
│   ├── db/             # D1 database queries
│   ├── frontend/       # SPA frontend (HTML, Tailwind, JS)
│   ├── routes/         # API route handlers
│   ├── types.ts        # TypeScript interfaces
│   └── index.ts        # Main Hono worker entry point
├── scripts/            # Build and utility scripts
├── public/             # Static assets (GIFs, etc.)
└── wrangler.jsonc      # Cloudflare Workers configuration
```

## Code Style

- TypeScript strict mode
- Tailwind CSS for styling
- Functional components with hooks
- Follow the existing code patterns

## Pull Requests

1. Ensure your code passes `pnpm typecheck`, `pnpm build`, and `pnpm test` from the repo root
2. Write clear commit messages
3. Update documentation if needed
4. Keep PRs focused on a single feature or fix
5. Describe the motivation for the change in the PR description

## Reporting Issues

Please use the [issue tracker](https://github.com/chethober/chth/issues) on `chethober/chth` to report bugs or request features. Include:

- A clear description of the issue
- Steps to reproduce
- Expected vs actual behavior
- Your environment (Node version, OS, browser)

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
