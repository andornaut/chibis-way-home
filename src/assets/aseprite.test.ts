import { describe, expect, it } from "vitest";

import { artHitboxes, sheetFrameSize } from "./aseprite.ts";

describe("artHitboxes", () => {
  it("maps declared hit boxes and omits sprites without one", () => {
    const sprite = { json: "s.json", key: "frog", once: [], png: "s.png" };
    const hitbox = { height: 30, width: 48, x: 6, y: 6 };
    const frame = { height: 26, width: 50 };
    expect(
      artHitboxes(() => frame, {
        backdrops: [],
        data: [],
        images: [],
        sprites: [sprite, { ...sprite, hitbox, key: "trap" }],
        tilesets: [],
      }),
    ).toEqual({ trap: { frame, hitbox } });
  });
});

describe("sheetFrameSize", () => {
  it("reads the first frame's size and refuses a sheet with no frames", () => {
    expect(sheetFrameSize({ frames: { "bird 0": { sourceSize: { h: 26, w: 50 } } } })).toEqual({
      height: 26,
      width: 50,
    });
    expect(() => sheetFrameSize({ frames: {} })).toThrow("The sprite sheet has no frames");
  });
});
