# Delivery reference

[Reference index](README.md)

## Scheduled delivery

[delivery-kit](https://github.com/andornaut/delivery-kit) ships local `main` on the `cron` schedule in [`delivery-kit.json`](../../delivery-kit.json). Each departure runs the `gate` commands, `make typecheck` and `make smoke`, in a worktree of the exact `main` HEAD. Both run in the isolated check container: `typecheck` runs TypeScript and `smoke` runs the boot, entry, Boot scene and Pause menu Vitest files. The departure then pushes that commit and waits for every other push workflow run on that commit to pass, including the full lint and, unless the push changes only `docs/`, the full test; the Test workflow then builds too unless the delivery workflow is admitted to build that commit. The protected [delivery workflow](../../.github/workflows/delivery-artifact.yml) builds that commit and deploys its Cloudflare Build Output with `cf` to the account pinned by `accountId` in [`cloudflare.config.ts`](../../cloudflare.config.ts). A departure starts at its slot whatever the host's load, but a check container refuses to start at a [high load](development.md#containers), which fails the gate. No scheduled departure gates that commit again; `delivery ship` retries it without a new commit. Deployment is skipped when every path changed in the pushed range matches `deploy.skipPattern` (Markdown files, `art/` except `art/icons/`, and `gameplay/`). A range that changes only `docs/` also skips the gate when no deployment is pending. Pushes and deployments are not made by hand.

## Site routing

The `domains` entry in `cloudflare.config.ts` serves the custom domain.

Decisions and reasons: [Checks and delivery](../summaries/checks-and-delivery.md).
