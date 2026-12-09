import {
  capTop as kitCapTop,
  type FontFaceMetrics,
  type LineType,
} from "@andornaut/game-kit/runtime/text/fontFace";

import { CARD_CONTENT, DIALOGUE_LAYOUT, THEME_TEXT } from "../../data/layout.ts";

// Native bitmap fonts share one display scale; action labels use the heading weight.
export const FONT_SCALE = 1;
export const FONT_ROLES = {
  action: "font-title",
  body: "font-body",
  heading: "font-title",
} as const;

export const FONT_NATIVE_SIZE = 16;
export const FONT_METRICS = {
  body: { lineHeight: THEME_TEXT.body.lineHeight, size: THEME_TEXT.body.size },
  compactMainHeading: { lineHeight: 20, size: 17 },
  mainHeading: { lineHeight: THEME_TEXT.heading.lineHeight, size: THEME_TEXT.heading.size },
} as const;

// art: Chibi Sans's vertical metrics in both weights, as fractions of the font size: its
// hhea ascent and descent, which set a CSS line's content area, and its OS/2 cap height.
export const UI_FONT_FACE: FontFaceMetrics = {
  ascent: 1854 / 2048,
  capHeight: 1409 / 2048,
  descent: 434 / 2048,
};

// How far the cap height's top sits below the top of a CSS line box of type in the UI font (the
// kit's capTop).
export function capTop(type: LineType): number {
  return kitCapTop(UI_FONT_FACE, type);
}

// The interface's text roles, in base px: each is one class, ui-text-<role> in kebab case
// (src/ui/dom/ui.css), defined once from these values. body, heading, label and supporting are
// the kit theme's roles; the others are this game's.
export const TEXT_ROLE_STYLES = {
  ...THEME_TEXT,
  // A conversation's heading and line, on the dialogue panel's line pitch.
  dialogueHeading: {
    lineHeight: DIALOGUE_LAYOUT.text.pitch,
    size: FONT_METRICS.body.size,
    weight: 700,
  },
  dialogueLine: {
    lineHeight: DIALOGUE_LAYOUT.text.pitch,
    size: FONT_METRICS.body.size,
    weight: 400,
  },
  // A speaker's name, one line as tall as its tab.
  dialogueName: {
    lineHeight: DIALOGUE_LAYOUT.nameTab.height,
    size: FONT_METRICS.body.size,
    weight: 700,
  },
  // A stage face's number, one line as tall as its slot.
  stageNumber: { lineHeight: CARD_CONTENT.lineHeight, size: FONT_METRICS.body.size, weight: 400 },
  // The stage summary's zone name.
  summaryZone: { ...FONT_METRICS.compactMainHeading, weight: 700 },
} as const;
