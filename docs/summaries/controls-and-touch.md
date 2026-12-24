---
title: Controls and touch
read-when: You change touch, keyboard or mouse input, the touch buttons or the portrait frame
updated: 2026-12-24
---

## Current state

Chibi is played in landscape, phone first. A touch away from the controls starts a floating joystick, Use and Jump sit under the right thumb, and desktop has keyboard and mouse. On a touch screen in portrait the page frame turns instead of asking for a rotation. The rules are in [Screen and controls](../../gameplay/rules.md#screen-and-controls), the geometry in [`src/data/layout.ts`](../../src/data/layout.ts) and the drawings in [Touch controls](../../art/style-guide.md#touch-controls).

## Decisions

- 720 by 360 is the only logical resolution; express every coordinate in it (cwh-0082).
- The page frame turns only on a touch screen in portrait. Touches and Phaser pointers map through the turn, and a turn pauses the zone (cwh-0008).
- A touch sets the neutral point where it lands, and a drag past the dead zone moves Chibi (cwh-0030).
- The move hint and the touch buttons show only when the primary pointer is coarse (cwh-0030).
- The move hint is a drawing with no press area, because a movement touch may start anywhere (cwh-0095).
- Use opens an overlapping room door, the one whose centre is nearest, before it starts a Dash (cwh-0030).
- The left mouse button is Jump and the right one is Use over the unclaimed playfield (cwh-0335). The mouse's position never steers him, and the context menu is suppressed only for a right press that the game handles (cwh-0335). A press that the interface claimed stays claimed until release (cwh-0030).
- Jump and the move hint mirror each other, `CONTROL_SIDE` (60) in from the sides and `CONTROL_BOTTOM` (40) up. Both sides take the larger safe inset, so that they stay symmetric (cwh-0056, cwh-0222).
- They are placed from the edges of the centred 2:1 game area, not the page's, and move further in only where a safe inset needs it ([Touch controls](../../art/style-guide.md#touch-controls)).
- Use sits 80 px left and 80 px up from Jump, the offset in Ada too (cwh-0314).
- Use and Jump share one size and are open rings with a fringed icon and no label, so that they read on any ground (cwh-0081).
- Use and Jump press within 100 of their centres, cut midway between them, so the two press areas never overlap; Jump's also reaches the bottom-right corner. The 100 is a clear circle of 63 plus the hint's radius of 37, so that a drag's hint stays out of that circle ([Press areas](../../src/README.md#screens-and-ui)).

## Limits

- On a touch screen whose primary pointer is fine, such as a touch laptop, the buttons are not drawn although a touch on them works ([Overlay](../../gameplay/rules.md#screen-and-controls)).
- The dead zone and tap distance in [`src/data/touch.ts`](../../src/data/touch.ts) are starting values to tune; the 500 ms hold is fixed (cwh-0022).
