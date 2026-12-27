---
title: Story and dialogue
read-when: You write player text or change the opening, conversations, barks, tips or the cast
updated: 2026-12-26
---

## Current state

Fert mails the sleeping Chibi far from the apartment they shared, and Chibi travels home through six zones. The story is told by a four-shot opening, one introduction and one outgoing exchange per zone, and short barks. The premise and cast are in [Game design](../../gameplay/design.md), presentation in [Player copy](../../gameplay/player-copy.md), and the lines in `src/data/text.ts`.

## Decisions

### Story

- Animals talk, there are no humans and there is no combat (cwh-0028).
- The cause of the fight and the outcome of the friendship are undecided; no text may settle them, the opening included (cwh-0028, cwh-0045).
- Chibi and Fert are both he (cwh-0059, [Setting](../../gameplay/design.md#setting)).
- Each antagonist has its own voice: Archie earnest, Pebble smug, Trixi inventing rules, Bini a distracted gamer, Kiwi dry and Fert theatrical (cwh-0039).

### Opening

- The opening is four shots that the player advances, still except for the characters' idle loops; it is not extended to five (cwh-0071).
- Finishing or skipping it marks it seen; an interrupted opening starts again at its first shot (cwh-0045).

### Conversations

- A conversation shows one paragraph at a time and never advances on a timer (cwh-0031). A paragraph fits two lines of 408 px; reword a longer one (cwh-0031).
- Chibi's portrait is on the left and every other speaker's on the right (cwh-0031).
- The controls are Previous, Next and Skip (cwh-0326). Skip shows only while the next page also has Next (cwh-0337).
- Conversations, barks, achievement notices and tips share one panel, translucent at `DIALOGUE_PANEL_ALPHA`, while its text, portraits and icons stay opaque (cwh-0031, cwh-0194, cwh-0198). Gift-room conversations are the exception, with an opaque panel ([Dialogue](../../gameplay/player-copy.md#dialogue)).

- A gift room offers an optional Talk with Mallow, a mouse parcel clerk. It grants nothing and returns to the gift card, whose Continue stays the primary exit (cwh-0333, [Rooms](../../gameplay/stages.md#rooms)).

### Introductions, barks and tips

- An introduction plays once per zone per playthrough. Its actor has no collision and is not an encounter, and play resumes as the actor leaves (cwh-0042).
- There is no separate conversation that foreshadows an antagonist; the introduction comes first (cwh-0042).
- A bark has no controls and shows only while its speaker is on screen (cwh-0042). Fert's journey barks are the exception: they are his offscreen voice, two per zone ([Fert](../../gameplay/design.md#fert)).
- The restaurant journey bark plays before Fert's introduction in Spa, on purpose (cwh-0059).
- The Tip speaker shows each first-time tip once per playthrough, the power-up tip once per skill, behind pending unlock notices. A tip never pauses play, and a tap dismisses it (cwh-0251).

## Limits

- Quest mechanics are an open question, as are the fight and the friendship above ([Ideas](../../gameplay/ideas.md#open-questions)).
