---
title: Progress and achievements
read-when: You change the map, saves, statistics, death and retry, cheats or achievements
updated: 2026-12-26
---

## Current state

Clearing a stage unlocks the next one on a linear map. A stage entry draws a run, and each try in it is an attempt. Progress, statistics and achievements are three separate saves: Restart resets progress, clears the statistics' totals and keeps best times and achievements. The rules are in [Map](../../gameplay/rules.md#map), [Statistics](../../gameplay/rules.md#stage-statistics-and-interstitials), [Death and retry](../../gameplay/rules.md#death-and-retry) and [Achievements](../../gameplay/rules.md#achievements); the formats are in [Save data](../../src/README.md#save-data).

## Decisions

### Map

- Completed stages stay replayable, and reopening the app shows the start screen, never the map or a zone (cwh-0035), except through a `?zone=` run link ([Runs and attempts](../../gameplay/rules.md#runs-and-attempts)) or while a save is newer than the game, which then updates first ([Save data](../../src/README.md#save-data)).
- In a stage entered from the map, walking back off the left edge shows the map and changes no completion (cwh-0035).
- After a zone's last stage, except Penthouse, Chibi walks to the next zone, which waits for the player to choose it (cwh-0035).

### Attempts and statistics

- The stage start is the only checkpoint, retries are unlimited and there is no permadeath (cwh-0038).
- Try again keeps the run and its seed (cwh-0038).
- The first try, each Try again and each entry after leaving uncleared count as attempts (cwh-0041).
- Time in a stage's gift rooms counts as active play (cwh-0041); the death pan, sequence and card do not (cwh-0038).
- A confirmed Restart, or a progress save that is refused, clears the Stage, Zone and Run totals and keeps best times and achievements. A refused statistics save clears the totals and the best times (cwh-0041, [Save data](../../src/README.md#save-data)).
- A divider separates the current stage's fields from the three totals on every statistics screen (cwh-0068).
- The progress bar and the death card show Chibi's current horizontal position, not the furthest point, so climbing does not move them (cwh-0058).
- Zone visit times and attempts are saved but not shown; only a no-death zone's count appears, on the Achievements card (cwh-0058).

### Achievements

- The list is the user's 26 entries, with none hidden (cwh-0049).
- An escape on the same step as a death does not count (cwh-0049).
- On the card, an earned entry's text is `forest` and a locked one's `dslate`, so that earned ones stand out; both keep a contrast of at least 4.5:1 on the card (cwh-0371, `src/ui/dom/contrast.test.ts`).
- An unlock notice is nonmodal and lasts about 3 seconds (cwh-0049).

### Cheats

- Cheats act on the real save and earn progress and achievements like normal play (cwh-0299). They open from Menu or Pause, in a browser tab and in the installed app (cwh-0275).
- Cheats has no zone or stage picker, reset or Show tips again, because the map selects stages, Start has Restart and the user removed the tips button from every game (cwh-0293).
- Invincibility is a device preference apart from progress, off by default. It stays on through Restart, reloads and the start screen, and falling out of the world still kills (cwh-0299, [Cheats](../../gameplay/cheats.md#controls)).
- In a `?zone=` run link, clearing a catalogued stage records statistics and clear achievements like a map clear, but saves completion only where the map already opens that stage. Any other recipe records nothing (cwh-0299).

## Limits

- Where storage is unavailable, saves last only for the page session ([Save data](../../src/README.md#save-data)).
