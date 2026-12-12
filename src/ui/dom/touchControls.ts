import { centredAt } from "@andornaut/game-kit/runtime/rect";
import { TOUCH_KNOB_FRAME, TOUCH_RING_FRAME } from "@andornaut/game-kit/runtime/ui/touchChrome";
import { BUTTON_RESET_CLASS } from "@andornaut/game-kit/runtime/ui/uiTheme";
import {
  type HudDiscView,
  setHudDiscHitArea,
} from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { TOUCH_LAYOUT } from "../../data/layout.ts";
import type { Point, Size } from "../../data/types/index.ts";
import { createGameHudDisc } from "../binding/index.ts";
import {
  type TouchChromeColours,
  touchChromeLayers,
  type TouchChromePose,
} from "../chrome/touchChrome.ts";
import {
  HUD_DISC_SIZES,
  pressHitArea,
  type TouchControl,
  type TouchLayout,
} from "../layout/index.ts";
import { createPaletteSvg } from "./chrome.ts";

export const TOUCH_CONTROLS_PROPERTIES: LayoutValues = {
  "--touch-canvas-height": 0,
  "--touch-canvas-width": 0,
  "--touch-control-opacity": TOUCH_LAYOUT.opacity,
  "--touch-control-size": TOUCH_RING_FRAME,
  "--touch-control-x": 0,
  "--touch-control-y": 0,
  "--touch-view-shift-x": 0,
  "--touch-view-shift-y": 0,
};

// The move hint's parts.
export type TouchHintKind = "knob" | "move";

export interface TouchControlVisual {
  // The current canvas-base centre, including the play view's shift.
  readonly centre: Point;
  // Only the first frame of the existing press animation expands the ring.
  readonly expanded: boolean;
  readonly pose: TouchChromePose;
  readonly shown: boolean;
}

// Jump and Use: where they sit in the game area (touchLayout's buttons), whether they take
// presses (on a touch screen) and whether they show. A pressable pair that does not show still
// presses where it would show.
export interface TouchButtonsVisual {
  readonly layout: TouchLayout["buttons"];
  readonly pressable: boolean;
  readonly shown: boolean;
}

export interface TouchControlsState {
  readonly buttons: TouchButtonsVisual;
  readonly canvas: Size;
  readonly controls: Readonly<Record<TouchHintKind, TouchControlVisual>>;
  // Removed from the layer's play-view origin exactly once to recover the canvas origin.
  readonly viewShift: Point;
}

export interface TouchControlsView {
  // Jump and Use as the kit's HUD discs, whose pointer presses the scene holds (bindHudDiscHeld).
  readonly discs: Readonly<Record<TouchControl, HudDiscView>>;
  readonly parts: Readonly<Record<TouchHintKind, HTMLElement>>;
  readonly root: HTMLElement;
  render(state: TouchControlsState): void;
}

const BUTTONS: readonly TouchControl[] = ["jump", "use"];

// Whether target is Jump's or Use's disc in view, which take a pointer's presses for all their
// parts (touchControls.css).
export function onTouchDisc(
  view: TouchControlsView | undefined,
  target: EventTarget | null,
): boolean {
  return view !== undefined && BUTTONS.some((kind) => view.discs[kind].element === target);
}

// A touch button's art: its rest look, and its held look, which shows while the disc is pressed.
function buttonArt(
  document: Document,
  colours: TouchChromeColours,
  kind: TouchControl,
): HTMLElement {
  const art = document.createElement("span");
  const size = { height: TOUCH_RING_FRAME, width: TOUCH_RING_FRAME };
  for (const pose of ["rest", "held"] as const) {
    const svg = createPaletteSvg(
      document,
      colours,
      size,
      touchChromeLayers(colours, kind, pose, false),
    );
    svg.dataset.touchPose = pose;
    art.append(svg);
  }
  return art;
}

// The touch chrome, clipped to the whole canvas. The move hint is a drawing in the scene's
// supplied pose; Jump and Use are the kit's HUD discs on the touch art, named names, each pressing
// in its press area (setHudDiscHitArea) cut along the line midway between their faces. The scene retains
// its animation clock, visibility policy and window input geometry.
export function createTouchControls(
  document: Document,
  colours: TouchChromeColours,
  names: Readonly<Record<TouchControl, string>>,
): TouchControlsView {
  const root = document.createElement("div");
  root.className = "touch-controls-scene";
  root.setAttribute("aria-hidden", "true");
  writeLayoutProperties(TOUCH_CONTROLS_PROPERTIES, root);
  const discs = Object.fromEntries(
    BUTTONS.map((kind) => {
      const disc = createGameHudDisc(document, {
        art: buttonArt(document, colours, kind),
        className: `touch-disc ${BUTTON_RESET_CLASS}`,
        name: names[kind],
        pointer: "caller",
        size: "touch",
        sizes: HUD_DISC_SIZES,
      });
      disc.element.tabIndex = -1;
      disc.element.dataset.touchControl = kind;
      disc.element.hidden = true;
      // A mouse press on a disc is the playfield's (onTouchDisc): it neither focuses nor selects.
      disc.element.addEventListener("mousedown", (event) => event.preventDefault());
      root.append(disc.element);
      return [kind, disc];
    }),
  ) as Record<TouchControl, HudDiscView>;
  const kinds: readonly TouchHintKind[] = ["knob", "move"];
  const parts = Object.fromEntries(
    kinds.map((kind) => {
      const part = document.createElement("span");
      part.className = "touch-control";
      part.dataset.touchControl = kind;
      part.hidden = true;
      const size = kind === "knob" ? TOUCH_KNOB_FRAME : TOUCH_RING_FRAME;
      writeLayoutProperties({ "--touch-control-size": size }, part);
      root.append(part);
      return [kind, part];
    }),
  ) as Record<TouchHintKind, HTMLElement>;
  const looks = new Map<TouchHintKind, string>();
  const renderButtons = ({ layout, pressable, shown }: TouchButtonsVisual, shift: Point) => {
    for (const kind of BUTTONS) {
      const { art, press } = layout[kind];
      const { element } = discs[kind];
      element.hidden = !pressable;
      element.toggleAttribute("data-touch-unshown", !shown);
      writeLayoutProperties(
        { "--touch-control-x": art.x + shift.x, "--touch-control-y": art.y + shift.y },
        element,
      );
      setHudDiscHitArea(pressHitArea(art, press), discs[kind]);
    }
  };
  return {
    discs,
    parts,
    render({ buttons, canvas, controls, viewShift }) {
      writeLayoutProperties(
        {
          "--touch-canvas-height": canvas.height,
          "--touch-canvas-width": canvas.width,
          "--touch-view-shift-x": viewShift.x,
          "--touch-view-shift-y": viewShift.y,
        },
        root,
      );
      renderButtons(buttons, viewShift);
      for (const kind of kinds) {
        const visual = controls[kind];
        const part = parts[kind];
        const size = kind === "knob" ? TOUCH_KNOB_FRAME : TOUCH_RING_FRAME;
        const at = centredAt({ height: size, width: size }, visual.centre);
        writeLayoutProperties({ "--touch-control-x": at.x, "--touch-control-y": at.y }, part);
        part.hidden = !visual.shown;
        const look = `${visual.pose}:${visual.expanded}`;
        if (looks.get(kind) !== look) {
          part.replaceChildren(
            createPaletteSvg(
              document,
              colours,
              { height: size, width: size },
              touchChromeLayers(colours, kind, visual.pose, visual.expanded),
            ),
          );
          looks.set(kind, look);
        }
      }
    },
    root,
  };
}
