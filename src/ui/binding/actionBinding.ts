import type { HoldRule } from "@andornaut/game-kit/runtime/input/hold";
import type { ForegroundAction } from "@andornaut/game-kit/runtime/web/input/dom/foregroundInput";
import type {
  HoldAction,
  HoldActionBinding,
} from "@andornaut/game-kit/runtime/web/input/dom/holdActions";
import {
  type ActionRoot,
  type ActionRootContext,
  actionRootOf,
  type ActionView,
  createActionRoot,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import {
  type ButtonAppearance,
  type ButtonContent,
  type ButtonOptions,
  type ButtonState,
  type ButtonView,
  createButton,
} from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { createCloseButton } from "@andornaut/game-kit/runtime/web/ui/dom/closeButton";
import type { PressGuard } from "@andornaut/game-kit/runtime/web/ui/dom/domPress";
import {
  createFormRow,
  type FormRowOptions,
  type FormRowView,
} from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import {
  createHudDisc,
  type HudDiscOptions,
  type HudDiscView,
} from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";
import {
  createNavigationDisc,
  type NavigationDiscOptions,
  type NavigationDiscView,
} from "@andornaut/game-kit/runtime/web/ui/dom/navigationControl";
import {
  createPager,
  type PagerOptions,
  type PagerView,
} from "@andornaut/game-kit/runtime/web/ui/dom/pager";
import { readUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

import { TOUCH } from "../../data/touch.ts";

// A scene's action on one of its controls. Every press, hold and confirming key reaches it through
// the kit action root that owns the control (runtime/web/ui/dom/actionRoot).
export type GameAction = Omit<HoldAction, "rule">;

// The game's hold rule, the same on every root: a press held TOUCH.actionHoldMilliseconds acts
// once, and one that travels past TOUCH.tapMaxDistance base px at the pressed element does
// nothing.
const HOLD_MS = TOUCH.actionHoldMilliseconds;

function slopPx(element: HTMLElement): number {
  return TOUCH.tapMaxDistance * readUnit(element);
}

export type GameActionRootOptions = Pick<ActionRootContext, "guard" | "pointerRelease">;

// A kit action root on element with the game's hold rule.
export function createGameActionRoot(
  options: GameActionRootOptions,
  element: HTMLElement,
): ActionRoot {
  return createActionRoot(
    { allowNonPrimaryTouch: true, current: () => true, ...options, holdMs: HOLD_MS, slopPx },
    element,
  );
}

// A kit control a view built before its scene binds it, and the scene's action on it once bound.
// A pager's steps run the pager's own action.
interface KitControl {
  action?: GameAction;
  readonly own: boolean;
  readonly view: ActionView & { dispose(): void };
}

const kitControls = new WeakMap<HTMLElement, KitControl>();

function registerKitControl<View extends ActionView & { dispose(): void }>(
  view: View,
  own = false,
): View {
  kitControls.set(view.element, { own, view });
  return view;
}

// The bound scene action of a kit control, while its root admits presses and the action is
// available.
function boundAction(element: HTMLElement): GameAction | null {
  const action = kitControls.get(element)?.action;
  return action !== undefined &&
    actionRootOf(element)?.guard.gate.accepts() === true &&
    action.available()
    ? action
    : null;
}

// The rule a kit control takes at creation. Its root's rule replaces it at every press.
function controlRule(mounted: { element?: HTMLElement }): HoldRule {
  return {
    holdMs: HOLD_MS,
    get slopPx() {
      return mounted.element === undefined ? 0 : slopPx(mounted.element);
    },
  };
}

// A standard button's state, read from its element.
function elementState(element: HTMLButtonElement): ButtonState {
  const pressed = element.getAttribute("aria-pressed");
  return {
    availability: {
      kind: element.hidden ? "omitted" : element.disabled ? "disabled" : "available",
    },
    ...(pressed === "true" || pressed === "false" ? { toggled: pressed === "true" } : {}),
  };
}

// Every element bound through bindGameAction.
const boundElements = new WeakSet<HTMLElement>();

// Whether a click on target belongs to element: no other bound control lies between them.
function nearestBound(element: HTMLElement, target: EventTarget | null): boolean {
  for (
    let node = target instanceof Element ? target : null;
    node !== null && node !== element;
    node = node.parentElement
  ) {
    if (node instanceof HTMLElement && boundElements.has(node)) {
      return false;
    }
  }
  return true;
}

// Binds action on root: a kit control takes it as its own action, any other element as a root
// action, which answers only clicks no nested bound control takes. Returns its removal.
export function bindGameAction(root: ActionRoot, action: GameAction): () => void {
  const { element } = action;
  const control = kitControls.get(element);
  const unbind =
    control === undefined
      ? root.bind(
          {
            activate: action.activate,
            admitClick: (event) => nearestBound(element, event.target),
            available: action.available,
            ...(action.hold === undefined ? {} : { hold: action.hold }),
            get identity() {
              return action.identity;
            },
            ...(action.ownAriaDisabled === undefined
              ? {}
              : { ownAriaDisabled: action.ownAriaDisabled }),
            ...(action.beginPressFeedback === undefined
              ? {}
              : { beginPressFeedback: action.beginPressFeedback }),
          },
          element,
        )
      : root.bindView(control.view);
  boundElements.add(element);
  if (control !== undefined && !control.own) {
    control.action = action;
  }
  return () => {
    unbind();
    boundElements.delete(element);
    if (control?.action === action) {
      delete control.action;
    }
  };
}

export function createGameButton(
  document: Document,
  appearance: ButtonAppearance,
  content: ButtonContent,
  options?: Pick<
    ButtonOptions,
    "admitNativeClick" | "getState" | "onPointerRefusal" | "onUnavailable"
  >,
): ButtonView {
  const mounted: { element?: HTMLElement } = {};
  const view = createButton(document, {
    appearance: { ...appearance, layout: "caller" },
    content,
    getAction: boundAction,
    getState: elementState,
    ...options,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  return registerKitControl(view);
}

// The kit's modal close button (closeButton.css) with its X glyph, named name and bound as
// createGameButton binds a button.
export function createGameCloseButton(document: Document, name: string): ButtonView {
  const mounted: { element?: HTMLElement } = {};
  const view = createCloseButton(document, {
    getAction: boundAction,
    getState: elementState,
    name,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  return registerKitControl(view);
}

// A kit form row as a standard control: the whole row takes the action its scene binds to it.
export function createGameFormRow(
  document: Document,
  options: Omit<FormRowOptions, "getAction" | "pressFeedback" | "rule">,
): FormRowView {
  const mounted: { element?: HTMLElement } = {};
  const view = createFormRow(document, {
    ...options,
    getAction: boundAction,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  return registerKitControl(view);
}

export interface GamePager {
  // Previous and Next as the actions a scene binds, in that order.
  readonly actions: readonly [GameAction, GameAction];
  readonly view: PagerView;
}

// A pager on the kit's (pager.css): Previous, the page count and Next. Its buttons are kit
// controls its scene binds, and each runs the pager's own step under its guard, or its refusal.
export function createGamePager(
  document: Document,
  options: Omit<PagerOptions, "pressFeedback" | "rule">,
): GamePager {
  const mounted: { element?: HTMLElement } = {};
  const view = createPager(document, {
    ...options,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  const action = (button: ButtonView): GameAction => {
    registerKitControl(button, true);
    return {
      activate: () => button.holdAction()?.activate(),
      available: () => true,
      element: button.element,
    };
  };
  return { actions: [action(view.previous), action(view.next)], view };
}

// The kit's HUD disc, bound as createGameButton binds a button. Its state is read from its
// element unless getState gives it.
export function createGameHudDisc(
  document: Document,
  disc: Omit<HudDiscOptions, "getAction" | "pressFeedback" | "rule">,
): HudDiscView {
  const mounted: { element?: HTMLElement } = {};
  const view = createHudDisc(document, {
    getState: elementState,
    ...disc,
    getAction: boundAction,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  return registerKitControl(view);
}

// The kit's navigation entry disc, bound as createGameHudDisc binds a HUD disc.
export function createGameNavigationDisc(
  document: Document,
  disc: Omit<NavigationDiscOptions, "getAction" | "getState" | "pressFeedback" | "rule">,
): NavigationDiscView {
  const mounted: { element?: HTMLElement } = {};
  const view = createNavigationDisc(document, {
    ...disc,
    getAction: boundAction,
    getState: elementState,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  return registerKitControl(view);
}

export function disposeGameButtons(root: HTMLElement): void {
  kitControls.get(root)?.view.dispose();
  for (const button of root.querySelectorAll<HTMLElement>(".ui-standard-button")) {
    kitControls.get(button)?.view.dispose();
  }
}

// A cold factory control (the crash screen's and the loading failure card's) on its own root, its
// element's own click listener keeping its original guarded callback. readUnit supplies CSS unit 1
// outside the game's fitted UI layer.
export const bindFactoryAction: HoldActionBinding = (action) => {
  const gate = {
    accepts: action.available,
    capture: () => {
      const accepted = action.available();
      return () => accepted && action.available();
    },
  };
  const root = createGameActionRoot({ guard: { gate } }, action.element);
  root.bindHoldAction(action);
  return () => root.dispose();
};

// Foreground keyboard and secondary clicks reuse the exact guarded action of the root that owns
// target. Enter and Space confirm on their keydown through that action, so a native button's
// action is not left to the browser's click.
export function foregroundAction(target: EventTarget): ForegroundAction | null {
  const element =
    target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null;
  const action = element === null ? null : actionRootOf(element)?.resolveForeground(target);
  if (action === null || action === undefined) {
    return null;
  }
  const { activate, available, beginPressFeedback, identity } = action;
  return {
    activate,
    available,
    ...(beginPressFeedback === undefined ? {} : { beginPressFeedback }),
    element: action.element,
    identity,
  };
}

// The keyboard focus order of each scene view, in its scene's control order.
const focusOrders = new WeakMap<HTMLElement, () => readonly HTMLElement[]>();

// Declares view's focus order. Returns its removal.
export function declareFocusOrder(
  targets: () => readonly HTMLElement[],
  view: HTMLElement,
): () => void {
  focusOrders.set(view, targets);
  return () => {
    if (focusOrders.get(view) === targets) {
      focusOrders.delete(view);
    }
  };
}

export function foregroundTargets(root: HTMLElement): readonly HTMLElement[] {
  for (let node: HTMLElement | null = root; node !== null; node = node.parentElement) {
    const targets = focusOrders.get(node)?.() ?? [];
    if (targets.length > 0) {
      return [...new Set(targets)].filter(
        (target) => root.contains(target) && target.tabIndex >= 0,
      );
    }
  }
  return [...root.querySelectorAll<HTMLElement>("button,a[href],input,select,textarea,[tabindex]")];
}

// A page's declared default action: the control its keyboard focus starts on, wherever it sits in
// the focus order.
const DEFAULT_ACTION = "data-default-action";

export function declareDefaultAction(element: HTMLElement): void {
  element.setAttribute(DEFAULT_ACTION, "");
}

export function isDefaultAction(element: HTMLElement): boolean {
  return element.hasAttribute(DEFAULT_ACTION);
}

export function foregroundSkip(root: HTMLElement): ForegroundAction | null {
  const skip = root.querySelector<HTMLElement>('[data-control="skip"]');
  return skip === null || skip.hidden ? null : foregroundAction(skip);
}

export function foregroundPolicy(root: HTMLElement): {
  readonly guard?: PressGuard;
  readonly resolve: typeof foregroundAction;
  readonly skip: () => ForegroundAction | null;
  readonly targets: () => readonly HTMLElement[];
} {
  const guard = actionRootOf(root)?.guard;
  return {
    ...(guard === undefined ? {} : { guard }),
    resolve: foregroundAction,
    skip: () => foregroundSkip(root),
    targets: () => foregroundTargets(root),
  };
}
