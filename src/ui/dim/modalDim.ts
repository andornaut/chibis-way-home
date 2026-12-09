import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { modalDimmer } from "@andornaut/game-kit/runtime/view/modalDim";

import type { Palette } from "./dim.ts";

// Modals share one strength while the title screen keeps its separate ambient treatment.
export function modalColour(palette: Palette): (colour: number) => number {
  const oneStep = new Map(
    Object.entries(palette.darker).map(([from, to]) => [hexColour(from), hexColour(to)]),
  );
  return modalDimmer(oneStep);
}
