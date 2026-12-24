# Tooling

Make and CI use the isolated recipes in `tests/container/check`. Local checks start below
one-minute load of twice the CPU count, with at most four CPUs and 4 GiB. Vite builds the Cloudflare Build Output into `.cloudflare/output/v1/`. The scheduled
Delivery Kit runner gates, pushes and deploys reviewed main. Shared kits are pinned releases.

Reference: [developing](../../README.md#developing), [deploying](../../README.md#deploying),
[assets and build](../../src/README.md#assets-and-build), [dev tools](../../src/README.md#dev-tools).

Decisions and reasons: [Checks and delivery](../summaries/checks-and-delivery.md).
