import type { HoldActionsBinding } from "@andornaut/game-kit/runtime/web/input/dom/holdActions";
import type { PressGuard } from "@andornaut/game-kit/runtime/web/ui/dom/domPress";

import {
  assertGameBound,
  bindGameAction,
  createGameActionRoot,
  declareFocusOrder,
  type GameAction,
} from "../ui/index.ts";
import { type SceneInput, trackActionBinding } from "./modalInput.ts";

export interface ActionRoute<Control> {
  readonly controls: readonly Control[];
  element(control: Control): HTMLElement;
  controlAt(event: PointerEvent): Control | null;
  readonly accepts?: () => boolean;
  readonly available?: (control: Control) => boolean;
  readonly guard?: PressGuard;
  readonly identity?: (control: Control) => unknown;
  readonly ownAriaDisabled?: (control: Control) => GameAction["ownAriaDisabled"];
  readonly land?: (control: Control) => void;
  readonly preventPointerDefault?: (control: Control, event: PointerEvent) => boolean;
  readonly show?: (control: Control | undefined) => void;
  readonly hold?: (control: Control) => void;
  activate(control: Control): void;
}

export interface ActionTarget {
  readonly preventDefault: boolean;
  readonly target: HTMLElement | Document;
  readonly view: HTMLElement;
}

// The scene maps controls and feedback; the view's kit action root owns tap and hold activation
// under the game's one hold rule.
export function bindSceneActions<Control>(
  at: ActionTarget,
  input: SceneInput,
  route: ActionRoute<Control>,
): HoldActionsBinding {
  const controls = new Map(route.controls.map((control) => [route.element(control), control]));
  const action = (control: Control): GameAction => {
    const ownAriaDisabled = route.ownAriaDisabled?.(control);
    return {
      activate: () => route.activate(control),
      available: () => route.accepts?.() !== false && route.available?.(control) !== false,
      element: route.element(control),
      ...(route.hold === undefined ? {} : { hold: () => route.hold!(control) }),
      get identity() {
        return route.identity === undefined ? control : route.identity(control);
      },
      ...(ownAriaDisabled === undefined ? {} : { ownAriaDisabled }),
    };
  };
  // These existing root policies keep UI focus and implicit capture separate from canvas input.
  const down = (event: PointerEvent) => {
    const control = route.controlAt(event);
    if (control === null) {
      return;
    }
    if (at.preventDefault || route.preventPointerDefault?.(control, event)) {
      event.preventDefault();
    }
    if (event.target instanceof Element && event.target.hasPointerCapture(event.pointerId)) {
      event.target.releasePointerCapture(event.pointerId);
    }
  };
  at.target.addEventListener("pointerdown", down as EventListener, true);
  const root = createGameActionRoot(
    {
      guard: route.guard ?? { gate: input },
      pointerRelease: {
        onPressChange: (element) => {
          const control = element === null ? undefined : controls.get(element);
          if (control !== undefined) {
            route.land?.(control);
          }
          route.show?.(control);
        },
        pointerTarget: at.target,
        resolvePointer: (event) => {
          const control = route.controlAt(event);
          return control === null ? null : route.element(control);
        },
      },
    },
    at.view,
  );
  const stopFocusOrder = declareFocusOrder(() => route.controls.map(route.element), at.view);
  const unbind: (() => void)[] = [];
  const release = () => {
    stopFocusOrder();
    unbind.splice(0).forEach((stop) => stop());
    root.dispose();
  };
  release.cancel = () => root.cancel();
  const binding = trackActionBinding(input, release);
  const dispose = () => {
    at.target.removeEventListener("pointerdown", down as EventListener, true);
    binding();
  };
  dispose.cancel = binding.cancel;
  try {
    for (const control of route.controls) {
      unbind.push(bindGameAction(root, action(control)));
    }
    assertGameBound(root);
  } catch (error) {
    dispose();
    throw error;
  }
  return dispose;
}

export type SceneButtonAction = Omit<GameAction, "available"> & {
  readonly available?: () => boolean;
  readonly preventTouchMouseDefault?: () => boolean;
  // The attribute that shows the button pressed: data-pressed, or the kit's data-ui-pressed for a
  // face on the kit's button frame states (buttonFrame.css).
  readonly pressedAttribute?: "data-pressed" | "data-ui-pressed";
};

export function bindSceneButtons(
  input: SceneInput,
  guard: PressGuard,
  actions: readonly SceneButtonAction[],
  root: HTMLElement,
): HoldActionsBinding {
  const elements = new Map(actions.map((action) => [action.element, action]));
  return bindSceneActions({ preventDefault: false, target: root, view: root }, input, {
    activate: (action) => action.activate(),
    available: (action) => action.available?.() !== false,
    controlAt: ({ target }) => {
      let element = target instanceof Element ? target : null;
      while (element !== null && root.contains(element)) {
        if (elements.has(element as HTMLElement)) {
          return elements.get(element as HTMLElement)!;
        }
        element = element.parentElement;
      }
      return null;
    },
    controls: actions,
    element: (action) => action.element,
    guard,
    hold: (action) => (action.hold ?? action.activate)(),
    identity: (action) => (action.identity === undefined ? action.element : action.identity),
    ownAriaDisabled: (action) => action.ownAriaDisabled,
    preventPointerDefault: (action, event) =>
      action.preventTouchMouseDefault !== undefined &&
      event.pointerType === "touch" &&
      event.isPrimary &&
      event.button === 0 &&
      !root.ownerDocument.hidden &&
      action.element.isConnected &&
      action.element.closest(":disabled, [hidden], [inert], [aria-disabled='true' i]") === null &&
      action.preventTouchMouseDefault(),
    show: (pressed) => {
      for (const action of actions) {
        if (action.element.getAttribute("data-ui-press-feedback") === "owned") {
          continue;
        }
        action.element.toggleAttribute(
          action.pressedAttribute ?? "data-pressed",
          action === pressed && action.element.getAttribute("aria-disabled") !== "true",
        );
      }
    },
  });
}
