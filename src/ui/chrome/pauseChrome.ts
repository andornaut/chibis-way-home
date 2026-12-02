import { MENU_GLYPH, PAUSE_GLYPH } from "../../data/layout.ts";
import { PAUSE_DISC } from "../layout/index.ts";
import type { TouchChromeColours, TouchChromeLayer } from "./touchChrome.ts";

export const PAUSE_CHROME_FRAME = PAUSE_DISC.frame;
export interface PauseChromeColours extends TouchChromeColours {
  readonly dslate: number;
  readonly navy: number;
}

// Only the glyph is art. The shared HUD disc draws the rim, ring and face, and pause.css paints
// the glyph in its state's ink.
export function pauseChromeLayers(
  colours: PauseChromeColours,
  mode: "exit" | "menu" | "pause" = "pause",
): readonly TouchChromeLayer[] {
  const bars = mode === "exit" ? [] : (mode === "menu" ? MENU_GLYPH : PAUSE_GLYPH).bars;
  return bars.map((rect) => ({ colour: colours.cream, kind: "rect", rect }));
}
