# Development reference

[Reference index](README.md) · [Development guide](../guides/development.md)

Run commands from the repository root.

## Commands

Make commands need Docker whose `docker build` supports `--resource`; the container runner exits 2 without it. CI installs Docker 29.10.2 and Buildx 0.39.1. Native development commands use Node 26.15.1 from `.nvmrc`, dependencies installed with `npm ci --ignore-scripts && npm run prepare` and ShellCheck 0.12.0 on `PATH`. Make runs the project recipes in `tests/container/check` inside the custom dependency image used by CI. The native check scripts call those recipes in the current environment, including inside a check container.

| Command                                     | Does                                                                                                             |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `make check`                                | Run the lint, test and build categories in isolated containers, without exporting generated files                |
| `make lint`                                 | Type-check, then check ShellCheck 0.12.0, Prettier, ESLint, the source layers and Markdownlint                   |
| `make test`                                 | Run Vitest with four workers, then verify certified lists with the 20-second sample                              |
| `make build`                                | Build with Vite and validate the art receipt (`--validate`), then replace the ignored host `.cloudflare/output/` |
| `make typecheck`                            | Type-check with TypeScript in an isolated container (delivery gate)                                              |
| `make smoke`                                | Run the boot, entry, Boot scene and Pause menu Vitest files in an isolated container (delivery gate)             |
| `make acceptance`                           | Check each admitted boss arena and connector route against its acceptance targets                                |
| `npm run test:game-kit`                     | Run the boss traversal goals and Boot scene suites in the isolated Make container                                |
| `npm run check`                             | Run the lint, test and build recipes in the current environment                                                  |
| `npm run typecheck`                         | Type-check with TypeScript                                                                                       |
| `npm run lint`                              | Check ShellCheck 0.12.0, Prettier, ESLint, the source layers and Markdownlint                                    |
| `npm test`                                  | Run Vitest with four workers, then verify certified lists; `npm test -- <arguments>` forwards to Vitest          |
| `npm run build`                             | Build with Vite                                                                                                  |
| `npm run pairs -- verify --sample-ms 20000` | Verify certified chunk lists with the 20-second sample                                                           |
| `node art/tools/build.ts --check`           | Check art reproduction                                                                                           |
| `node art/tools/build.ts --validate`        | Fail when `art-validation.json` no longer matches the declared inputs and shipped files; runs no producer        |
| `node art/tools/build.ts --plan`            | Print as JSON the sets a regeneration would rebuild; runs no producer                                            |
| `node art/tools/build.ts --regenerate`      | Rebuild the sets with changed inputs or outputs and update `art-validation.json`                                 |
| `node art/tools/build.ts --regenerate-all`  | Rebuild every set and rewrite `art-validation.json`                                                              |

## Containers

Make checks require a one-minute load below twice the CPU count (`nproc`), cap containers at four CPUs and 4 GiB, and run as UID 19001. Direct writable `exec` uses the host UID and GID. `ARGS` on the Make command line filters Vitest within `make test` (`make test ARGS=src/rules`); an `ARGS` environment value is ignored, and `CHECK_NETWORK_LINT=bridge` gives `make lint` network access. CI uses Make for the custom Docker image. The container runner accepts lower `CHECK_MEMORY` limits and rejects limits above 4 GiB. `./tests/container/run exec <command>` runs a native command in a container that mounts the checkout writable, without `.git`, with network access. All worktrees of the repository share one `local-check` image tag. Each source snapshot prints a `source-snapshot` JSON line with its phase, file count and timings to stderr.

The custom image (`tests/container/Dockerfile`) has two stages. The `toolchain` stage pins its `node` and ShellCheck base images by digest, takes `NODE_VERSION` from `.nvmrc` through the Makefile, fails to build when the base image holds a different Node version and holds no project file, so dependency changes leave its layers cached. The `check` stage, which Make builds, adds the lockfile's dependencies in `/opt/check/node_modules` for `tests/container/check` to copy into a work copy without `node_modules`. Moving to another Node release changes `.nvmrc`, the Dockerfile's default `NODE_VERSION` and digest, and `engines.node` in `package.json` and the lockfile together, then refreshes the art receipt, which records `.nvmrc` and the package files.

## Native tools

`npm run preview` builds the site before starting Vite preview. Open `/play/` for the game. Other native tools include `npm run dev`, `npm run format`, `npm run reaches`, `npm run simulate -- --help` and `npm run test:game-kit` (the game-kit wiring tests that game-kit's release proof runs after `npm run typecheck`). Runtime documentation is in [source reference](../../src/README.md).

## Dependency workarounds

WORKAROUND: The `markdownlint-cli2@0.25.0` subtree pins [KaTeX](https://github.com/advisories/GHSA-238p-pmpm-9mq7) `0.19.1` and markdownlint `0.42.2`, which brings in a fixed [re2js](https://github.com/advisories/GHSA-gg6h-894w-4m9c). A global override holds [markdown-it](https://github.com/advisories?query=markdown-it) at `15.0.3`, its first release past the open advisories, so no dependent resolves an earlier release. Remove each override when its upstream dependency range supports the fixed version. Chibi uses Game Kit’s import-x boundary configuration, which keeps cycle detection and restricted paths enabled.

## Site pages

The site's HTML pages are in `pages/`, each at its URL's path (`pages/index.html` is `/`, the home page, and `pages/play/index.html` is `/play/`, the game).
