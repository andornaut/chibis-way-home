/**
 * Write the house and zone palettes and their ramps as data for the game: public/art/palette.json.
 *
 * Shape (every key sorted, colours as lower-case "#rrggbb", the file ending with a newline):
 *
 *   {
 *     "colours": {"amber": "#feae34", ...},   every palette colour by its K name in pixel.ts
 *     "darker": {"#181425": "#181425", ...}   each colour one ramp step down
 *   }
 *
 * Ink is the bottom of every ramp and maps to itself.
 *
 * The manifest lists it under "data" as {"key": "palette", "json": "palette.json"}.
 *
 * Usage:
 *   node art/tools/palette.ts build             write public/art/palette.json and list it
 *   node art/tools/palette.ts preview OUT.png   each colour beside its darker steps, scaled up
 *
 * Run from the repository root.
 */

import { writeFileSync } from "node:fs";
import { basename } from "node:path";

import { encodeRgbaPng } from "@andornaut/art-kit/build/png";
import { fill, filledImage, resizeNearest } from "@andornaut/art-kit/build/raster";

import { commands, run } from "./cli.ts";
import * as pixel from "./pixel.ts";

export const OUT = "public/art/palette.json";
const USAGE = "Usage: palette.ts build | preview OUT.png";
const PNG_OPTIONS = { deflateLevel: 9, deflateStrategy: 3, filterType: -1 };

export function data(): Record<string, Record<string, string>> {
  const h = (c: string) => `#${pixel.hexc(c)}`;
  const table = (steps: number) =>
    Object.fromEntries(pixel.PALETTE.map((c) => [h(c), h(pixel.darker(c, steps))]));
  return {
    colours: Object.fromEntries(Object.entries(pixel.K).map(([name, c]) => [name, h(c)])),
    darker: table(1),
  };
}

export function build(): void {
  pixel.writeJson({ sortKeys: true }, OUT, data());
  pixel.updateManifest("data", [{ key: "palette", json: basename(OUT) }]);
  console.log("built palette");
}

/** One row per colour: the colour, then one and two ramp steps down. */
export function preview({ cell = 24, gap = 4 }, out: string): void {
  const opaque = (c: string) => [...pixel.rgb(c), 255] as const;
  const order = (name: string) => pixel.PALETTE.indexOf(pixel.hex(name));
  const names = Object.keys(pixel.K).sort((a, b) => order(a) - order(b));
  const width = 3 * (cell + gap) + gap;
  const height = names.length * (cell + gap) + gap;
  const native = filledImage(opaque("slate"), width, height);
  names.forEach((name, i) => {
    [pixel.hexc(name), pixel.darker(name), pixel.darker(name, 2)].forEach((c, j) => {
      const rect = {
        x: gap + j * (cell + gap),
        y: gap + i * (cell + gap),
        width: cell,
        height: cell,
      };
      fill({ rect }, opaque(c), native);
    });
  });
  writeFileSync(out, encodeRgbaPng(PNG_OPTIONS, resizeNearest(width * 3, height * 3, native)));
}

if (import.meta.main) {
  run(() => commands({ usage: USAGE, build, preview: (out) => preview({}, out) }));
}
