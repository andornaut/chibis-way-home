import type { ModalFrameLayout } from "@andornaut/game-kit/runtime/ui/modalFrame";
import {
  createModalFrame,
  type ModalFrameView,
} from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";

import { CARD_CONTENT } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { declareDefaultAction } from "../binding/index.ts";
import { measuredActions } from "./actions.ts";
import { rendered, watchLayout } from "./refit.ts";
import { textButton } from "./textButton.ts";

export type OpeningAction = "continue" | "previous" | "skip";

// The play view the page fills.
const VIEW = { height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 } as const;

export interface OpeningView {
  readonly buttons: Readonly<Record<OpeningAction, HTMLButtonElement>>;
  readonly caption: HTMLElement;
  // The kit's modal frame laid out as a page over the opening's art.
  readonly frame: ModalFrameView;
  readonly root: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
  // Measures and places the page; undefined while it is not rendered.
  layout(): ModalFrameLayout | undefined;
}

export interface OpeningWords {
  readonly continue: string;
  // The screen's accessible name.
  readonly name: string;
  readonly previous: string;
  readonly skip: string;
}

// The opening on the kit's modal frame as a page (modalFrame.css): a region named by words.name,
// Skip in the header's end slot at the top right, the caption at the body's foot and Previous and
// Next in the footer at its start and end edges, alone or together. The focus moves in that order:
// Skip, then Previous when visible, then Next. Next is the screen's default action.
export function createOpeningView(document: Document, words: OpeningWords): OpeningView {
  const root = document.createElement("div");
  root.className = "opening-scene";
  const view = document.createElement("div");
  view.className = "ui-view";
  const frame = createModalFrame(document, {
    cardClassName: "opening-page",
    id: "opening",
    label: words.name,
  });
  // A story page is a named region, not a dialog.
  frame.card.setAttribute("role", "region");
  const caption = document.createElement("p");
  caption.className = "opening-caption ui-text-body";
  caption.setAttribute("aria-live", "polite");
  frame.content.append(caption);
  const buttons = {
    continue: textButton(document, words.continue, true),
    previous: textButton(document, words.previous),
    skip: textButton(document, words.skip),
  };
  for (const [action, button] of Object.entries(buttons)) {
    button.dataset.control = action;
  }
  buttons.previous.hidden = true;
  declareDefaultAction(buttons.continue);
  frame.footer.element.append(buttons.previous, buttons.continue);
  view.append(frame.element);
  root.append(view);
  const layout = () => {
    if (!rendered(frame.element)) {
      return undefined;
    }
    const [previous, next] = measuredActions(frame.footer, [buttons.previous, buttons.continue]);
    return frame.layout(
      {
        content: VIEW,
        gap: CARD_CONTENT.gap,
        padding: CARD_CONTENT.padding,
        variant: "page",
      },
      {
        ...(buttons.skip.hidden ? {} : { end: { content: buttons.skip } }),
        footer: {
          actions: [
            { ...previous!, edge: "start" },
            { ...next!, edge: "end" },
          ],
        },
      },
    ).frame;
  };
  const stopLayout = watchLayout(layout, frame.card);
  return {
    buttons,
    caption,
    dispose() {
      stopLayout();
      frame.dispose();
    },
    frame,
    layout,
    root,
  };
}

export function showOpeningCaption(text: string, view: OpeningView): void {
  view.caption.textContent = text;
}
