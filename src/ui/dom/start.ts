import { BUTTON_RESET_CLASS } from "@andornaut/game-kit/runtime/ui/uiTheme";
import { createControlGlyph } from "@andornaut/game-kit/runtime/web/ui/dom/controlGlyph";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { SCREEN } from "../../data/screen.ts";
import type { Rect } from "../../data/types/index.ts";
import { createGameNavigationDisc, declareDefaultAction } from "../binding/index.ts";
import { HUD_DISC_SIZES, PAUSE_DISC, type StartScreenLayout } from "../layout/index.ts";
import { type ActionsView, createActions } from "./actions.ts";
import { textButton } from "./textButton.ts";

export type StartControl = "exit" | "restart" | "start";

export interface StartWords {
  readonly continue: string;
  readonly exit: string;
  // The logo's text alternative.
  readonly logo: string;
  // The screen's accessible name.
  readonly name: string;
  readonly restart: string;
  readonly start: string;
}

export interface StartView {
  // The footer row: Start alone, or Restart on the left and Continue on the right.
  readonly actions: ActionsView;
  readonly buttons: ReadonlyMap<StartControl, HTMLButtonElement>;
  readonly logo: HTMLImageElement;
  readonly root: HTMLElement;
  // The polite status line below the action row, empty while it has no notice.
  readonly notice: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
  // Sets or, for undefined, clears the status line's text. The focus and the buttons stay where
  // they are.
  showNotice(text: string | undefined): void;
}

// Each box keeps the canvas layout's logical coordinates inside the shared play view.
export function startBoxProperties(rect: Rect): LayoutValues {
  return {
    "--start-height": rect.height,
    "--start-width": rect.width,
    "--start-x": rect.x,
    "--start-y": rect.y,
  };
}

// Exit's drawn disc, PAUSE_DISC.inset inside its art, from the game area's right and top edges.
export function exitEdges(art: Rect): LayoutValues {
  return {
    "--start-exit-right": SCREEN.width - (art.x + art.width - PAUSE_DISC.inset),
    "--start-exit-top": art.y + PAUSE_DISC.inset,
  };
}

function box(rect: Rect, element: HTMLElement): void {
  writeLayoutProperties(startBoxProperties(rect), element);
  element.classList.add("start-box");
}

export function createStart(
  document: Document,
  words: StartWords,
  layout: StartScreenLayout,
): StartView {
  const root = document.createElement("div");
  root.className = "start-scene";
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", words.name);
  const view = document.createElement("div");
  view.className = "ui-view start-view";
  const nav = document.createElement("div");
  nav.className = "start-nav ui-frame";
  box(layout.nav, nav);
  const logo = document.createElement("img");
  logo.alt = words.logo;
  logo.draggable = false;
  box(layout.logo, logo);
  // DOM order is the keyboard order, left to right as the row shows: Restart, when saved, then
  // Start or Continue, the screen's default action; Exit, in the nav bar, comes last.
  const buttons = new Map<StartControl, HTMLButtonElement>();
  const action = (control: "restart" | "start", label: string) => {
    const button = textButton(document, label, control === "start");
    button.dataset.control = control;
    buttons.set(control, button);
    return button;
  };
  if (layout.saved) {
    action("restart", words.restart);
  }
  declareDefaultAction(action("start", layout.saved ? words.continue : words.start));
  const actions = createActions(document, [...buttons.values()], {
    className: "start-actions",
    width: SCREEN.width,
  });
  writeLayoutProperties({ "--start-action-y": layout.actionY }, actions.element);
  const notice = document.createElement("p");
  notice.className = "start-notice ui-text-body";
  notice.setAttribute("role", "status");
  writeLayoutProperties(
    { "--start-notice-width": layout.notice.width, "--start-notice-y": layout.notice.y },
    notice,
  );
  view.append(nav, logo, actions.element, notice);
  const at = layout.exit;
  if (at !== undefined) {
    const { element: button, face } = createGameNavigationDisc(document, {
      className: `start-icon-button ${BUTTON_RESET_CLASS}`,
      looks: { exit: { glyph: createControlGlyph(document, "exit"), name: words.exit } },
      mode: "exit",
      reducedMotion: () => false,
      size: "entry",
      sizes: HUD_DISC_SIZES,
    });
    button.dataset.control = "exit";
    box(at.hit, button);
    // Its drawn disc's distances from the game area's right and top, which start.css keeps clear
    // of the safe-area insets.
    button.classList.add("start-exit");
    writeLayoutProperties(exitEdges(at.art), button);
    box({ ...at.art, x: at.art.x - at.hit.x, y: at.art.y - at.hit.y }, face);
    buttons.set("exit", button);
    view.append(button);
  }
  root.append(view);
  return {
    actions,
    buttons,
    dispose: () => actions.dispose(),
    logo,
    notice,
    root,
    showNotice(text) {
      const shown = text ?? "";
      if (notice.textContent !== shown) {
        notice.textContent = shown;
      }
    },
  };
}
