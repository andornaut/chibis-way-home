import { createChromeSvg } from "@andornaut/game-kit/runtime/web/ui/dom/vectorChrome";

export function createCloseGlyph(document: Document): SVGSVGElement {
  const glyph = createChromeSvg(document, { height: 24, width: 24 }, []);
  glyph.classList.add("ui-close-glyph");
  glyph.innerHTML =
    '<path d="M7 7 17 17 M17 7 7 17" fill="none" stroke-linecap="round" stroke-width="2"/>';
  return glyph;
}
