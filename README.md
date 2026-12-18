<div align="center">

# CHTH

**chth.app** — identity, a business dashboard, and four verticals: cafe, gym, store, and service booking. Ads are how the platform is paid.

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20KV%20%2B%20R2-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![pnpm](https://img.shields.io/badge/pnpm-workspaces-F69220?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)

[**chth.app**](https://chth.app) · [**chth.ad**](https://chth.ad) · [**@chethober**](https://t.me/chethober)

</div>

---

## What's inside

| Path | Role |
|---|---|
| `apps/chth-app` | Dashboard and onboarding. Deploy a business from here. Smart links: `/l/:code`, `/q/:code`. |
| `apps/tenant-node` | The business Worker: public, Daily, and admin PWAs, core, and the four verticals. |
| `modules/cafe` `gym` `store` `service` | Vertical packages. Service is online booking for services, salons, and rooms. |
| `apps/chth-id` | Identity handlers. The public URL is `https://chth.app/id`. |
| `apps/chth-ad` | Ad network. |
| `apps/chth-hub` | Ops bot and kit builder. |
| `apps/cafe`, `apps/gym` | Standalone apps that stay live until the modules match them. |
| `packages/*` | Shared types, auth helpers, UI, kit, and `@chth/module-sdk`. |

Architecture, ADRs, and the module guide: [ARCHITECTURE.md](./ARCHITECTURE.md), [docs/README.md](./docs/README.md).

## Quick start

Node 22. One lockfile: `pnpm-lock.yaml`. Install, local D1, and the dev servers: [local development](./docs/guides/local-dev.md).

```bash
pnpm install
pnpm typecheck
pnpm build
pnpm test
```

---

<div align="center">

Built by [**@chethober**](https://github.com/chethober) · Cloudflare Workers

</div>
