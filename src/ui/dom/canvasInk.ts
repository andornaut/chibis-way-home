import { UI_FONT_FAMILY } from "../chrome/uiFonts.ts";
import { UI_FONT_FACE } from "../layout/index.ts";
import type { LineInk } from "./stageSummary.ts";

const MEASURE_SCALE = 16;

// A line's ink, as LineInk, with how far it reaches left and right of the line's centre, in base
// px.
export interface TextInk extends LineInk {
  readonly left: number;
  readonly right: number;
}

// The ink of a line set in the UI font at a type role.
export type TextInkMeasure = (
  role: { readonly size: number; readonly weight: number },
  text: string,
) => TextInk;

// Measures text's ink in the loaded UI font through a 2D canvas, for a scene to hand to the
// layouts that space rows or fit a focus ring by ink. Without a canvas, a line's ink is taken as
// its cap height above the baseline and the font's descent below it, with no width.
export function canvasInk(document: Document): TextInkMeasure {
  const context = document.createElement("canvas").getContext("2d");
  if (context !== null) {
    context.textAlign = "center";
  }
  return ({ size, weight }, text) => {
    if (context === null) {
      return { fall: UI_FONT_FACE.descent * size, left: 0, right: 0, rise: 0 };
    }
    // Measured MEASURE_SCALE times larger, since a canvas reports whole pixels.
    context.font = `${weight} ${size * MEASURE_SCALE}px "${UI_FONT_FAMILY}"`;
    const {
      actualBoundingBoxAscent,
      actualBoundingBoxDescent,
      actualBoundingBoxLeft,
      actualBoundingBoxRight,
    } = context.measureText(text);
    return {
      fall: Math.max(0, actualBoundingBoxDescent / MEASURE_SCALE),
      left: actualBoundingBoxLeft / MEASURE_SCALE,
      right: actualBoundingBoxRight / MEASURE_SCALE,
      rise: Math.max(0, actualBoundingBoxAscent / MEASURE_SCALE - UI_FONT_FACE.capHeight * size),
    };
  };
}
