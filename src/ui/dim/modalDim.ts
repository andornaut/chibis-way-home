import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { modalDimmer } from "@andornaut/game-kit/runtime/view/modalDim";

import type { Palette } from "./dim.ts";

// One ramp step per palette colour, the strength every modal shares.
export function modalColour(palette: Palette): (colour: number) => number {
  const oneStep = new Map(
    Object.entries(palette.darker).map(([from, to]) => [hexColour(from), hexColour(to)]),
  );
  return modalDimmer(oneStep);
}
