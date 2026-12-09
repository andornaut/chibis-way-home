import type { ModalFrameContext } from "@andornaut/game-kit/runtime/ui/modalFrame";

import { CARD_CONTENT } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { PAUSE_BUTTON } from "./pauseCard.ts";

// A full-view page on the kit's modal frame: its title centred in the header, its footer the
// padding in from the view's sides and bottom, at the cards' gap and padding.
export const PAGE_FRAME = {
  content: { height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 },
  gap: CARD_CONTENT.gap,
  padding: CARD_CONTENT.padding,
  variant: "page",
} as const satisfies ModalFrameContext;

// A page under the live Pause or Menu entry (the room and the map): its title clears the entry's
// press target by the gap on each side.
export const MENU_PAGE_FRAME = {
  ...PAGE_FRAME,
  titleClearance: PAUSE_BUTTON.hit.x + PAUSE_BUTTON.hit.width + CARD_CONTENT.gap,
} as const satisfies ModalFrameContext;
