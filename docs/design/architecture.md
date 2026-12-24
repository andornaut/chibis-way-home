# Architecture

Typed data selects entity profiles, traits and tuning. ESLint enforces component layering. Phaser
stays at the scene boundary. Bosses take one perception snapshot per object per tick, decide from
seeded streams and act through registered abilities. Property tests and the acceptance batch pin
behaviour. Shared kits own reusable mechanisms.

Reference: [architecture](../../src/README.md#architecture),
[source layout](../../src/README.md#source-layout), [game data](../../src/README.md#game-data).

## Booleans

Every Boolean that can be omitted (optional parameters, option-object keys, optional props and
fields, config, CLI options, environment) defaults to false, so omitting it means false. Callers
that want true pass it explicitly; renaming to a positive word for the other state (flat instead
of lit: true, hidden instead of visible: true, manual instead of auto: true) or using an enum is
optional. Avoid no, disable, skip and without prefixes and double negatives. Out of scope:
required Booleans, computed values and state with no omission case, and external schemas
(TypeScript, npm, Cloudflare, DOM). Saved data (player settings, save files, stored records)
keeps its stored names or ships with a migration. An inversion changes docs, callers and tests
together and leaves outputs unchanged. Optional check callbacks and partial applicability maps,
where an absent check means no restriction (such as `accepts?()`, `available?()`, scene
readiness lookups, guard gates or an `applicable` record), stay as they are, as do CLI overrides
of a profile preset, such as the simulation's `--[no-]adaptive-jump`, where omission keeps the
preset.

Decisions and reasons: [Architecture](../summaries/architecture.md).
