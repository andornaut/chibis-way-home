import { type RenderFit, topCentredViewport } from "@andornaut/game-kit/runtime/view/renderScale";

import type { Point } from "../../data/types/index.ts";

// The canvas fills the page's play area (#game), its backing in device pixels (fit.backing), and
// the game's SCREEN-sized view draws fit.zoom device pixels per base pixel at the canvas's top,
// centred across, so where the play area is wider or taller than 2:1 the bars beside or below the
// view are the canvas's own. The game box uses the full available viewport without reserving
// cutout or safe-area insets (src/main.css).

// The game's view in the canvas, in device pixels, whole: a camera's viewport (the kit's
// topCentredViewport). The kit's canvasSize is the whole canvas in base pixels, and its viewShift
// is how far every control (pause, the skill HUD, Use, Jump and the move hint), placed in the
// view's own coordinates, moves to sit in the canvas, in base pixels.
export {
  canvasSize,
  topCentredViewport as playView,
  viewShift,
} from "@andornaut/game-kit/runtime/view/renderScale";

// The canvas's bars beyond the view's left, right and bottom edges, in base pixels, from whole
// device pixels, so a canvas with no bar on a side reads exactly 0 there.
export interface ViewBars {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export function viewBars(fit: RenderFit): ViewBars {
  const view = topCentredViewport(fit);
  return {
    bottom: (fit.backing.height - view.y - view.height) / fit.zoom,
    left: view.x / fit.zoom,
    right: (fit.backing.width - view.x - view.width) / fit.zoom,
  };
}

// A point moved by shift, or back by it with sign -1.
export function shifted(shift: Point, point: Point, sign: 1 | -1 = 1): Point {
  return { x: point.x + sign * shift.x, y: point.y + sign * shift.y };
}
