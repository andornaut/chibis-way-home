import { focusTarget, inputModality } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";

import type { MapView } from "../ui/index.ts";

export type MapFocus = "continue" | { readonly destination: string };

export function canFocusMapButton(button: HTMLButtonElement): boolean {
  return (
    button.isConnected &&
    button.closest(":disabled, [hidden], [inert], [aria-disabled='true' i]") === null
  );
}

export function keyboardCurrentMarker(button: HTMLElement): boolean {
  const page = button.ownerDocument;
  return (
    button.getAttribute("aria-current") === "location" &&
    page.activeElement === button &&
    inputModality(page) === "keyboard"
  );
}

export function mapSelectionOpener(view: MapView | undefined, id: string): MapFocus | undefined {
  const marker = view?.destinations.get(id);
  if (marker && keyboardCurrentMarker(marker) && canFocusMapButton(marker)) {
    return { destination: id };
  }
  const next = view?.buttons.continue;
  if (next && next.ownerDocument.activeElement === next && canFocusMapButton(next)) {
    return "continue";
  }
  return undefined;
}

// A revealed Map may already have landed on its safe default. Keep focus on any other owner.
export function restoreMapFocus(view: MapView, restore: MapFocus): void {
  const next = view.buttons.continue;
  const page = next.ownerDocument;
  if (page.hidden || (page.activeElement !== page.body && page.activeElement !== next)) {
    return;
  }
  if (restore === "continue") {
    if (canFocusMapButton(next)) {
      focusTarget(next);
    }
    return;
  }
  const marker = view.destinations.get(restore.destination);
  if (
    inputModality(page) === "keyboard" &&
    marker?.getAttribute("aria-current") === "location" &&
    canFocusMapButton(marker)
  ) {
    focusTarget(marker);
  }
}
