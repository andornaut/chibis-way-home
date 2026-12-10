import type { ModalInputGate, ModalInputScope } from "@andornaut/game-kit/runtime/input/modalInput";
import type { ModalOptions } from "@andornaut/game-kit/runtime/web/ui/dom/modalLayer";
import type { Scene } from "phaser";

import { TOUCH } from "../data/touch.ts";
import type { CardFrame } from "../ui/index.ts";
import { sceneDomUi } from "./domUi.ts";
import { modalInput, type SceneInput } from "./modalInput.ts";

export interface CardModalOptions {
  // The scene's dismissal: Escape, P, back and a tap on the backdrop call it. Omit for a card the
  // player must answer, which neither those nor a tap outside it close.
  readonly close?: () => void;
  // The keyboard routing the scene adds to the layer's own for the card.
  readonly foreground?: ModalOptions["foreground"];
  // Whether a primary touch on the backdrop now keeps its compatibility mouse events from the card
  // its dismissal exposes.
  readonly keepTouchMouse?: () => boolean;
}

// The scene's input as the frame's gate. The scene opens and closes its own scope, so the frame's
// scope reads it, and closing the frame leaves it open. A pinned frame pins the scene's scope. The
// frame hears when the scene's input accepts again, so a card covered when it opened takes input
// once the card above closes; covering needs no notice, as the layer makes a covered card inert and
// the scene clears its own held controls.
export function frameInput(
  input: Pick<SceneInput, "accepts" | "capture" | "open" | "subscribe">,
): ModalInputGate {
  const scope: ModalInputScope = {
    accepts: () => input.accepts(),
    capture: () => input.capture(),
    close: () => {},
  };
  return {
    accepts: scope.accepts,
    capture: scope.capture,
    open(options) {
      if (options?.pinned === true) {
        input.open(options);
      }
      return scope;
    },
    subscribe(listener) {
      let accepted = input.accepts();
      listener();
      return input.subscribe(() => {
        const accepts = input.accepts();
        if (accepts && !accepted) {
          listener();
        }
        accepted = accepts;
      });
    },
  };
}

function keepTouchMouse(eligible: () => boolean, backdrop: HTMLElement): () => void {
  const down = (event: PointerEvent) => {
    if (
      event.pointerType === "touch" &&
      event.isPrimary &&
      event.button === 0 &&
      !backdrop.ownerDocument.hidden &&
      backdrop.closest("[hidden], [inert]") === null &&
      eligible()
    ) {
      event.preventDefault();
    }
  };
  backdrop.addEventListener("pointerdown", down, true);
  return () => backdrop.removeEventListener("pointerdown", down, true);
}

// Opens card's kit modal frame on the scene's modal layer, in dialog isolation over its backdrop,
// under the scene's modal input. A closeable card closes on a tap on the backdrop (the kit's
// outside tap: a press that lands there and lifts within TOUCH.tapMaxDistance). Returns the
// frame's close, or undefined without the HTML UI.
export function openCardModal(
  scene: Scene,
  options: CardModalOptions,
  card: CardFrame,
): (() => void) | undefined {
  const layer = sceneDomUi(scene)?.modals;
  if (layer === undefined) {
    return undefined;
  }
  const { close, foreground } = options;
  const session = card.frame.open({
    layer:
      foreground === undefined
        ? layer
        : { ...layer, open: (modal, dialog) => layer.open({ ...modal, foreground }, dialog) },
    ...(close === undefined
      ? {}
      : {
          close,
          input: frameInput(modalInput(scene)),
          outsideTap: { tapMaxDistance: TOUCH.tapMaxDistance },
        }),
  });
  const release =
    options.keepTouchMouse === undefined
      ? () => {}
      : keepTouchMouse(options.keepTouchMouse, card.backdrop);
  return () => {
    release();
    session.close();
  };
}
