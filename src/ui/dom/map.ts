import { writeLayoutProperties } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import {
  createModalFrame,
  type ModalFrameView,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";

import { MAP_LAYOUT } from "../../data/layout.ts";
import type { Point, Rect } from "../../data/types/index.ts";
import { createGameButton, declareDefaultAction } from "../binding/index.ts";
import type { MapAction } from "../input/mapInput.ts";
import { MAP_PAGE_FRAME, MAP_SCREEN, TEXT_ROLE_STYLES, UI_FONT_FACE } from "../layout/index.ts";
import { measuredActions } from "./actions.ts";
import type { TextInk, TextInkMeasure } from "./canvasInk.ts";
import { rendered, watchLayout } from "./refit.ts";
import { textButton } from "./textButton.ts";

export type DestinationLook = "current" | "locked" | "normal" | "unbuilt" | "visited";

export interface MapFace {
  readonly centre: Point;
  readonly id: string;
  readonly name: string;
  readonly state: DestinationLook;
}

export interface MapWords {
  readonly continue: string;
  readonly home: string;
  readonly states: Readonly<Record<DestinationLook, string>>;
  readonly title: string;
}

export interface MapView {
  readonly buttons: Readonly<Record<MapAction, HTMLButtonElement>>;
  readonly destinations: ReadonlyMap<string, HTMLButtonElement>;
  readonly letterbox: HTMLElement;
  readonly markers: ReadonlyMap<string, HTMLImageElement>;
  // The page: role dialog, named by its title, the map in its body and its footer row Back to
  // title on the left and Continue on the right.
  readonly page: ModalFrameView;
  readonly root: HTMLElement;
  readonly view: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
}

export const MAP_PROPERTIES = {
  "--map-bird-height": 0,
  "--map-bird-image": "none",
  "--map-bird-width": 0,
  "--map-bird-x": 0,
  "--map-bird-y": 0,
  "--map-focus-bottom": 0,
  "--map-focus-left": 0,
  "--map-focus-right": 0,
  "--map-focus-top": 0,
  "--map-height": 0,
  "--map-miniature-height": 0,
  "--map-miniature-image": "none",
  "--map-miniature-width": 0,
  "--map-miniature-x": 0,
  "--map-miniature-y": 0,
  "--map-width": 0,
  "--map-x": 0,
  "--map-y": 0,
};

function box(rect: Rect, element: HTMLElement): void {
  writeLayoutProperties(
    {
      "--map-height": rect.height,
      "--map-width": rect.width,
      "--map-x": rect.x,
      "--map-y": rect.y,
    },
    element,
  );
}

// How far a destination's focus ring reaches past its press box on each side, in base px: round
// the press box and its name's ink, MAP_LAYOUT.focusClearance clear of the ink. The name's line
// is centred on its box, so its baseline sits half the font's ascent less its descent below the
// box's middle.
function focusGroup(hit: Rect, label: Rect, ink: TextInk, element: HTMLElement): void {
  const clear = MAP_LAYOUT.focusClearance;
  const { size } = TEXT_ROLE_STYLES.label;
  const centre = label.x + label.width / 2;
  const baseline =
    label.y + label.height / 2 + ((UI_FONT_FACE.ascent - UI_FONT_FACE.descent) * size) / 2;
  const name = {
    bottom: baseline + ink.fall + clear,
    left: centre - ink.left - clear,
    right: centre + ink.right + clear,
    top: baseline - UI_FONT_FACE.capHeight * size - ink.rise - clear,
  };
  writeLayoutProperties(
    {
      "--map-focus-bottom": Math.max(0, name.bottom - (hit.y + hit.height)),
      "--map-focus-left": Math.max(0, hit.x - name.left),
      "--map-focus-right": Math.max(0, name.right - (hit.x + hit.width)),
      "--map-focus-top": Math.max(0, hit.y - name.top),
    },
    element,
  );
}

// The map on the kit's modal frame as a menu page whose body bleeds under its header and footer
// (MAP_PAGE_FRAME): the title in the header, the destinations in the body and Back to title and
// Continue in the footer. Marker press areas keep their canvas geometry. Names remain separate
// from those press areas; measure gives their ink in the loaded font (canvasInk). A press on a
// destination that is not open calls refuse with its button and its name.
export function createMap(
  document: Document,
  measure: TextInkMeasure,
  refuse: (parts: readonly HTMLElement[]) => void,
  words: MapWords,
  faces: readonly MapFace[],
): MapView {
  const root = document.createElement("div");
  root.className = "map-scene";
  const letterbox = document.createElement("div");
  letterbox.className = "map-letterbox";
  letterbox.setAttribute("aria-hidden", "true");
  const view = document.createElement("div");
  view.className = "ui-view map-view";
  writeLayoutProperties(MAP_PROPERTIES, view);
  const page = createModalFrame(document, {
    cardClassName: "map-page",
    id: "map",
    title: words.title,
  });
  const content = document.createElement("div");
  content.className = "map-content";
  // Back to title then Continue, left to right in screen and focus order. Continue is the screen's
  // default action.
  const buttons = {
    continue: textButton(document, words.continue, true),
    home: textButton(document, words.home),
  };
  buttons.continue.dataset.control = "continue";
  buttons.home.dataset.control = "home";
  declareDefaultAction(buttons.continue);
  const footer = [buttons.home, buttons.continue];
  page.footer.element.append(...footer);
  const destinations = new Map<string, HTMLButtonElement>();
  const markers = new Map<string, HTMLImageElement>();
  for (const face of faces) {
    const { centre, id, name, state } = face;
    const marker = document.createElement("img");
    marker.className = "map-marker";
    marker.alt = "";
    marker.draggable = false;
    const label = document.createElement("p");
    label.className = "map-label ui-text-label";
    label.setAttribute("aria-hidden", "true");
    label.textContent = name;
    const blocked = state === "locked" || state === "unbuilt";
    const { element: button } = createGameButton(
      document,
      { className: "map-destination" },
      { icon: marker, kind: "icon", name },
      {
        admitNativeClick: (event) => event.detail === 0,
        getState: () => ({ availability: { kind: blocked ? "pointer-refusal" : "available" } }),
        onPointerRefusal: () => refuse([button, label]),
      },
    );
    button.dataset.destination = id;
    button.dataset.state = state;
    button.tabIndex = -1;
    const descriptionId = `map-state-${id}`;
    button.setAttribute("aria-describedby", descriptionId);
    if (state === "current") {
      button.setAttribute("aria-current", "location");
    }
    const hit = {
      ...MAP_SCREEN.nodeHit,
      x: centre.x - MAP_SCREEN.nodeHit.width / 2,
      y: centre.y - MAP_SCREEN.nodeHit.height / 2,
    };
    const labelBox = {
      height: MAP_LAYOUT.label.height,
      width: MAP_LAYOUT.label.width,
      x: centre.x - MAP_LAYOUT.label.width / 2,
      y: centre.y + MAP_LAYOUT.label.top,
    };
    box(hit, button);
    focusGroup(hit, labelBox, measure(TEXT_ROLE_STYLES.label, name), button);
    box(
      {
        height: MAP_LAYOUT.zoneMarker,
        width: MAP_LAYOUT.zoneMarker,
        x: centre.x + MAP_SCREEN.marker.zone.x - (centre.x - MAP_SCREEN.nodeHit.width / 2),
        y: centre.y + MAP_SCREEN.marker.zone.y - (centre.y - MAP_SCREEN.nodeHit.height / 2),
      },
      marker,
    );
    const description = document.createElement("span");
    description.hidden = true;
    description.id = descriptionId;
    description.textContent = words.states[state];
    button.append(description);
    box(labelBox, label);
    content.append(button, label);
    destinations.set(id, button);
    markers.set(id, marker);
  }
  page.content.append(content);
  view.append(page.element);
  root.append(letterbox, view);
  const stopLayout = watchLayout(() => {
    if (rendered(page.element)) {
      page.layout(MAP_PAGE_FRAME, {
        footer: { actions: measuredActions(page.footer, footer) },
        scroll: "game",
      });
    }
  }, page.card);
  return {
    buttons,
    destinations,
    dispose() {
      stopLayout();
      page.dispose();
    },
    letterbox,
    markers,
    page,
    root,
    view,
  };
}
