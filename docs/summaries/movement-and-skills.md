---
title: Movement and skills
read-when: You change Chibi's physics, his reaches, a skill or how skills are granted
updated: 2026-12-24
---

## Current state

Chibi walks, jumps and flutters on a grid of 12 px tiles, tuned to fixed reaches that every stage is built to. Gift rooms lend Dash, Double jump and Speedy for the current zone, one selected at a time or none. The rules are in [Movement and skills](../../gameplay/movement.md); values are in `src/data/bird.ts` and `src/data/skills.ts`.

## Decisions

### Reaches and jumps

- Without a skill, a ledge at a reach is always makeable and one tile beyond it never is: 3 tiles for a short press, 6 for a full jump and 17 across with a running jump and flutter. A physics change must keep these, because required routes rely on them (cwh-0029).
- Every jump has one decelerating ascent. A release blends towards a lower apex, with no velocity snap, reboost or pause at the top (cwh-0029).
- Neutral input brakes with its own acceleration, `brakeAccel` (cwh-0029).

### Skills

- No ordinary required route needs a skill (cwh-0046).
- There is no life counter or extra-life mechanic (cwh-0046).
- Dash is a short committed burst with a cooldown and one air dash (cwh-0046). It grants no invulnerability ([Use and dash](../../gameplay/rules.md#screen-and-controls)).
- Double jump adds one airborne jump at half the first jump's rise (cwh-0046).
- Speedy raises running and airborne control speed by 20% and changes neither the jump nor Dash (cwh-0046).
- A grant never selects its skill, the first one included (cwh-0250). Tapping the selected skill turns it off (cwh-0252).
- Skill icons keep one size in every state (cwh-0046).
- Skills last for the zone visit: entering a stage in another zone or confirming Restart clears them, while retries and Continue keep them (cwh-0332).

## Limits

- The rule is that the skill discs stay visible during barks (cwh-0206, [Skill controls](../../gameplay/movement.md#chibi)), but the code hides them while a bark shows or waits (`src/scenes/ZoneScene.ts`).
- The values in `src/data/bird.ts` are starting values to tune within the fixed reaches ([`src/data/bird.ts`](../../src/data/bird.ts)).
