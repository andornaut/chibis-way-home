import { placeModalFrame } from "@andornaut/game-kit/runtime/ui/modalFrame";

import { ROOM_LAYOUT, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Rect } from "../../data/types/index.ts";
import { MENU_PAGE_FRAME } from "./pageFrame.ts";

// Leave's face in the ordinary room page's header end slot: the kit places it the padding in from
// the view's right edge, centred down a header the padding taller than it above and below, which
// is taller than a one-line name's.
const leave = placeModalFrame(
  { ...MENU_PAGE_FRAME, end: { height: TEXT_BUTTON.height, width: 1 } },
  { body: 0 },
).end!;
const { frameInset, frameLine } = ROOM_LAYOUT;
// The stroke is centred on the path. A full stroke width below Leave leaves half a stroke clear.
const frameY = leave.y + TEXT_BUTTON.height + frameLine;

export const ROOM_SCREEN = {
  frame: {
    height: SCREEN.height - frameInset - frameY,
    width: SCREEN.width - 2 * frameInset,
    x: frameInset,
    y: frameY,
  } satisfies Rect,
  leave: { right: leave.x + leave.width, y: leave.y },
} as const;
