import { describe, expect, it } from "vitest";

import { CARD_CONTENT, ROOM_LAYOUT, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { ROOM_SCREEN } from "./roomScreen.ts";

describe("the room screen", () => {
  const { frame, leave } = ROOM_SCREEN;

  it("puts Leave in the page header's end slot, the padding in from the top and right edges", () => {
    expect([leave.y, leave.right]).toEqual([
      CARD_CONTENT.padding,
      SCREEN.width - CARD_CONTENT.padding,
    ]);
  });

  it("clears the entire placeholder stroke without moving the side or bottom edges", () => {
    expect(frame.y - ROOM_LAYOUT.frameLine / 2).toBeGreaterThan(leave.y + TEXT_BUTTON.height);
    expect([frame.x, frame.x + frame.width, frame.y + frame.height]).toEqual([24, 696, 336]);
  });
});
