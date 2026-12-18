# Contributing to CHTH Cafe

Thank you for your interest in contributing to CHTH Cafe! We welcome contributions from the community.

## Getting Started

1. Fork [chethober/chth](https://github.com/chethober/chth)
2. Clone your fork and work in `apps/cafe`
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
# Start the dev server
pnpm --filter chth-cafe-manager dev

# Run type checking
pnpm --filter chth-cafe-manager typecheck

# Build for production
pnpm --filter chth-cafe-manager build
```

### Database Setup

```bash
pnpm --filter chth-cafe-manager db:seed
```

## Project Structure

```
├── src/
│   ├── components/    # React UI components
│   ├── db/           # Database schema, store, and seed data
│   ├── services/     # External service integrations (Telegram)
│   ├── utils/        # Utility functions
│   ├── App.tsx       # Main application component
│   ├── main.tsx      # Entry point
│   └── server.ts     # Hono API server (Cloudflare Worker)
├── scripts/          # Build and utility scripts
├── public/           # Static assets
└── wrangler.jsonc    # Cloudflare Workers configuration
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
