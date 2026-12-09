import type { HudDiscSize } from "@andornaut/game-kit/runtime/ui/hudDisc";
import { TOUCH_RING_FRAME } from "@andornaut/game-kit/runtime/ui/touchChrome";

import { CONTROL_DISC_FRAME, CONTROL_FRAME_INSET, SKILL_HUD } from "../../data/layout.ts";

const frame = CONTROL_DISC_FRAME;
const restDiameter = frame - 2 * CONTROL_FRAME_INSET;

// The entry and Exit discs share a frame-sized box and an inset face.
export const PAUSE_DISC = {
  frame,
  inset: CONTROL_FRAME_INSET,
  restDiameter,
} as const;

// Visible diameter of the native Pause rest disc, excluding its transparent frame inset.
export const PAUSE_VISIBLE_DIAMETER = PAUSE_DISC.restDiameter;

// The kit's control glyph box on the entry and Exit discs: its 16 unit view box at 21 base px
// draws Pause's bars 13 px tall, as art's pressed frames draw them.
const NAVIGATION_GLYPH = 21;

// The HUD discs' size tokens (the kit's hudDisc), in base px. The entry's face is art's frame,
// with the kit's control glyph its icon; a skill's face is its drawn disc, with the glyph's frame
// its icon; Jump's and Use's face is the touch ring's frame, which their art fills.
export const HUD_DISC_SIZES = {
  entry: { face: frame, icon: NAVIGATION_GLYPH },
  skill: { face: restDiameter, icon: SKILL_HUD.glyph },
  touch: { face: TOUCH_RING_FRAME, icon: TOUCH_RING_FRAME },
} as const satisfies Record<string, HudDiscSize>;
