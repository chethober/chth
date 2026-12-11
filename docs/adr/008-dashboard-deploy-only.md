# ADR-008: The dashboard is the only way to deploy

Date: 2026-12-11
Status: Accepted

## Context

A business runs on a tenant-node (or, until parity, on the standalone cafe or gym worker). Today there are extra ways to deploy:

- The chth.app onboarding flow in `apps/chth-app` (`POST /api/onboarding/deploy`).
- Café Cloud, the control plane in `apps/cafe/control-plane`, a marketing site plus a one-click deploy into the owner's Cloudflare account. It serves the chth.cafe landing page.
- The gym marketing landing in `apps/gym/src/frontend/landingUi.ts`, and deploy scripts in both apps' READMEs and nested workflows.
- "Deploy to Cloudflare" buttons aimed at the archived GitHub repos.

Cheth decided on 2026-12-11 that cafe, gym, store, and service deploy only from the chth.app dashboard. Marketing landing pages for cafe and gym are removed. There is no per-app one-click deploy and no self-serve control plane outside the dashboard.

Removing the landing pages in this pull request is not safe: `apps/cafe/tests/control-plane.test.mjs` and `apps/gym/tests/landing.test.cjs` assert that HTML, and the control plane is a separate Worker with its own schema. The decision is recorded now. The deletion is a follow-up.

## Decision

- The only deploy path for any CHTH business app is the chth.app dashboard (`apps/chth-app`).
- Do not add a control plane, a one-click deploy button, a `deploy.workers.cloudflare.com` link, or a root GitHub workflow that deploys cafe, gym, store, or service on their own.
- Marketing landings to remove in the follow-up (not in this PR):
  - `apps/cafe/control-plane/` (landing, OAuth connect, and self-serve deploy)
  - `apps/cafe/scripts/deploy-control-plane.mjs`
  - `apps/gym/src/frontend/landingUi.ts` and the landing branch in `apps/gym/src/frontend/html.ts`
  - Deploy sections and Cloudflare buttons in `apps/cafe/README.md` and `apps/gym/README.md`
- Product surfaces stay: the cafe menu, daily panel, and admin; the gym tracker. Those are the app, not the marketing page.
- Standalone production deploys that already exist keep running until ADR-003 parity. This record stops new self-serve paths. It does not undeploy a live worker.

## Consequences

- #7 designs dashboard deploy for chth.app and does not revive Café Cloud.
- The follow-up that deletes the landings updates the tests in the same PR and leaves the product UI green.
- `apps/cafe` scripts `deploy` and `deploy:control-plane` still exist so the current package keeps typechecking. Do not document them as a supported path. ADR-003's apps stay operable for Cheth; new businesses come through the dashboard.
