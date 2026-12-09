import { MODAL_FRAME, modalFrameRooms } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { expect, it } from "vitest";

import { ACHIEVEMENTS_CARD, CARD_CONTENT, CARD_WIDTH } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { CardWidth } from "./contentCard.ts";

const rooms = (family: CardWidth) =>
  modalFrameRooms({
    content: { height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 },
    families: CARD_WIDTH,
    family,
  });

it("sizes the width families small to large, each inside the view's screen margins", () => {
  const widths = (["small", "medium", "large"] as const).map((family) => rooms(family).card);
  expect({
    ascending: widths.every((width, index) => index === 0 || width > widths[index - 1]!),
    inside: widths.every((width) => width <= SCREEN.width - 2 * MODAL_FRAME.margin),
  }).toEqual({ ascending: true, inside: true });
});

it("fits the Achievements card's entry columns inside the large width family's padding", () => {
  const { columnWidth, columns } = ACHIEVEMENTS_CARD;
  expect(columns * columnWidth + (columns - 1) * CARD_CONTENT.padding).toBeLessThanOrEqual(
    rooms("large").body,
  );
});
