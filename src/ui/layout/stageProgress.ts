import { SCREEN } from "../../data/screen.ts";
import { STAGE_PROGRESS } from "../../data/stageProgress.ts";
import type { Rect } from "../../data/types/index.ts";

// The stage progress strip, in base pixels of the game area: as wide as it, along its bottom. The
// strip's view raises it clear of the bottom safe-area inset (stageProgress.css).
export const STAGE_PROGRESS_RECT: Rect = (() => {
  const height = 2 * STAGE_PROGRESS.border + STAGE_PROGRESS.colours.fill.length;
  return { height, width: SCREEN.width, x: 0, y: SCREEN.height - height };
})();
