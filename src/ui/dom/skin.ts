import { cssHex, hexColour } from "@andornaut/game-kit/runtime/colour";
import { cutFrameSkin, type SkinFrame } from "@andornaut/game-kit/runtime/web/ui/dom/buttonSkin";
import { setPageDivider } from "@andornaut/game-kit/runtime/web/ui/dom/controlPresentation";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import type { SliceInsets } from "@andornaut/game-kit/runtime/web/ui/dom/sheetFrames";

import { DEATH_CARD } from "../../data/layout.ts";
import { modalColour, type Palette } from "../dim/index.ts";
import { refreshTextButtonFrames } from "./buttonLayout.ts";
import { setThemeColours, setThemeFocusRing, themeColours } from "./theme.ts";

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

// A #rrggbb colour through remap.
function remappedHex(remap: (colour: number) => number, hex: string): string {
  return cssHex(remap(hexColour(hex)));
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

// Sets each UI colour on layer as --colour-<name>, and each frame for .ui-frame as the kit's
// cutFrameSkin cuts it: --<name>-image and --<name>-slice, its border widths as whole CSS px in
// --<name>-border, and its edges as unitless base px in --<name>-top, -right, -bottom and -left.
// A whole frame sets only --<name>-image. Resolves with the dimmed skin: each colour and frame
// image under the modal dim, the palette's ramp remap the canvas's dim reads its capture through
// (modalColour), as the same custom properties, for the layer to set on what a modal dims; and
// every image URL cut, lit and dimmed. A failed cut rejects, with no image URL left.
export async function applySkin(
  document: Document,
  palette: Palette,
  frames: readonly SkinFrame[],
  layer: HTMLElement,
): Promise<{ readonly dimmed: LayoutValues; readonly urls: readonly string[] }> {
  const dim = modalColour(palette);
  const colours = skinColours(palette);
  writeLayoutProperties(colours.lit, layer);
  setThemeColours(palette.colours, layer);
  setThemeFocusRing(palette.colours, layer);
  setPageDivider(
    {
      colour: hexColour(palette.colours.ink!),
      thickness: DEATH_CARD.dividerWidth,
    },
    layer,
  );
  const skin = await cutFrameSkin(document, { dim }, frames);
  writeLayoutProperties(skin.lit, layer);
  refreshTextButtonFrames(layer);
  return {
    dimmed: {
      ...colours.dimmed,
      ...themeColours(
        Object.fromEntries(
          Object.entries(palette.colours).map(([name, colour]) => [name, remappedHex(dim, colour)]),
        ),
      ),
      "--ui-page-divider-colour": remappedHex(dim, palette.colours.ink!),
      ...skin.dimmed,
    },
    urls: skin.urls,
  };
}
