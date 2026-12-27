---
title: Architecture
read-when: You add a module, move code between folders, use randomness or change the behaviour pipeline
updated: 2026-12-26
---

## Current state

Typed data selects behaviour that code implements. `src/` is layered in bands, and Phaser stays in the scenes. Zone and boss steps are pure functions of their inputs with seeded random streams. The details are in [Architecture](../../src/README.md#architecture) and [Source layout](../../src/README.md#source-layout).

## Decisions

- Outside the tests, a module imports only its own group and lower layers of `SOURCE_BANDS` (`eslint.config.mjs`), and another folder only through its `index.ts`, except `data` (cwh-0014, cwh-0310).
- Outside the tests, a module of `src/` stays within 500 lines and a function within 150. Larger ones have a ceiling in `SIZE_CEILINGS` that only falls; the data value files are exempt, because they grow with authored content (cwh-0310, `eslint.config.mjs`).
- Only `src/scenes/` and `src/game.ts` import Phaser or a scene, so that logic, layout and data are tested without a renderer (cwh-0014, [Phaser boundary](../../src/README.md#source-layout)).
- `Math.random`, `Date` and `performance` are barred from the Foundation, Model, Saving and Presentation bands, so that runs can be replayed. The only exceptions are the sites in `AMBIENT_SITES` (cwh-0013, [Behaviour pipeline](../../src/README.md#data-driven-entities)).
- Stage planning and encounters go through pure entry points: `planStage` turns a stage request into a plan for play, previews and the simulator (cwh-0301). `stepEncounter` steps a behaviour-driven object, and `settleEncounter` applies deaths and door escapes after the step, and activation between ticks (cwh-0302, cwh-0315). Pass a new input in explicitly, so that a result depends only on what it was given.
- Bosses perceive once per tick, decide from named seeded streams and act through an explicit ability table (cwh-0013).
- Each timed hazard query has its own budget, so that its answer depends only on what was asked, not on earlier queries in the tick (cwh-0313).
- Each object draws from streams named by zone seed, purpose, area, attempt and object, never from `seed + attempt`, so that no two attempts share draws and a draw added under one name does not shift another. A retry advances the attempt, so it draws anew (cwh-0315, `src/rules/zone/zoneStreams.ts`).
- Stage planning returns `nothing-fits` with its reason when no layout fits, and an admission test names its refusal (cwh-0315). An exact search that exceeds its bounds gives way to the class search, which throws at its own node limit, because it has not shown that nothing fits (`src/rules/stage/assemble.ts`, cwh-0385).
- Property tests and `make acceptance` pin stage plans and boss behaviour. Apart from the traces in the certified lists, recorded plan or behaviour hashes are allowed only as a temporary scaffold for a refactor with identical output (cwh-0307, [Pins and acceptance](../../src/README.md#pins-and-acceptance), [Stages](../../src/README.md#stages)).
- Phaser is bundled without the Canvas renderer, the sound manager and unused namespaces. `phaserBuild.test.ts` fails when the game uses something that `PHASER_BUILD` omits (cwh-0006).
- The built game carries only the fields it reads from the certified layouts; the verification fields stay in `src/data/certified/`, where the tools, the tests and the development server read them (cwh-0260, `src/build/certifiedPools.ts`).
- The art gallery and the tuning page are development server pages; the build leaves them out, so that players download only what the game uses (cwh-0259).
- A Boolean that can be omitted defaults to false, so that omitting it always means the same. Optional checks, partial applicability maps and overrides of a profile preset are exempt ([Booleans](../design/architecture.md#booleans), cwh-0370).

## Limits

- The game has no sound; adding it means restoring sound in `PHASER_BUILD` and listing it in `SOUNDS` and setting `SOUND_FORMAT` in `src/pwa/cachePolicy.ts` (cwh-0006).
