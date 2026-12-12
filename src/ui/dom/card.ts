import {
  BUTTON_FRAME_CLASS,
  BUTTON_FRAME_CONTENT_CLASS,
} from "@andornaut/game-kit/runtime/ui/uiTheme";

import { createGameButton } from "../binding/index.ts";
import type { CardWidth } from "../layout/index.ts";
import { setTextButtonRole } from "./buttonLayout.ts";
import { type CardFrame, createCardFrame } from "./cardFrame.ts";

export { type CardFrame, createCardFrame, kitCardFrame } from "./cardFrame.ts";

// A modal card of words in the HTML UI (cardFrame.ts): its title, optional text and its actions
// in a row or a stack in the frame's footer, below its scrolling body, with an optional close X.

export interface CardWords<Key extends string> {
  // Each button's key and label, left to right as they show, and whether it takes art's primary
  // button.
  readonly actions: readonly {
    readonly key: Key;
    readonly label: string;
    readonly primary?: boolean;
  }[];
  // Action orientation; stacked actions share full-width faces.
  readonly actionsLayout?: "row" | "stack";
  // A card the player must answer (role alertdialog) rather than one they may browse past.
  readonly alert?: boolean;
  // The close X's accessible name, for a card with one. The focus reaches it after the buttons.
  readonly close?: string;
  readonly text?: string;
  readonly title: string;
  readonly width: CardWidth;
}

export interface CardView<Key extends string> {
  readonly buttons: Readonly<Record<Key, HTMLButtonElement>>;
  readonly close?: HTMLButtonElement;
  // The card itself: role dialog, named by its title and described by its text.
  readonly dialog: HTMLElement;
  readonly frame: CardFrame;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
}

// The secondary text button's classes, for a kit component that builds its own buttons. Its face
// takes art's frame for its state through the kit's button frame (buttonFrame.css).
export const TEXT_BUTTON_APPEARANCE = {
  className: "ui-text-button",
  contentClassName: `ui-text-button-label ${BUTTON_FRAME_CONTENT_CLASS}`,
  face: { className: `ui-text-button-face ${BUTTON_FRAME_CLASS} ui-control-button` },
  layout: "caller",
} as const;

// A text button: its box is its face, art's frame with the label; the group that holds it gives
// it its press area. The button carries its role, which picks its frame.
export function textButton(document: Document, label: string, primary = false): HTMLButtonElement {
  const { element: button } = createGameButton(
    document,
    {
      ...TEXT_BUTTON_APPEARANCE,
      className: primary ? "ui-text-button ui-text-button-primary" : "ui-text-button",
      role: primary ? "primary" : "secondary",
    },
    { kind: "text", label },
  );
  setTextButtonRole(primary, button);
  return button;
}

// Sets a text button's label.
export function setTextButtonLabel(label: string, button: HTMLButtonElement): void {
  button.querySelector(".ui-text-button-label")!.textContent = label;
}

// The card for words, its dialog identified by id, which its title's and text's ids extend.
export function createCard<Key extends string>(
  document: Document,
  id: string,
  words: CardWords<Key>,
): CardView<Key> {
  const frame = createCardFrame(document, {
    ...(words.alert === undefined ? {} : { alert: words.alert }),
    ...(words.close === undefined ? {} : { close: words.close }),
    ...(words.text === undefined ? {} : { description: words.text }),
    id,
    title: words.title,
    width: words.width,
  });
  const buttons = Object.fromEntries(
    words.actions.map(({ key, label, primary }) => [key, textButton(document, label, primary)]),
  ) as Record<Key, HTMLButtonElement>;
  frame.setFooter(
    words.actions.map(({ key }) => buttons[key]),
    words.actionsLayout === "stack" ? { axis: "stack", stackWidth: "fill" } : {},
  );
  return {
    buttons,
    ...(frame.close === undefined ? {} : { close: frame.close }),
    dialog: frame.dialog,
    dispose: () => frame.dispose(),
    frame,
    root: frame.root,
  };
}

// A card holding one line of text over a backdrop that takes every tap: a status message with no
// title, buttons or close X.
export function createMessageCard(
  document: Document,
  id: string,
  text: string,
): Pick<CardFrame, "dispose" | "root"> {
  const frame = createCardFrame(document, { id, label: text, width: "small" });
  frame.dialog.setAttribute("role", "status");
  const message = document.createElement("p");
  message.className = "ui-card-text ui-text-body";
  message.textContent = text;
  frame.content.append(message);
  return frame;
}
