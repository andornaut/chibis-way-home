---
title: Stages and layouts
read-when: You change stage assembly, chunks, zones, rooms, difficulty or the pool of layouts
updated: 2026-12-26
---

## Current state

The V1 route has six zones and twenty-one stages. Each stage is a fixed start chunk, a seeded middle drawn from its zone's certified pool and, outdoors, its connectors, and a fixed finish chunk; an encounter stage adds its one arena in the middle's second half. A fresh entry draws a new layout and a retry keeps it. Doors lead to optional rooms. The rules are in [Stages and routes](../../gameplay/stages.md), the targets in [Targets](../../gameplay/playtesting.md#targets) and the implementation in [Stages](../../src/README.md#stages).

## Decisions

### Assembly

- A chunk is 60 columns wide, with matching seam heights and a clear seam, so that any two that match can join (cwh-0034).
- The middle never repeats a chunk twice in a row and avoids the zone's two latest stage entries while a layout fits (cwh-0034). When a needed step has only avoided chunks, the one avoided least recently stays ([Chunks](../../gameplay/stages.md#chunks)).
- Chunks that every layout of a stage needs, such as the only connector for a seam step, are never avoided; the whole pool is used only when no layout fits (cwh-0303).
- An outdoor stage holds at most one loop. Every seam step that all its layouts take has two connectors, so that its first middle chunk varies between entries; the deep descent and deep ascent before City boundary's arena have one each (cwh-0305, `src/data/chunks.ts`).
- Each zone draws difficulty grades by its own shares, so that later zones are harder even where the bands match (cwh-0034).
- An ordinary clear aims at about 60 seconds, or 90 on an Apartment floor (cwh-0034).

### Challenge

- Judge variety by the action that the primary route requires, not by chunk IDs or skins (cwh-0043).
- The primary route never has more than one screen of flat travel without a challenge (cwh-0043).
- Horizontal ferry crossings have 18 to 22-tile gaps, beyond the 17 tiles of an ordinary running jump (cwh-0043).
- The route uses ledges and cliffs, not ladders ([Stages](../../gameplay/stages.md#stages)).
- Each zone aims at 35 or more physically distinct certified layouts (cwh-0329). Aliases, seeds and boss arenas do not count ([Targets](../../gameplay/playtesting.md#targets)).
- A new layout needs an ordinary proof without skills (cwh-0065); legacy certificates stay eligible but do not count towards the 35 (cwh-0320). A route proof gets 600 ticks unless the user approves an exception ([Method](../../gameplay/playtesting.md#method)).
- Prove new pairs with `npm run pairs -- propose` and its `--profile ordinary`, which writes a scratch proposal, not the list: in a zone whose list still holds a legacy entry, `certify` proves new entries with the skill-capable profile, which does not count towards the 35 (cwh-0368, `newEntryProofProfile` in `src/testing/selectedCertification.ts`).

### Route

- In the first five zones, stage one introduces the antagonist, stage two has no boss and stage three holds the encounter (cwh-0037).
- In Apartment, Fert is absent from Lobby, Restaurant and Pool, is introduced in Spa, and has encounters on Residential floors and Penthouse (cwh-0044).
- Each Apartment floor is its own stage with one checkpoint and an automatic upper exit (cwh-0044).
- The route is linear, without forks or laps (cwh-0035).

### Rooms

- A door leads only to a room, never out of a stage (cwh-0096). Outdoors it sits in a larger building on the door's world plane; indoors it uses the walls and trim (cwh-0033, [Rooms](../../gameplay/stages.md#rooms)).
- City boundary's door slot is in its fixed start chunk, not in the random middle (cwh-0073, `startDoors` in `src/data/zones.ts`).
- A gift is saved on entry to its room, before any dialogue (cwh-0033).
- The gift that City boundary draws, or none, changes only its door and building, not its chunks, objects or encounter, so that one certified approach covers every draw (cwh-0332, `src/sim/cityGiftEncounter.test.ts`).
- A zone with three stages draws two gifts, and Apartment draws three, afresh for each zone visit (cwh-0332).

## Limits

- The clear-time targets are not calibrated; only four clears by the user are recorded ([Reported playtimes](../../gameplay/playtesting.md#reported-playtimes)).
- The Blue module `city-roof-ledge-ascent` stays out of the pool, because its pair did not clear within the route budget (cwh-0073).
- A layout shifted as a whole does not count as distinct, but the test that enforces the 35 counts it (cwh-0320, `src/testing/pairCertify.test.ts`).
- The park is a debug prototype outside the route (cwh-0092).
