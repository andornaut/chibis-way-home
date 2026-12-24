# Chibi's Way Home

[![Test](https://github.com/andornaut/chibis-way-home/actions/workflows/test.yml/badge.svg)](https://github.com/andornaut/chibis-way-home/actions/workflows/test.yml)

Help Chibi get home after Fert, his former best friend, mails him far away. A pixel-art platformer for landscape phone browsers and desktop. Built with [Phaser](https://phaser.io/) and TypeScript, and served as static files from [Cloudflare Workers](https://developers.cloudflare.com/workers/static-assets/).

## Playing

The [gameplay rules](gameplay/rules.md) and [gameplay targets](gameplay/playtesting.md#targets) describe play.

## Developing

Install the dependencies with `npm ci --ignore-scripts && npm run prepare`. Use `make check` for isolated lint, tests and builds, or `make build` to produce the Cloudflare Build Output in `.cloudflare/output/v1/`. See [development](docs/guides/development.md) for prerequisites, focused checks, native commands and container details.

## Deploying

The scheduled Delivery Kit runner gates, pushes and deploys local `main`. See [delivery](docs/reference/delivery.md) for the configuration and gate.

## Documentation

Start with the [documentation index](docs/README.md) for design, work items and the Art, Gameplay and Source references. The [summaries](docs/summaries/README.md) state the decisions that hold now and their reasons, by topic.
