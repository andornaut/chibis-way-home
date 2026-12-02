import { readFileSync } from "node:fs";

import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import { expect, it } from "vitest";

import manifest from "../../../public/art/manifest.json" with { type: "json" };
import { pressedStripCanvas, UI_FRAMES } from "./skin.ts";

type SheetWithGeometry = AsepriteSheet & {
  readonly frames: Readonly<
    Record<string, { readonly frame: { readonly w: number; readonly h: number } }>
  >;
};

it("resolves every registered DOM skin frame against the published art tags and slice geometry", () => {
  for (const { art, name, slice, tag, whole } of UI_FRAMES) {
    const sprite = manifest.sprites.find(({ key }) => key === art);
    expect(sprite, name).toBeDefined();
    const sheet = JSON.parse(
      readFileSync(`public/art/${sprite!.json}`, "utf8"),
    ) as SheetWithGeometry;
    const tags = sheetTags(sheet);
    if (tag !== undefined) {
      expect(tags.get(tag)?.length, `${name}:${tag}`).toBeGreaterThan(0);
    }
    if (whole !== true) {
      const insets = slice ?? ("slice" in sprite! ? sprite.slice : undefined);
      expect(insets, name).toBeDefined();
      const frame =
        tag === undefined
          ? Object.values(sheet.frames)[0]!.frame
          : sheet.frames[tags.get(tag)![0]!.frame]!.frame;
      expect(frame.w, name).toBeGreaterThan(insets!.left + insets!.right);
      expect(frame.h, name).toBeGreaterThan(insets!.top + insets!.bottom);
    }
  }
});

// A document whose canvases record each frame drawn into them.
function recordingDocument() {
  const draws: number[][] = [];
  const canvas = {
    getContext: () => ({
      drawImage: (...args: unknown[]) => draws.push(args.slice(1) as number[]),
    }),
    height: 0,
    width: 0,
  };
  return { canvas, document: { createElement: () => canvas } as unknown as Document, draws };
}

it.each(["ui-menu", "ui-pause"])(
  "cuts %s's press and held frames side by side, each its frame's share of the press",
  (art) => {
    const sprite = manifest.sprites.find(({ key }) => key === art)!;
    const sheet = JSON.parse(
      readFileSync(`public/art/${sprite.json}`, "utf8"),
    ) as SheetWithGeometry & {
      readonly frames: Readonly<Record<string, { readonly frame: { x: number; y: number } }>>;
    };
    const tags = sheetTags(sheet);
    const frames = ["press", "held"].flatMap((tag) =>
      tags.get(tag)!.map(({ duration, frame }) => {
        const { h, w, x, y } = sheet.frames[frame]!.frame;
        return {
          durationMs: duration,
          rect: { height: h, width: w, x, y },
          source: {} as CanvasImageSource,
        };
      }),
    );
    const { canvas, document, draws } = recordingDocument();
    const strip = pressedStripCanvas(document, frames);
    const { height, width } = frames[0]!.rect;
    expect({ height: canvas.height, width: canvas.width }).toEqual({ height, width: width * 3 });
    expect(draws).toEqual(
      frames.map(({ rect }, index) => [
        rect.x,
        rect.y,
        width,
        height,
        index * width,
        0,
        width,
        height,
      ]),
    );
    // The press frames share one duration, which the strip gives each of its frames.
    expect(strip.durationMs).toBe(frames[0]!.durationMs * 3);
  },
);

it("refuses a strip the kit cannot play evenly", () => {
  const frame = (durationMs: number, width = 35) => ({
    durationMs,
    rect: { height: 35, width, x: 0, y: 0 },
    source: {} as CanvasImageSource,
  });
  const { document } = recordingDocument();
  expect(() => pressedStripCanvas(document, [frame(60)])).toThrow("at least two frames");
  expect(() => pressedStripCanvas(document, [frame(60), frame(60, 34)])).toThrow("one size");
  expect(() => pressedStripCanvas(document, [frame(60), frame(80), frame(100)])).toThrow(
    "one duration",
  );
});
