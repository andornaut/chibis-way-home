import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import {
  hudRect,
  placeArea,
  type PlayArea,
  playView,
  safeInsets,
} from "@andornaut/game-kit/runtime/view/playView";
import {
  canvasSize,
  type RenderFit,
  viewPoint,
  viewShift,
} from "@andornaut/game-kit/runtime/view/renderScale";

import { SCREEN } from "../../data/screen.ts";
import type { Point, Rect } from "../../data/types/index.ts";

// The canvas fills the page's play area (#game), its backing in device pixels (fit.backing). The
// game area is the SCREEN-sized view, fit.zoom device pixels per base pixel, centred in the canvas
// both ways (the kit's playView "centre"), so a canvas wider or taller than 2:1 shows bands of its
// own beside or above and below it. Every control sits in the game area, in its own coordinates:
// viewShift(fit, gameArea(fit)) moves a point there into the canvas and viewPoint back. HUD and
// edge controls also clear the device's safe-area insets (hudClearance), which only move them
// inward; the canvas stays full-screen.
export const PLAY_AREA = { align: "centre", base: SCREEN } as const satisfies PlayArea;

// The game area in fit's canvas, in whole device pixels: the play cameras' viewport.
export function gameArea(fit: RenderFit): Rect {
  return placeArea(PLAY_AREA.align, fit.backing, fit.view);
}

// How far a point in the game area moves to sit in fit's canvas, in base pixels.
export function areaShift(fit: RenderFit): Point {
  return viewShift(fit, gameArea(fit));
}

// Where a point on fit's canvas, in base pixels, sits in the game area.
export function areaPoint(fit: RenderFit, point: Point): Point {
  return viewPoint(fit, point, gameArea(fit));
}

// How far in from each of the game area's edges a HUD or edge control's drawn edge sits at least,
// in base pixels, to clear the safe-area insets (cssInsets, CSS px on the frame's own edges) as the
// kit's hudRect does: both sides the larger side inset, on whole pixels. A control keeps the larger
// of its own distance and this one. 0 on every side without insets.
export function hudClearance(cssInsets: EdgeBox, fit: RenderFit): EdgeBox {
  const view = canvasSize(fit);
  const insets = safeInsets(fit.fit, cssInsets);
  const area = playView(PLAY_AREA, insets, view);
  const hud = hudRect({ ...PLAY_AREA, edge: 0 }, insets, view);
  return {
    bottom: area.y + area.height - (hud.y + hud.height),
    left: hud.x - area.x,
    right: area.x + area.width - (hud.x + hud.width),
    top: hud.y - area.y,
  };
}

// A point moved by shift (the kit's viewPoint moves it back).
export function shifted(shift: Point, point: Point): Point {
  return { x: point.x + shift.x, y: point.y + shift.y };
}
