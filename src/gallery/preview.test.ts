import { frameAtMs } from "@andornaut/game-kit/runtime/art/aseprite";
import { expect, it } from "vitest";

// The gallery players' frame choice (the kit's frameAtMs): once-only tags hold their last frame.
it.each([
  { at: 99, once: false, result: 0 },
  { at: 100, once: false, result: 1 },
  { at: 300, once: false, result: 0 },
  { at: 300, once: true, result: 1 },
])("shows frame $result at $at ms with once=$once", ({ at, once, result }) => {
  expect(frameAtMs({ repeat: once ? "hold" : "loop" }, [100, 200], at)).toBe(result);
});
it("rejects an empty animation instead of drawing an unknown frame", () => {
  expect(() => frameAtMs({ repeat: "loop" }, [], 0)).toThrow("at least one frame");
});
