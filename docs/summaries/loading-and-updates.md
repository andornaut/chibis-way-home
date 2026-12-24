---
title: Loading and updates
read-when: You change startup, the crash screen, the loading bar, offline play, updates or the installed app
updated: 2026-12-24
---

## Current state

`src/play.ts` installs the crash screen, prepares the browser launch, installs or selects a complete build and only then imports the game. The complete build is installed first, so the game plays offline; the service worker serves each window its pinned build. Newer builds stage in the background. The rules are in [Start screen](../../gameplay/rules.md#start-screen) and the mechanism in [Phone](../../src/README.md#phone).

## Decisions

### Startup

- `src/play.ts` imports `./crash/index.ts` before anything else, so that an error while the loading strip, Phaser or a game module loads still shows the crash screen (cwh-0002).
- The crash screen writes nothing to the save itself (cwh-0002). Only the statistics checkpoint and the page-hide flush still run (`src/crash/crashScreen.ts`).
- The crash screen's bird is its own small cached image, not an atlas frame, so that the screen needs no renderer (cwh-0271, `src/crash/theme.ts`).
- The loading strip shows only for loads that the player waits for; background staging shows no strip and no failure message (cwh-0017, cwh-0266).
- Under a modal the strip stays painted and dimmed; it is not hidden (cwh-0244).
- A failed first install shows Loading failed with Retry, the card's primary action, on the shared primary plate (cwh-0018, cwh-0023).

### Offline play and updates

- Install, cache, update and Back mechanisms come from Game Kit; the game supplies its cache policy, words, presentation and save handling (cwh-0003, cwh-0005).
- The complete build must be installed and verified before play, so there is no partly offline state (cwh-0266).
- The game code, Phaser and the packed art ship as compressed group archives; the page entry, branding, fonts and crash image also stay loose files. An update fetches only the groups that changed (cwh-0297, cwh-0304). A browser without Service Workers, Cache Storage, `DecompressionStream` or WebGL gets an error without an action, before the game loads or reads a save (cwh-0297, [Install](../../src/README.md#phone)).
- A build is identified by its full commit only when the checkout is clean and known; otherwise it is `dev` (cwh-0341).
- Update checks follow events, such as startup, resume, focus, reconnect, an accepted start of play and the return to Start. Do not add recurring polling (cwh-0284, cwh-0291).
- A staged build becomes active silently at the next launch. During a session, the Update now card shows once for each staged build, from Start onwards; a dismissed build is not offered again that session (cwh-0266, [Updates](../../gameplay/rules.md#start-screen)).
- A save from a newer version never downgrades: gameplay and every save write stay blocked until a compatible build loads (cwh-0004). This is the only automatic switch while the game runs ([Updates](../../gameplay/rules.md#start-screen)).

### Installed app

- Install shows in every browser until the game is installed, with that browser's own steps where it has no install prompt (cwh-0005, cwh-0053).
- Start's Exit control shows only in an installed app window that a script can close ([Exit](../../gameplay/rules.md#start-screen)). The confirmation that Back opens on Start has its own Exit (cwh-0347).

## Limits

- Back on Start is unverified on a physical Android phone and in the installed app (cwh-0347).
- Whether an installed app on a phone checks for updates when it resumes is unverified; focus was checked in desktop Chrome (cwh-0284).
- Firefox for Android's installed app keeps the browser's own Back (`firefoxAndroidApp: "skip"` in [`src/pwa/index.ts`](../../src/pwa/index.ts)).
- The development server has no launch, so a newer save there reports that no update is available ([Phone](../../src/README.md#phone)).
