import type { Scene } from "phaser";
import { expect, it, vi } from "vitest";

import { palette, paletteColour } from "./scenePalette.ts";

it("reads named palette tints and rejects an unknown colour", () => {
  const colours = { colours: { ink: "#181425" } };
  const get = vi.fn(() => colours);
  const scene = { cache: { json: { get } } } as unknown as Pick<Scene, "cache">;
  expect(palette(scene)).toBe(colours);
  expect(paletteColour(scene, "ink")).toBe(0x181425);
  expect(get).toHaveBeenCalledWith("palette");
  expect(() => paletteColour(scene, "unknown")).toThrow("The palette has no unknown");
});
