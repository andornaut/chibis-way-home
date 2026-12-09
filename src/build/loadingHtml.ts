import { generatedStylesheetLinkPlugin } from "@andornaut/game-kit/build/generatedStylesheetPlugin";
import { progressBarMarkup } from "@andornaut/game-kit/runtime/web/progress/dom/progressBar";
import type { Plugin } from "vite";

import {
  LOADING_HOST_CLASS,
  LOADING_TIMING,
  PROGRESS_RECT,
  stageProgressStyle,
} from "../loading/index.ts";

// The kit's DOM progress bar, pending, as markup and the stylesheet that lays it out at the same
// geometry and timing as the script-mounted bar, so its segment steps one whole pixel at a time.
// The game's name labels it.
const bar = progressBarMarkup({
  frame: PROGRESS_RECT,
  id: "game-loading-bar",
  labelledBy: "game",
  style: stageProgressStyle(),
  timing: LOADING_TIMING,
});

// A separate stylesheet preserves the page's self-only style policy before modules load. The bar,
// and the script-mounted bar that replaces it (mountLoading), stacks over the canvas, under a
// modal window too, and takes no presses.
export const LOADING_CSS = `
#game { position: relative; }
#game-loading {
  position: absolute; top: 0; left: 50%; width: ${PROGRESS_RECT.width}px;
  height: ${PROGRESS_RECT.height}px; pointer-events: none; z-index: 1;
  transform: translateX(-50%); transform-origin: top center;
}
.${LOADING_HOST_CLASS} { z-index: 1; }
${bar.css}`;

const MARKER = "%GAME_LOADING%";

// Initial HTML is the kit's pending bar in its wrapper, with no script or style inline.
export function loadingHtml(html: string): string {
  return html.replace(MARKER, `<div id="game-loading">${bar.html}</div>`);
}

// The kit's generated stylesheet plugin emits LOADING_CSS as assets/loading-<hash>.css, serves it
// in dev and links it from each page holding the marker; the second plugin then replaces the
// marker with the markup, so it must come after the first.
export function loadingPlugin(): Plugin[] {
  return [
    generatedStylesheetLinkPlugin({ css: LOADING_CSS, marker: MARKER, name: "loading" }),
    {
      name: "game-loading-indicator",
      transformIndexHtml: { handler: loadingHtml, order: "post" },
    },
  ];
}
