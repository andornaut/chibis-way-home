import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import { describe, expect, it } from "vitest";

import { TOUCH_CIRCLE_RADIUS } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Point, Rect } from "../../data/types/index.ts";
import { pressRoleAt } from "../../testing/touchPress.ts";
import { pressReach, touchLayout } from "./touchControls.ts";

// The game's own 2:1 canvas, with no bars.
const CANVAS = { ...SCREEN, x: 0, y: 0 };
const { buttons, moveHint } = touchLayout(NO_INSETS, CANVAS);
const { jump, use } = buttons;

const roleAt = (point: Point) => pressRoleAt(buttons, point);

describe("the touch buttons' press areas", () => {
  // A point at distance from centre, toward the left.
  const left = (centre: Point, distance: number) => ({ x: centre.x - distance, y: centre.y });
  // A button's press radius: its clear circle and the move hint's radius beyond it.
  const reach = TOUCH_CIRCLE_RADIUS + (moveHint.art.width - 1) / 2;
  // The faces' centres, which the kit cuts the areas midway between.
  const face = (art: Rect) => ({ x: art.x + art.width / 2, y: art.y + art.height / 2 });
  const midway = {
    x: (face(use.art).x + face(jump.art).x) / 2,
    y: (face(use.art).y + face(jump.art).y) / 2,
  };
  // A point distance above Jump's centre, right of Use's area.
  const aboveJump = (distance: number) => ({
    x: use.press.area.x + use.press.area.width + 1,
    y: jump.centre.y - distance,
  });
  it.each<[string, Point, string]>([
    ["Use's centre", use.centre, "use"],
    ["inside Use's area", left(use.centre, reach - 0.1), "use"],
    ["outside Use's area", left(use.centre, reach + 0.1), "move"],
    ["Jump's centre", jump.centre, "jump"],
    ["inside Jump's area", aboveJump(reach - 0.1), "jump"],
    ["above Jump's area", aboveJump(reach + 0.1), "move"],
    ["just on Use's side of the midway line", { ...midway, x: midway.x - 0.1 }, "use"],
    ["just on Jump's side of the midway line", { ...midway, x: midway.x + 0.1 }, "jump"],
    ["the screen's bottom-right corner", { x: 719, y: 359 }, "jump"],
    ["the open middle", { x: 320, y: 180 }, "move"],
  ])("take %s as %s", (_, point, role) => {
    expect(roleAt(point)).toBe(role);
  });

  // Each button takes every point within reach of its centre that is nearer its face than the
  // other's, and Jump every point from its centre to the corner, so no press area is smaller
  // than those.
  it("take every point of each button's cut circle and Jump's corner", () => {
    const missed: Point[] = [];
    for (let y = 0.5; y < SCREEN.height; y += 2) {
      for (let x = 0.5; x < SCREEN.width; x += 2) {
        const point = { x, y };
        const near = (centre: Point) => Math.hypot(x - centre.x, y - centre.y);
        const nearer = (art: Rect, other: Rect) => near(face(art)) < near(face(other));
        const expected =
          (near(jump.centre) < reach && nearer(jump.art, use.art)) ||
          (x >= jump.centre.x && y >= jump.centre.y)
            ? "jump"
            : near(use.centre) < reach && nearer(use.art, jump.art)
              ? "use"
              : undefined;
        if (expected !== undefined && roleAt(point) !== expected) {
          missed.push(point);
        }
      }
    }
    expect(missed).toEqual([]);
  });

  // The Kit's press area extends a disc's face by these lengths, Jump's to the canvas's corner.
  it("reach past each face to the canvas's bottom-right corner for Jump", () => {
    expect(pressReach(jump.art, jump.press)).toEqual({
      bottom: SCREEN.height - (jump.art.y + jump.art.height),
      left: reach - (jump.centre.x - jump.art.x),
      right: SCREEN.width - (jump.art.x + jump.art.width),
      top: reach - (jump.centre.y - jump.art.y),
    });
    expect(pressReach(use.art, use.press)).toEqual({
      bottom: use.centre.y + reach - (use.art.y + use.art.height),
      left: reach - (use.centre.x - use.art.x),
      right: use.centre.x + reach - (use.art.x + use.art.width),
      top: reach - (use.centre.y - use.art.y),
    });
  });
});
