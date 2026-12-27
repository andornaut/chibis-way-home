---
title: Art style
read-when: You draw or restyle a character, a zone, scenery, the map or the logo
updated: 2026-12-26
---

## Current state

Pixel art on the 720 by 360 view, with one house palette and one muted primary per zone. Characters are chibi, except Fert, who follows a natural ferret; natural scenery is realistic and quiet. The [style guide](../../art/style-guide.md) holds the visual rules, and each generator's header comment holds its sizes and timings.

## Decisions

### Colour and scale

- Shadows and dimming step a colour down its ramp and never blend with black (cwh-0076).
- Fractional nearest-neighbour scaling is accepted (cwh-0075).
- Each zone has one muted primary, assigned only in `art/tools/zoneThemes.ts` and shared by the map and the stage backgrounds (cwh-0109).
- Background layers darken step by step from far to near, by ranks computed in OKLab; background animals keep at least a 2:1 contrast against the near layer (cwh-0172).
- In the world, bright red marks a hazard, except in costumes and the boss-removal puff; the interface also flashes it on a refused control. A timed hazard's or trap's warning is amber, and a boss's tell is a thin muted-red outline (cwh-0170, cwh-0190). A gust carries neither red nor amber (cwh-0191, [style guide](../../art/style-guide.md)).

### Characters

- Chibi is a wide, round, cream bird with a short orange bill and a 24 by 36 body (cwh-0078).
- Fert is an upright champagne ferret with a long body and round eyes (cwh-0079, [Fert](../../art/style-guide.md#fert)).
- Bini is a grounded, four-footed bear (cwh-0161), and Archie is the dog from Archie's Dog Walks (cwh-0131, [Archie](../../gameplay/bosses.md#archie-introductions-and-encounters)).
- Every foreground animal except Chibi is an enemy; friendly animals appear only as muted background or in rooms (cwh-0111, [Animal placement](../../art/style-guide.md#animal-placement)).
- A quadruped's hind legs attach at the rump and its forelegs through the shoulder (cwh-0149, cwh-0162).
- Each attack has a readable preparation pose ([Boss encounter principles](../../gameplay/bosses.md#boss-encounter-principles)).
- The failure animation is a recoil, a fall, a squash and a round seated pose with its feet hidden (cwh-0108).

### Scenery

- A background never encodes a required route, because the middle of every stage is random (cwh-0112).
- Skins change the look of a stage element, never its geometry (cwh-0120).
- Sky, skyline and middle scenery are separate repeating layers (cwh-0103).
- Scenery uses tonal edges without heavy dark contours, and buildings keep complete walls (cwh-0132).
- Background nature has naturalistic forms, not cartoon ones (cwh-0139). Its animals are flat, one colour and stand in place, except flying ones (cwh-0151).
- A room door is two of Chibi's 48 by 42 sprite frames high and its leaf one frame wide: a 60 by 84 frame with a 48 px leaf (cwh-0156).
- Penthouse's opening screen has its own skyline-window wall, so that the last floor looks different, on the same geometry as the other floors' opening (cwh-0267).
- The underwater windows in Industrial are scenery only; the route there stays dry and moves as elsewhere. Their backdrop must tile on both axes, because it fills stacked wall bands (cwh-0269).
- Walkable tops are the brightest edges in a scene ([Environment aesthetic](../../art/style-guide.md#environment-aesthetic)).

### Interface art

- Characters and environments are pixel art. Pause and Menu, the touch controls, the close X and the switches are clean SVGs; skill glyphs and achievement icons stay pixel art (cwh-0317, [style guide](../../art/style-guide.md)).
- The game's rectangular button skins have cut upper corners and square lower ones in every state; the buttons of the home page and the crash screen are plain rectangles (cwh-0344, [Button roles and states](../../art/controls.md#button-roles-and-states)).

### Map

- A locked zone shows a padlock in place of its icon, and its path is dashed, so that neither depends on colour alone (cwh-0100, [Map](../../art/style-guide.md#map)).
