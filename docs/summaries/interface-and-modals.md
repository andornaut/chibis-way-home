---
title: Interface and modals
read-when: You add or change a card, button, menu, setting, focus order or anything drawn over the world
updated: 2026-12-26
---

## Current state

Cards, controls, dialogue and labels are HTML in one layer over the world canvas; world art stays on the canvas. Every modal card shares Game Kit's input gate and backdrop; the gift room's card is nonmodal. Every card except Loading failed declares a width family; every card binds its actions through one hold rule. The rules are in [Interface](../../gameplay/rules.md#interface) and [Settings](../../gameplay/rules.md#settings), the drawings in [controls](../../art/controls.md) and the mechanism in [Screens and UI](../../src/README.md#screens-and-ui).

## Decisions

### Layer and text

- The HTML layer sits inside `#game`, so that it turns with the page frame and hit tests natively (cwh-0016).
- The interface stays hidden until its fonts and images decode (cwh-0016).
- Interface text uses the served Chibi Sans faces, except the Loading failed card, which uses the system font. The faces hold only the characters of the player strings and printable ASCII ([Art pipeline](art-pipeline.md), cwh-0258).
- Text keeps its role's size: reword it or grow the box, never shrink the text (cwh-0016).

### Modal cards

- Only the top modal takes input. Each backdrop is dimmed once, by three palette steps, and never blended with black (cwh-0009, cwh-0117).
- The stage and zone summary is the exception: it draws a black view instead of a dimmed scene ([Modal backdrops](../../art/style-guide.md#modal-backdrops)).
- Covered controls, a conversation under its required choice included, stay painted, dimmed and inactive; they are not hidden (cwh-0019, cwh-0243), except the room content behind a gift room's conversation ([Skills and room rewards](../../art/style-guide.md#skills-and-room-rewards)).
- A card declares the smallest width family that fits its content: Large 688, Medium 500 or Small 400, less a 16 px screen margin on each side in a narrower view ([assignments](../../art/controls.md#modal-content-fitting)). The families are game geometry in `CARD_WIDTH` (`src/data/layout.ts`), because Game Kit publishes none (cwh-0024).
- A modal card waits until its backdrop has rendered, or a departure until its preview is ready. Resume and Close on the Pause and Menu card keep it until the canvas has rendered without the dim, so that the screen does not flash (cwh-0327).
- A titled card has a centred title and, where it can close, a close X at the top right; the title keeps equal clearance on both sides so that the X never pushes it off centre (cwh-0114).
- Build a card with `createCardFrame` (`src/ui/dom/cardFrame.ts`), except the Update card, which is Game Kit's `mountUpdateOfferCard`, and the Loading failed card, which is its `mountLoadingFailure`. Place its controls in Game Kit's groups, rows and pager, not with local markup or negative margins; the groups keep neighbouring press areas from overlapping (cwh-0306).
- Settings and Cheats fit without scrolling, with each switch's state centred below it (cwh-0292, cwh-0293).

### Actions

- A tap acts on release. A 500 ms hold acts once and suppresses the release click. Bind every discrete control to the scene's action root, which applies this rule (cwh-0020, cwh-0022). A hold on a skill disc opens its details instead.
- The primary action comes last: on the right of a row and at the bottom of a vertical menu. Hidden actions do not count when a row is centred (cwh-0067, cwh-0355, cwh-0376).
- A card's footer takes its placement from `cardFooterAlign` (`src/ui/dom/cardFrame.ts`), without local geometry: without a pager, Small and Medium cards centre all its actions as one group and Large ones centre one or two and pin three or more to the edges. A footer with a pager keeps `auto`, because Game Kit's `centre` refuses a middle slot ([Action rows](../../gameplay/rules.md#interface), cwh-0376).
- Previous and Next without a page count, in the opening and conversations, sit at the row's left and right edges, a lone Next at the right. With a count, on Achievements and Stage select, they are centred around it (cwh-0359).
- Buttons keep 16 px between faces side by side and 8 px in a stack, but small ones 24 px in every direction, because a smaller face needs more space against accidental presses (cwh-0213).
- A disabled control keeps its place and label and never acts. A locked stage in the stage picker, its image included, a locked zone on the map and a page button with no page to turn to answer a press with the refusal cue (cwh-0138, [Disabled controls](../../gameplay/rules.md#interface)).
- Pause shows only over active content that can pause; everywhere else after loading the same entry, in the same position, is Menu. Settings and Achievements open only from that card and return to it (cwh-0066, cwh-0256).
- Pause and Menu list Achievements, Settings, Cheats, Back to title and then Resume or Close. Start lists Achievements, Cheats, Settings and Close (cwh-0373).
- Back returns to the view that opened the card, Close dismisses a standalone card, Cancel leaves a confirmation and Resume returns to play. The X is named Back on a card opened from another view and Close on the others, Pause and the confirmations included (cwh-0272, cwh-0378). X, Escape, browser Back and an outside tap, the letterbox bars included, dismiss one layer, and only where the card allows it; in a conversation, Escape uses Skip while it is available (cwh-0286, [Settings](../../gameplay/rules.md#settings)). On the map, a letterbox tap returns to Start (cwh-0295).
- Restart asks first. Cancel, the close X, Back, Escape, P and an outside tap all cancel, and a confirmation is handled once, so that repeated input cannot repeat the reset (cwh-0061).

### Focus and names

- The required route, nested menus, choices and recovery need only the arrow keys, Enter and Space (cwh-0335). Opening Pause during play also needs P, Escape or a pointer. Opening Menu needs Tab or a pointer, or Escape on Start; on the map, Escape returns to Start. In uncovered play that can pause, Escape opens Pause (cwh-0350).
- Focus stays inside the top card and returns to its opener. Tab follows the row left to right, with the close X last (cwh-0054, cwh-0357).
- The control that a page focuses first is declared with `declareDefaultAction`, not taken from the focus order, so that Start, the map, the opening and the celebration start on their primary action although Tab reaches another control first. On a touch device, nothing has focus before the first key press (cwh-0357, [Interface](../../gameplay/rules.md#interface)).
- Tab skips Pause during play and does not reach the skill discs, but they keep their accessible names (cwh-0054, `src/scenes/PauseScene.ts`).
- In the game and on its play page, accessible names come from the player strings, not from markup (cwh-0255), except Game Kit's own words on Copy diagnostics and the Loading failed card. The home page has its logo text and section headings in markup (`pages/index.html`).
- Conversations, barks, notices and tips are read out without moving focus (cwh-0054).

### Settings

- Reduced motion starts from the device's preference, then keeps the player's choice (cwh-0053). It covers screen shake, flashing and feedback motion ([Settings card](../../gameplay/rules.md#settings)).
- Hiding the joystick or the Jump and Use buttons changes only the drawing; touch still works, and each row says so (cwh-0057).
- Install sits left of Back in the footer, the placement shared by the games (cwh-0362). Renderer and driver details appear only in the copied diagnostics, not on the card. Copying is silent, and a refused copy shows a selectable field (cwh-0363).
- The touch rows are named Display joystick and Display Jump and Use buttons (cwh-0069).
