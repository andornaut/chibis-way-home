# Delivery reference

[Reference index](README.md)

## Scheduled delivery

[delivery-kit](https://github.com/andornaut/delivery-kit) ships local `main` on the `cron` schedule in [`delivery-kit.json`](../../delivery-kit.json). Each departure runs the `gate` commands, `make typecheck` and `make smoke`, in a worktree of the exact `main` HEAD. Both run in the isolated check container: `typecheck` runs TypeScript and `smoke` runs the boot, entry, Boot scene and Pause menu Vitest files. The departure then pushes that commit and waits for every other push workflow run on that commit to pass, including the full lint and test; the Test workflow builds too unless the delivery workflow is admitted to build that commit. The protected [delivery workflow](../../.github/workflows/delivery-artifact.yml) builds that commit and deploys its Cloudflare Build Output with `cf` to the account pinned by `accountId` in [`cloudflare.config.ts`](../../cloudflare.config.ts). A departure starts only while the one-minute load is below twice the host's CPU count (Delivery Kit's default `loadLimit`); otherwise it re-checks the load every minute for up to 15 minutes after its slot, then skips that slot. Deployment is skipped when every path changed in the pushed range matches `deploy.skipPattern` (Markdown files, `art/` except `art/icons/`, and `gameplay/`). Pushes and deployments are not made by hand.

## Site routing

The `domains` entry in `cloudflare.config.ts` serves the custom domain.

Decisions and reasons: [Checks and delivery](../summaries/checks-and-delivery.md).
