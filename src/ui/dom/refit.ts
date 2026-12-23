import { watchRefits } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";

// Measured layouts in the HTML UI: kit action groups and modal frames place their parts from
// sizes measured in the page, so each runs its layout now and again on the kit's refits
// (watchRefits): when its element, an ancestor or its content changes, on the layer's refit
// (refitWithin) and when the fonts load. A layout that is not rendered skips its pass and runs
// once it shows.

// Whether element has a box to measure.
export function rendered(element: Element): boolean {
  return element.isConnected && element.getBoundingClientRect().width > 0;
}

// Reports a layout whose parts do not fit, naming it by its element's id or class.
export function warnLayoutMiss(element: Element, error: RangeError): void {
  console.warn(`UI layout ${element.id || element.className} does not fit`, error);
}

// Runs layout now and on each of the kit's refits of element until the returned removal. A
// refit whose parts do not fit keeps the last placement.
export function watchLayout(layout: () => unknown, element: HTMLElement): () => void {
  layout();
  return watchRefits(() => {
    try {
      layout();
    } catch (error) {
      if (!(error instanceof RangeError)) {
        throw error;
      }
      warnLayoutMiss(element, error);
    }
  }, element);
}
