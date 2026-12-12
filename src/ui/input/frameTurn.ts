import {
  type FrameTurnWatch,
  watchFrameTurn,
} from "@andornaut/game-kit/runtime/web/view/dom/watchFrameTurn";

let watched: FrameTurnWatch | undefined;

// Page entry starts the watch before presenting loading or install UI. Phaser, Pause and
// gameplay touch mapping share it for the lifetime of the page.
export function frameTurn(): FrameTurnWatch {
  watched ??= watchFrameTurn("landscape", window);
  return watched;
}
