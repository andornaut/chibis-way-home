import { HIT_RULE } from "@andornaut/game-kit/runtime/ui/hitAreas";
import { describe, expect, it } from "vitest";

import { SCREEN } from "../../data/screen.ts";
import { hitAround, hitMargin } from "./hitAreas.ts";
import { PAUSE_BUTTON } from "./pauseCard.ts";
import { startScreenLayout } from "./startScreen.ts";

const square = (side: number) => ({ height: side, width: side, x: 100, y: 100 });

describe("hitMargin", () => {
  it.each([
    ["a quarter of a mid-sized button's shorter side", { height: 40, width: 200, x: 0, y: 0 }, 10],
    ["no less than the least margin", square(16), HIT_RULE.leastMargin],
    ["no more than the most margin", square(200), HIT_RULE.mostMargin],
  ])("is %s", (_, art, margin) => {
    expect(hitMargin(art)).toBe(margin);
  });
});

describe("hitAround", () => {
  // Each button's press area, by the rule, from its drawn size.
  it.each<[string, { height: number; width: number }, { height: number; width: number }]>([
    ["the pause button, a 35 px frame", PAUSE_BUTTON.art, { height: 52.5, width: 52.5 }],
    ["a 16 px icon, at the least size", square(16), { height: 48, width: 48 }],
    ["a standard action button", { height: 48, width: 192 }, { height: 72, width: 216 }],
    [
      "a nav icon button",
      startScreenLayout(SCREEN, true, false).exit!.art,
      { height: 52.5, width: 52.5 },
    ],
  ])("grows %s", (_, art, size) => {
    const hit = hitAround({ ...art, x: 0, y: 0 });
    expect({ height: hit.height, width: hit.width }).toEqual(size);
  });

  it("grows a small button evenly about its centre to the least size", () => {
    const art = square(16);
    const hit = hitAround(art);
    expect({
      centre: { x: hit.x + hit.width / 2, y: hit.y + hit.height / 2 },
      size: hit.width,
    }).toEqual({ centre: { x: 108, y: 108 }, size: HIT_RULE.minTarget });
  });
});
