---
title: Checks and delivery
read-when: You change a check, a container, CI, a kit version, hosting, the home page or how main is shipped
updated: 2026-12-26
---

## Current state

Checks run in capped containers through Make, locally and in CI. Delivery Kit gates local `main` every hour, pushes it, waits for CI and lets the hosted workflow build and deploy it. The site is static files with a security policy per page. Commands are in the [development reference](../reference/development.md) and the departure in the [delivery reference](../reference/delivery.md).

## Decisions

### Checks

- Make and CI run the same recipes in the same image (cwh-0012).
- A check container runs as UID 19001 on a read-only root, with at most four CPUs (cwh-0012) and 4 GiB ([Containers](../reference/development.md#containers)).
- A check container starts only while the one-minute load is below twice the CPU count; load is the only admission test (cwh-0012, cwh-0375).
- A change only under `docs/` skips the Test job. A change that cannot be classified runs it, because a skipped job passes as a required check (cwh-0026). The `Changes` job is a required check itself, so renaming it blocks merges (cwh-0026).

### Delivery

- Nobody pushes `main` or deploys by hand; a departure ships the exact commit that it gated (cwh-0015).
- Failures are fixed forward, not reverted (cwh-0015).
- Deployment is skipped when a push changes only Markdown, `gameplay/` or `art/` outside `art/icons/` ([Delivery](../reference/delivery.md)).

### Dependencies and hosting

- Game Kit and Art Kit are pinned, published releases, resolved through package exports without source aliases (cwh-0011). Workflows pin Delivery Kit by commit, all at one revision (cwh-0367, `.github/workflows/`).
- The site is static assets with no Worker script, because the game needs no server code (cwh-0001).
- The home page holds the hero with Play before Install, then About and Controls, without a navigation bar or footer (cwh-0340, cwh-0342).
- Each page has its own Content-Security-Policy, with its inline blocks hashed at build time (cwh-0001).
- The playable game loads no analytics; only the surrounding website may. Its pages are served with `no-transform`, so that the host cannot inject a beacon (cwh-0270, [Security headers](../../src/README.md#assets-and-build)).

## Limits

- The user decided not to measure performance on a phone and dropped a target for frame times. Long frames in software rendering did not appear on a real GPU (cwh-0338).
