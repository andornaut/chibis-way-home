import { hudDiscHitAreaContains } from "@andornaut/game-kit/runtime/ui/hudDisc";

import type { Point } from "../data/types/index.ts";
import {
  HUD_DISC_SIZES,
  pressHitArea,
  type TouchControl,
  type TouchLayout,
} from "../ui/layout/index.ts";

// What a press at point, in the game area, takes: the touch button whose press area holds it, as
// the browser hit-tests the discs' press areas (hudDiscHitAreaContains), or move.
export function pressRoleAt(buttons: TouchLayout["buttons"], point: Point): TouchControl | "move" {
  const control = (["jump", "use"] as const).find((key) => {
    const { art, press } = buttons[key];
    return hudDiscHitAreaContains(HUD_DISC_SIZES.touch, pressHitArea(art, press), {
      x: point.x - (art.x + art.width / 2),
      y: point.y - (art.y + art.height / 2),
    });
  });
  return control ?? "move";
}
