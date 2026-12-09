import { placeModalFrame } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { expect, it } from "vitest";

import { CARD_CONTENT, THEME_TEXT } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { MENU_PAGE_FRAME } from "./pageFrame.ts";
import { PAUSE_BUTTON } from "./pauseCard.ts";

it("centres a menu page's title with equal side clearances beyond the shared menu press target", () => {
  const { title } = placeModalFrame(MENU_PAGE_FRAME, {
    body: 0,
    title: { height: THEME_TEXT.heading.lineHeight },
  });
  expect(title.x).toBeGreaterThanOrEqual(
    PAUSE_BUTTON.hit.x + PAUSE_BUTTON.hit.width + CARD_CONTENT.gap,
  );
  expect(SCREEN.width - (title.x + title.width)).toBe(title.x);
  expect(title.y).toBe(CARD_CONTENT.padding);
});
