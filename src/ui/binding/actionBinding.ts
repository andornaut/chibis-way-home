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
  bindActionView,
  createActionRoot,
  type RootViewOptions,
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

// The scene actions each root binds on its kit controls. A kit control is bound at creation, root
// free (bindActionView), so the root that owns it at a press dispatches it; its action is the one
// that root's scene bound on it.
const sceneActions = new WeakMap<ActionRoot, Map<HTMLElement, GameAction>>();

// A kit control's scene action, while the root that owns it admits presses and the action is
// available.
function sceneAction(element: HTMLElement): GameAction | null {
  const root = actionRootOf(element);
  if (root === undefined) {
    return null;
  }
  const action = sceneActions.get(root)?.get(element);
  return action !== undefined && root.guard.gate.accepts() && action.available() ? action : null;
}

// Whether element is a kit control (the kit's standard button class), which takes its binding at
// creation.
function isKitControl(element: HTMLElement): boolean {
  return element.classList.contains("ui-standard-button");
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

// Binds action on root: a kit control takes it as its scene action, any other element as a root
// action, which answers only clicks no nested bound control takes (the kit's root acts through the
// nearest bound control). Returns its removal.
export function bindGameAction(root: ActionRoot, action: GameAction): () => void {
  const { element } = action;
  if (!isKitControl(element)) {
    return root.bind(
      {
        activate: action.activate,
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
    );
  }
  let actions = sceneActions.get(root);
  if (actions === undefined) {
    actions = new Map();
    sceneActions.set(root, actions);
  }
  if (actions.has(element)) {
    throw new Error("A control must have one action binding");
  }
  actions.set(element, action);
  return () => {
    if (actions.get(element) === action) {
      actions.delete(element);
    }
  };
}

// Requires every discrete control under root to be bound (the kit's assertBound) and every kit
// control there to take a scene action on root, as kit controls are bound from creation.
export function assertGameBound(root: ActionRoot): void {
  root.assertBound();
  const actions = sceneActions.get(root);
  const { element } = root;
  for (const control of [
    element,
    ...element.querySelectorAll<HTMLElement>(".ui-standard-button"),
  ]) {
    if (isKitControl(control) && actions?.has(control) !== true) {
      throw new Error(`Kit control has no scene action: ${control.outerHTML.slice(0, 120)}`);
    }
  }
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
    getAction: sceneAction,
    getState: elementState,
    ...options,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  bindActionView(view);
  return view;
}

// The kit's modal close button (closeButton.css) with its X glyph, named name and bound as
// createGameButton binds a button.
export function createGameCloseButton(document: Document, name: string): ButtonView {
  const mounted: { element?: HTMLElement } = {};
  const view = createCloseButton(document, {
    getAction: sceneAction,
    getState: elementState,
    name,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  bindActionView(view);
  return view;
}

// A kit form row as a standard control: the whole row takes the action its scene binds to it.
export function createGameFormRow(
  document: Document,
  options: Omit<FormRowOptions, "getAction" | "pressFeedback" | "rule">,
): FormRowView {
  const mounted: { element?: HTMLElement } = {};
  const view = createFormRow(document, {
    ...options,
    getAction: sceneAction,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  bindActionView(view);
  return view;
}

export interface GamePager {
  // Previous and Next as the actions a scene binds, in that order.
  readonly actions: readonly [GameAction, GameAction];
  readonly view: PagerView;
}

// A pager on the kit's (pager.css): Previous, the page count and Next. Its buttons are kit
// controls that run the pager's own step under its guard, or its refusal, whatever scene action
// binds them.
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
    bindActionView(button);
    return {
      activate: () => button.holdAction()?.activate(),
      available: () => true,
      element: button.element,
    };
  };
  return { actions: [action(view.previous), action(view.next)], view };
}

// The kit's HUD disc, bound as createGameButton binds a button. Its state is read from its
// element unless getState gives it. With pointer "caller", its pointer presses are the caller's
// (such as bindHudDiscHeld's), and only keys and scripted clicks reach its scene action.
export function createGameHudDisc(
  document: Document,
  disc: Omit<HudDiscOptions, "getAction" | "pressFeedback" | "rule"> & RootViewOptions,
): HudDiscView {
  const { pointer, ...options } = disc;
  const mounted: { element?: HTMLElement } = {};
  const view = createHudDisc(document, {
    getState: elementState,
    ...options,
    getAction: sceneAction,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  bindActionView(pointer === undefined ? {} : { pointer }, view);
  return view;
}

// The kit's navigation entry disc, bound as createGameHudDisc binds a HUD disc.
export function createGameNavigationDisc(
  document: Document,
  disc: Omit<NavigationDiscOptions, "getAction" | "getState" | "pressFeedback" | "rule">,
): NavigationDiscView {
  const mounted: { element?: HTMLElement } = {};
  const view = createNavigationDisc(document, {
    ...disc,
    getAction: sceneAction,
    getState: elementState,
    pressFeedback: "owned",
    rule: controlRule(mounted),
  });
  mounted.element = view.element;
  bindActionView(view);
  return view;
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
// target. A native button confirms by browser activation, Enter on its keydown and Space on its
// keyup, through the click that action admits.
export function foregroundAction(target: EventTarget): ForegroundAction | null {
  const element =
    target instanceof HTMLElement ? target : target instanceof Node ? target.parentElement : null;
  return (element === null ? null : actionRootOf(element)?.resolveForeground(target)) ?? null;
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
