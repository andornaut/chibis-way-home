import { hexColour } from "@andornaut/game-kit/runtime/colour";
import type { ProgressBarStyle } from "@andornaut/game-kit/runtime/progress";

import palette from "../../public/art/palette.json" with { type: "json" };
import { STAGE_PROGRESS } from "../data/stageProgress.ts";

const colour = (name: keyof typeof palette.colours) => hexColour(palette.colours[name]);

export const STAGE_PROGRESS_STYLE: ProgressBarStyle = {
  border: STAGE_PROGRESS.border,
  fills: STAGE_PROGRESS.colours.fill.map(colour),
  frame: colour(STAGE_PROGRESS.colours.frame),
  track: colour(STAGE_PROGRESS.colours.track),
};
