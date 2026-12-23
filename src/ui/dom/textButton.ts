import {
  BUTTON_FRAME_CLASS,
  BUTTON_FRAME_CONTENT_CLASS,
} from "@andornaut/game-kit/runtime/ui/uiTheme";

import { createGameButton } from "../binding/index.ts";
import { setTextButtonRole } from "./buttonLayout.ts";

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
