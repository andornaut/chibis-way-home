import { requiredFontFace } from "@andornaut/game-kit/runtime/load/dom/requiredFonts";
import type { RequiredLoadingResource } from "@andornaut/game-kit/runtime/load/loadingAttempts";

import { FONT_ROLES } from "../layout/index.ts";

const UI_FONTS = {
  display: "block",
  faces: [
    {
      key: FONT_ROLES.body,
      role: "body",
      style: "normal",
      url: "/art/fonts/chibi-sans/ChibiSans-Regular.woff2",
      weight: "400",
    },
    {
      key: FONT_ROLES.heading,
      role: "heading",
      style: "normal",
      url: "/art/fonts/chibi-sans/ChibiSans-Bold.woff2",
      weight: "700",
    },
  ],
  family: "Chibi Sans",
  format: "woff2",
} as const;

export const UI_FONT_FAMILY = UI_FONTS.family;
export const UI_FONT_RESOURCES = UI_FONTS.faces;

// Each face, registered at most once per document by the kit, which adds it to document.fonts
// without loading it, so native font faces avoid inline styles and start loading only when the
// UI requests them. Undefined when the document has no font set or FontFace is unavailable.
function uiFontResources(document: Document): readonly RequiredLoadingResource[] | undefined {
  const resources = UI_FONT_RESOURCES.map(({ style, url, weight }) =>
    requiredFontFace(
      { document, loading: "lazy" },
      {
        descriptors: { display: UI_FONTS.display, style, weight },
        family: UI_FONT_FAMILY,
        source: `url("${url}") format("${UI_FONTS.format}")`,
      },
    ),
  );
  return resources.every((resource) => resource !== undefined) ? resources : undefined;
}

export function registerUiFonts(document: Document): void {
  uiFontResources(document);
}

// Successful faces stay registered; only an errored face is replaced for an explicit retry.
export function requiredUiFonts(document: Document): readonly RequiredLoadingResource[] {
  const resources = uiFontResources(document);
  if (resources === undefined) {
    throw new Error("Required UI fonts are unavailable");
  }
  return resources;
}
