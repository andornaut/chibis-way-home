import { setPageDivider } from "@andornaut/game-kit/runtime/web/ui/dom/controlPresentation";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import {
  cutFrame,
  setNineSlice,
  type SliceInsets,
} from "@andornaut/game-kit/runtime/web/ui/dom/sheetFrames";
import { slice } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

import { DEATH_CARD } from "../../data/layout.ts";
import type { Rect } from "../../data/types/index.ts";
import { modalColour, type Palette } from "../dim/index.ts";
import { refreshTextButtonFrames } from "./buttonLayout.ts";
import { setThemeColours, themeColours } from "./theme.ts";

// Art's nine-slice frames the HTML UI draws, cut from the images the game already loaded: each
// frame's art key, the animation tag whose first frame it is (the sheet's first frame where
// none) and the name its custom properties take. A whole frame has no nine-slice edges in art's
// manifest and is drawn whole, stretched to its box.
export interface UiFrame {
  readonly art: string;
  readonly name: string;
  readonly slice?: SliceInsets;
  readonly tag?: string;
  readonly whole?: true;
}

// Keep the ink edge, the two-pixel press offset and the green lip of the existing resume art.
const RESUME_SLICE = { bottom: 5, left: 1, right: 1, top: 3 } as const;

export const UI_FRAMES: readonly UiFrame[] = [
  { art: "ui-button", name: "ui-button", tag: "normal" },
  { art: "ui-button", name: "ui-button-disabled", tag: "disabled" },
  { art: "ui-button", name: "ui-button-pressed", tag: "pressed" },
  { art: "ui-button-primary", name: "ui-button-primary", tag: "normal" },
  { art: "ui-button-primary", name: "ui-button-primary-pressed", tag: "pressed" },
  { art: "ui-dialogue-box", name: "ui-dialogue-box", whole: true },
  { art: "ui-name-tab", name: "ui-name-tab-amber", tag: "amber" },
  { art: "ui-name-tab", name: "ui-name-tab-green", tag: "green" },
  { art: "ui-name-tab", name: "ui-name-tab-pink", tag: "pink" },
  { art: "ui-name-tab", name: "ui-name-tab-tan", tag: "tan" },
  { art: "ui-nav-bar", name: "ui-nav-bar" },
  { art: "ui-portrait-frame", name: "ui-portrait-frame", whole: true },
  { art: "ui-resume", name: "ui-resume", slice: RESUME_SLICE, tag: "normal" },
  { art: "ui-resume", name: "ui-resume-pressed", slice: RESUME_SLICE, tag: "pressed" },
  { art: "ui-settings-card", name: "ui-settings-card" },
];

// The palette colours the HTML UI's CSS and its SVG chrome read, as --colour-<name>.
export const UI_COLOURS = [
  "amber",
  "cream",
  "dgreen",
  "dslate",
  "forest",
  "green",
  "grey",
  "ink",
  "lgrey",
  "navy",
  "pink",
  "red",
  "slate",
  "tan",
  "white",
  "yellow",
] as const;
export type UiColour = (typeof UI_COLOURS)[number];

export interface SkinFrame {
  readonly name: string;
  // The frame's rect in source, in source pixels.
  readonly rect: Rect;
  // Undefined for a whole frame.
  readonly slice?: SliceInsets;
  readonly source: CanvasImageSource;
}

// rect of source with each pixel's colour (0xrrggbb) replaced by remap's, keeping its alpha, as
// a canvas the size of rect. Each distinct colour is remapped once.
export function remappedFrame(
  document: Document,
  remap: (colour: number) => number,
  source: CanvasImageSource,
  rect: Rect,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = rect.width;
  canvas.height = rect.height;
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("No 2D canvas to remap a sheet frame with");
  }
  context.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
  const image = context.getImageData(0, 0, rect.width, rect.height);
  const { data } = image;
  const remapped = new Map<number, number>();
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] === 0) {
      continue;
    }
    const colour = (data[index]! << 16) | (data[index + 1]! << 8) | data[index + 2]!;
    const to = remapped.get(colour) ?? remap(colour);
    remapped.set(colour, to);
    data[index] = (to >> 16) & 0xff;
    data[index + 1] = (to >> 8) & 0xff;
    data[index + 2] = to & 0xff;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

// A HUD disc's pressed strip (the kit's pressedStrip, hudDisc.css): its image, its frame count
// and how long its frames play, an equal share each, before the last holds until release.
export interface PressedStrip {
  readonly durationMs: number;
  readonly frames: number;
  readonly url: string;
}

// frames, each a rect of its source with its authored duration, side by side in order as one
// canvas, and how long the strip plays: the kit gives each frame an equal share and holds the
// last, so every frame but the last lasts as long as the first, and the strip plays for that
// times the frame count. Throws on fewer than two frames, on frames of different sizes and on
// uneven durations.
export function pressedStripCanvas(
  document: Document,
  frames: readonly {
    readonly durationMs: number;
    readonly rect: Rect;
    readonly source: CanvasImageSource;
  }[],
): { readonly canvas: HTMLCanvasElement; readonly durationMs: number } {
  const [first] = frames;
  if (first === undefined || frames.length < 2) {
    throw new Error("A pressed strip needs at least two frames");
  }
  const { height, width } = first.rect;
  if (frames.some(({ rect }) => rect.width !== width || rect.height !== height)) {
    throw new Error("A pressed strip's frames must share one size");
  }
  if (frames.slice(0, -1).some(({ durationMs }) => durationMs !== first.durationMs)) {
    throw new Error("A pressed strip's frames before its last must share one duration");
  }
  const canvas = document.createElement("canvas");
  canvas.width = width * frames.length;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("No 2D canvas to cut a pressed strip with");
  }
  frames.forEach(({ rect, source }, index) => {
    context.drawImage(source, rect.x, rect.y, width, height, index * width, 0, width, height);
  });
  return { canvas, durationMs: first.durationMs * frames.length };
}

// A #rrggbb colour through remap.
function remappedHex(remap: (colour: number) => number, hex: string): string {
  return `#${remap(Number.parseInt(hex.slice(1), 16))
    .toString(16)
    .padStart(6, "0")}`;
}

// Each UI colour as --colour-<name>, from the palette, and under the modal dim: the palette's
// ramp remap the canvas's dim reads its capture through (modalColour).
export function skinColours(palette: Palette): {
  readonly dimmed: Readonly<Record<string, string>>;
  readonly lit: Readonly<Record<string, string>>;
} {
  const dim = modalColour(palette);
  const lit = UI_COLOURS.map((name) => {
    const colour = palette.colours[name];
    if (colour === undefined) {
      throw new Error(`The palette has no ${name}`);
    }
    return [`--colour-${name}`, colour] as const;
  });
  return {
    dimmed: Object.fromEntries(lit.map(([name, colour]) => [name, remappedHex(dim, colour)])),
    lit: Object.fromEntries(lit),
  };
}

// Sets each UI colour on layer as --colour-<name>, and each frame for .ui-frame: --<name>-image
// and --<name>-slice (sheetFrames), its border widths as whole CSS px in --<name>-border, and
// its edges as unitless base px in --<name>-top, -right, -bottom and -left. A whole frame sets
// only --<name>-image. Resolves with the dimmed skin: each colour and frame image under the
// modal dim, the palette's ramp remap the canvas's dim reads its capture through (modalColour),
// as the same custom properties, for the layer to set on what a modal dims.
export async function applySkin(
  document: Document,
  palette: Palette,
  frames: readonly SkinFrame[],
  layer: HTMLElement,
): Promise<LayoutValues> {
  const dim = modalColour(palette);
  const colours = skinColours(palette);
  writeLayoutProperties(colours.lit, layer);
  setThemeColours(palette.colours, layer);
  setPageDivider(
    {
      colour: Number.parseInt(palette.colours.ink!.slice(1), 16),
      thickness: DEATH_CARD.dividerWidth,
    },
    layer,
  );
  const cut = (canvas: HTMLCanvasElement) =>
    cutFrame(document, canvas, { height: canvas.height, width: canvas.width, x: 0, y: 0 });
  const urls = await Promise.all(
    frames.map(({ rect, source }) =>
      Promise.all([
        cutFrame(document, source, rect),
        cut(remappedFrame(document, dim, source, rect)),
      ]),
    ),
  );
  const dimmed: Record<string, string> = {
    ...colours.dimmed,
    ...themeColours(
      Object.fromEntries(
        Object.entries(palette.colours).map(([name, colour]) => [name, remappedHex(dim, colour)]),
      ),
    ),
    "--ui-page-divider-colour": remappedHex(dim, palette.colours.ink!),
  };
  frames.forEach(({ name, slice: insets }, index) => {
    const [url, dimmedUrl] = urls[index]!;
    dimmed[`--${name}-image`] = `url("${dimmedUrl}")`;
    if (insets === undefined) {
      writeLayoutProperties({ [`--${name}-image`]: `url("${url}")` }, layer);
      return;
    }
    const { bottom, left, right, top } = insets;
    setNineSlice(name, { slice: insets, url }, layer);
    writeLayoutProperties(
      {
        [`--${name}-border`]: [top, right, bottom, left].map(slice).join(" "),
        [`--${name}-bottom`]: bottom,
        [`--${name}-left`]: left,
        [`--${name}-right`]: right,
        [`--${name}-top`]: top,
      },
      layer,
    );
  });
  refreshTextButtonFrames(layer);
  return dimmed;
}
