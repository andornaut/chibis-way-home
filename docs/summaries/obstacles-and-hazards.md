---
title: Obstacles and hazards
read-when: You add or change a hazard, a moving platform, a timed obstacle or its drawing
updated: 2026-12-24
---

## Current state

Red edges mark terrain that kills. Movers, timed obstacles and one signature obstacle per zone sit between places where Chibi can watch and stand. Obstacles are shared engine pieces configured in data, although a zone's pool may hold one that no other zone uses. The rules are in [Objects](../../gameplay/stages.md#objects) and [Stages](../../gameplay/stages.md#stages); durations are in `src/data/obstacleBehaviours.ts` and `src/data/obstacleTuning.ts`.

## Decisions

### Red contact

- Lethal terrain carries a solid red strip 4 px thick on any of its sides (cwh-0036, cwh-0137). There are no spikes ([Edge hazards](../../gameplay/stages.md#stages)).
- Only actual red contact shakes the world. With Reduced motion, a steady border replaces the shake (cwh-0036).
- Every valley on the route has a physical floor, red unless a miss is meant to be recoverable, so that a fall ends on something visible (cwh-0036).
- Water is decoration and never a hazard (cwh-0036).
- Animals carry no permanent red outline, although a boss's body is lethal (cwh-0036, cwh-0040). The outline shows only during a tell ([Attack tells](../../gameplay/bosses.md#boss-behaviour)).

### Timed obstacles

- Every obstacle has a place to watch it from, a refuge and an ordinary crossing without a skill (cwh-0047).
- A timed hazard's drawn phase always matches its contact phase (cwh-0047).
- Only Chibi's landing cracks a crumbling support; bosses, movers and projectiles never do (cwh-0047).
- A crumbled support returns only once nothing overlaps it (cwh-0047).

### Zone obstacles

- Each zone has one: the crosswalk (Blue cityscape), gantry crane (Industrial outskirts), windmill (Countryside), gusts (Woodland), awnings (Home city) and chandelier (Apartment). Each fills a chunk's right half and has a lookout half to watch it from; only the crosswalk always follows its lookout (cwh-0051, `src/data/modules/index.ts`).
- Bosses never ride or perch on them, and a retry or area entry resets them (cwh-0051).
- The crosswalk, crane, windmill and chandelier routes have user-approved exceptions to the route budget, recorded in their tests; the crosswalk's waits for the start of Walk (cwh-0051).

### Forced transit

- Only a ride with authored, certified metadata is forced, and only boarding from a listed bank starts protection. An unknown ride state never certifies it (cwh-0048).
- Protection holds back only Pebble's new swoops and drop bursts, until a safe forward exit or refuge is offered or Chibi reaches safe ground. Committed attacks, projectiles, bodies and red hazards stay lethal (cwh-0048).
