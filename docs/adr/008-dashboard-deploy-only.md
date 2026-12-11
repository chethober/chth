# ADR-008: The dashboard is the only way to deploy

Date: 2026-12-11
Status: Accepted

## Context

A business runs on a tenant-node (or, until parity, on the standalone cafe or gym worker). The chth.app onboarding flow in `apps/chth-app` (`POST /api/onboarding/deploy`) is the deploy path.

Café Cloud, the worker that lived in `apps/cafe/control-plane`, and `apps/cafe/scripts/deploy-control-plane.mjs` are deleted (#4). Recover them from git history if a later dashboard deploy needs the Cloudflare or OAuth helpers. There is no self-serve control plane in the tree.

The gym marketing landing in `apps/gym/src/frontend/landingUi.ts` is still in the product app. It is not a deploy control plane. "Deploy to Cloudflare" buttons in archived-repo READMEs are not a supported path.

## Decision

- The only deploy path for any CHTH business app is the chth.app dashboard (`apps/chth-app`).
- Do not add a control plane, a one-click deploy button, a `deploy.workers.cloudflare.com` link, or a root GitHub workflow that deploys cafe, gym, store, or service on their own.
- `apps/cafe/control-plane/` and `apps/cafe/scripts/deploy-control-plane.mjs` are already gone. Do not restore them.
- Do not treat the gym marketing landing as a deploy path.
- Product surfaces stay: the cafe menu, daily panel, and admin; the gym tracker. Those are the app, not the marketing page.
- Standalone production deploys that already exist keep running until ADR-003 parity. This record stops new self-serve paths. It does not undeploy a live worker.

## Consequences

- #7 designs dashboard deploy for chth.app and does not revive Café Cloud.
- `deploy:control-plane` is gone. `apps/cafe` still has a `deploy` script so Cheth can operate the standalone app (ADR-003). New businesses come through the dashboard. Do not document that script as the path for a new business.
