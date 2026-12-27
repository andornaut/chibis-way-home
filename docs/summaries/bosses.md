---
title: Bosses
read-when: You change an antagonist's behaviour, attacks, contact, arena or fairness bounds
updated: 2026-12-26
---

## Current state

Six antagonists chase Chibi without combat. Each wanders, spots him, chases across chunks, attacks after a visible tell and eventually gives up. A stage has at most one encounter, in a designed arena. The rules are in [Bosses](../../gameplay/bosses.md); values are in `src/data/behaviours.ts`, `src/data/bossScorers.ts` and `src/data/bossFairness.ts`, and the mechanism is the [behaviour pipeline](../../src/README.md#data-driven-entities).

## Decisions

### Purpose

- A boss is an annoyance that slows Chibi down, not a fight. An arena must always leave an ordinary way past without a skill (cwh-0050, cwh-0052).
- Each boss has one or two recognizable specials beside its chase and charges, except that Pebble's swoops take the place of a ground charge (cwh-0040, [Pebble encounter](../../gameplay/bosses.md#pebble-encounter)).

### Contact and tells

- A living boss's body is always lethal, during tells and rest too (the Invincibility cheat aside), but only where the current frame is drawn; transparent space never kills (cwh-0040, cwh-0133).
- Every charge and special has a tell of 0.5 to 1.2 seconds, with an outline around the silhouette (cwh-0040).
- Every told attack names at least one ordinary dodge in `src/data/bossFairness.ts` that keeps Chibi alive (cwh-0050).
- A scored charge needs Chibi at least 2.5 tiles out, within reach and near the boss's height, so that high ground denies it, and room for the rush to move. The opening attack is exempt (see Limits) (cwh-0263, [Attack choice](../../gameplay/bosses.md#boss-behaviour)).
- Every attack is admitted by one test, `attackGate`, before its tell starts; a refused attack starts no tell, rush or cooldown, and a pursuing boss keeps pursuing (cwh-0263).
- A ground boss that rests partly on a ledge counts as resting, not airborne, so that it keeps deciding and does not stand still (cwh-0263, `src/rules/boss/behaviourResting.ts`).
- Kiwi starts her climb and drop only while Chibi is above her, so that she does not climb into open air from beside him on her own floor (cwh-0263).

### Chase

- A ground boss chases at Chibi's walking speed, so that he cannot simply walk past; Bini is slightly slower (cwh-0050, [Enemy pursuit](../../gameplay/bosses.md#boss-behaviour)).
- A chase ends beyond one screen width, at a room door, when the boss dies or when it gives up: in the first chase pause once a seeded 30 to 60 seconds have passed, or after 6 seconds without a path to him (cwh-0040, cwh-0050).
- While engaged and able to attack, a boss starts a tell within 20 seconds and its special within 40 (cwh-0050).
- Wander, relocation and walk-home destinations are chosen inside Chibi's screen, unless the boss is already outside it (cwh-0050).

### Arenas

- An encounter stage has one arena, placed in the second half of the middle and kept by retries. More variants wait for the user's feedback (cwh-0052).
- An arena has at least two routes or levels, a loop of at least 20 tiles and a refuge that counters its boss (cwh-0052).
- An arena is admitted only when the evade controller, without skills, passes 8 seeded runs (cwh-0052). At least 6 of them must be 2 seconds slower than without the boss, one standard for every zone (cwh-0278).

## Limits

- The opening attack on spotting Chibi (a charge, Fert's parcel or Bini's growl) skips the limits of a scored one, on purpose: its cooldown holds the boss back at the start. Two gated versions failed. Gated outright, the boss pursued at once and arenas had no clears alive or too little slowdown. With a 3-second wait, bosses touched Chibi without a tell. A gate needs new rules from the user (cwh-0263).
- Fert's standoff distance is measured between centres. Measuring between bodies drew him back and forth at an exit or, with a height condition, made him leap onto Chibi (cwh-0263).
- Automated passes do not show that an encounter is fair or fun for a person; that needs the user's playtesting ([Evidence](../../gameplay/bosses.md#boss-encounter-principles)).
