import { centredAt, type EdgeBox } from "@andornaut/game-kit/runtime/rect";
import { TOUCH_RING_FRAME } from "@andornaut/game-kit/runtime/ui/touchChrome";

import {
  CONTROL_BOTTOM,
  CONTROL_FRAME_INSET,
  CONTROL_SIDE,
  TOUCH_CIRCLE_RADIUS,
  TOUCH_LAYOUT,
} from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Point, Rect } from "../../data/types/index.ts";

export type TouchControl = "jump" | "use";

// Art's touch buttons are discs drawn in TOUCH_RING_FRAME squares, each frame's centre pixel
// on its button's centre.
const BUTTON_FRAME = TOUCH_RING_FRAME;
const BUTTON_SIZE = { height: BUTTON_FRAME, width: BUTTON_FRAME };

// Where a button is drawn: its frame, its centre pixel on centre.
function buttonArt(centre: Point): Rect {
  return { ...BUTTON_SIZE, ...centredAt(BUTTON_SIZE, centre) };
}

// Art draws each control CONTROL_FRAME_INSET inside its frame, so a frame's centre pixel is this
// far from the drawn edge on each side.
const DRAWN_HALF = (BUTTON_FRAME - 1) / 2 - CONTROL_FRAME_INSET;

// The move hint's radius: its frame, the buttons' size, from its centre pixel to its edge.
const HINT_RADIUS = (BUTTON_FRAME - 1) / 2;

// Each button's press area reaches TOUCH_CIRCLE_RADIUS plus the hint's radius from its centre on
// every side, so a drag, which starts only off the buttons, draws the hint clear of each button's
// TOUCH_CIRCLE_RADIUS; Jump's right and bottom are the canvas's, so it reaches into the
// bottom-right corner, where a thumb reaching for it lands. The two areas are cut along the line
// midway between the centres, so they meet and never overlap.
const RADIUS = TOUCH_CIRCLE_RADIUS + HINT_RADIUS;

// A touch button's press area: area less the part nearer awayFrom (the other button's centre)
// than centre.
export interface TouchPress {
  readonly area: Rect;
  readonly awayFrom: Point;
  readonly centre: Point;
}

// Art's touch buttons, in base pixels of the game area: each button's centre, where it is drawn,
// and the area a touch must start in to take it.
type TouchButtons = Readonly<
  Record<TouchControl, { readonly art: Rect; readonly centre: Point; readonly press: TouchPress }>
>;

// Art's move hint, a drawing with no press area of its own (movement is the floating drag
// everywhere off the buttons): a ring in a frame the buttons' size, centred at rest on centre,
// and a knob that moves from the ring's centre at most knobReach pixels left or right the way
// the drag goes (TOUCH_LAYOUT).
interface MoveHint {
  readonly art: Rect;
  readonly centre: Point;
  readonly knobReach: number;
}

// The touch controls for one canvas: the buttons and the move hint.
export interface TouchLayout {
  readonly buttons: TouchButtons;
  readonly moveHint: MoveHint;
}

// The touch controls, in base pixels of the game area, clear of the safe-area insets by clearance
// (hudClearance), with canvas the whole canvas in the same pixels. Jump's drawn right edge sits
// CONTROL_SIDE in from the game area's right and its bottom CONTROL_BOTTOM above its bottom, or
// further in where clearance is larger; Use's centre is TOUCH_LAYOUT.useFromJump from Jump's, so
// it moves with Jump. At rest the move hint mirrors Jump: CONTROL_SIDE in from the left, or the
// left clearance where larger, level with Jump.
export function touchLayout(clearance: EdgeBox, canvas: Rect): TouchLayout {
  const bottom = SCREEN.height - 1 - Math.max(CONTROL_BOTTOM, clearance.bottom) - DRAWN_HALF;
  const jumpCentre = {
    x: SCREEN.width - 1 - Math.max(CONTROL_SIDE, clearance.right) - DRAWN_HALF,
    y: bottom,
  };
  const useCentre = {
    x: jumpCentre.x + TOUCH_LAYOUT.useFromJump.x,
    y: jumpCentre.y + TOUCH_LAYOUT.useFromJump.y,
  };
  const hintCentre = { x: Math.max(CONTROL_SIDE, clearance.left) + DRAWN_HALF, y: bottom };
  const around = (centre: Point): Rect => ({
    height: 2 * RADIUS,
    width: 2 * RADIUS,
    x: centre.x - RADIUS,
    y: centre.y - RADIUS,
  });
  const jumpArea = around(jumpCentre);
  return {
    buttons: {
      jump: {
        art: buttonArt(jumpCentre),
        centre: jumpCentre,
        press: {
          area: {
            ...jumpArea,
            height: canvas.y + canvas.height - jumpArea.y,
            width: canvas.x + canvas.width - jumpArea.x,
          },
          awayFrom: useCentre,
          centre: jumpCentre,
        },
      },
      use: {
        art: buttonArt(useCentre),
        centre: useCentre,
        press: { area: around(useCentre), awayFrom: jumpCentre, centre: useCentre },
      },
    },
    moveHint: { art: buttonArt(hintCentre), centre: hintCentre, knobReach: TOUCH_LAYOUT.knobReach },
  };
}

// How far press's area reaches past art on each side, in base pixels.
export function pressReach(art: Rect, press: TouchPress): EdgeBox {
  const { area } = press;
  return {
    bottom: area.y + area.height - (art.y + art.height),
    left: art.x - area.x,
    right: area.x + area.width - (art.x + art.width),
    top: art.y - area.y,
  };
}

// The outline of press, from its area's top-left in base pixels: its area clipped to the side of
// the line midway between its centre and awayFrom that holds its centre, corners in order.
export function pressOutline(press: TouchPress): readonly Point[] {
  const { area, awayFrom, centre } = press;
  const normal = { x: centre.x - awayFrom.x, y: centre.y - awayFrom.y };
  const midway = { x: (centre.x + awayFrom.x) / 2, y: (centre.y + awayFrom.y) / 2 };
  // Positive on centre's side of the line.
  const side = (point: Point) => (point.x - midway.x) * normal.x + (point.y - midway.y) * normal.y;
  const corners = [
    { x: area.x, y: area.y },
    { x: area.x + area.width, y: area.y },
    { x: area.x + area.width, y: area.y + area.height },
    { x: area.x, y: area.y + area.height },
  ];
  const outline: Point[] = [];
  corners.forEach((from, index) => {
    const to = corners[(index + 1) % corners.length]!;
    const a = side(from);
    const b = side(to);
    if (a >= 0) {
      outline.push(from);
    }
    if (a >= 0 !== b >= 0) {
      const t = a / (a - b);
      outline.push({ x: from.x + t * (to.x - from.x), y: from.y + t * (to.y - from.y) });
    }
  });
  return outline.map(({ x, y }) => ({ x: x - area.x, y: y - area.y }));
}
