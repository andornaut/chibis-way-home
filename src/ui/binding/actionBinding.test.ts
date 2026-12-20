// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";

import { TOUCH } from "../../data/touch.ts";
import {
  assertGameBound,
  bindGameAction,
  createGameActionRoot,
  createGameButton,
  type GameAction,
  type GameActionRootOptions,
} from "./actionBinding.ts";

const stops: (() => void)[] = [];
const gate = { accepts: () => true, capture: () => () => true };
const pointer = (target: HTMLElement, type: string, id = 1, x = 0) => {
  const event = new PointerEvent(type, {
    bubbles: true,
    button: 0,
    cancelable: true,
    clientX: x,
    isPrimary: true,
    pointerId: id,
  });
  target.dispatchEvent(event);
  return event;
};
const compatibilityClick = (button: HTMLElement) =>
  button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));

// A pointer-release root on element with actions bound. A press takes its event target unless
// pointerRelease maps it, as happy-dom has no hit test.
function bind(
  options: {
    readonly gate?: typeof gate;
    readonly pointerRelease?: GameActionRootOptions["pointerRelease"];
  },
  actions: readonly GameAction[],
  element: HTMLElement,
) {
  const root = createGameActionRoot(
    {
      guard: { gate: options.gate ?? gate },
      pointerRelease: options.pointerRelease ?? {
        resolvePointer: ({ target }) => target as HTMLElement,
      },
    },
    element,
  );
  stops.push(() => root.dispose());
  return { root, unbind: actions.map((action) => bindGameAction(root, action)) };
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  document.body.replaceChildren();
  vi.useRealTimers();
});

it("uses the approved default once on hold, consumes release and retains native keyboard activation", () => {
  vi.useFakeTimers();
  const button = document.createElement("button");
  document.body.append(button);
  const activate = vi.fn();
  const action = { activate, available: () => true, element: button };
  bind({}, [action], button);
  pointer(button, "pointerdown");
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds - 1);
  expect(activate).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(activate).toHaveBeenCalledOnce();
  pointer(button, "pointerup");
  compatibilityClick(button);
  expect(activate).toHaveBeenCalledOnce();
  button.click();
  expect(activate).toHaveBeenCalledTimes(2);
});

it("dispatches the standard button once through the current native and delegated pointer routes", () => {
  vi.useFakeTimers();
  const section = document.createElement("section");
  const { element: button } = createGameButton(document, {}, { kind: "text", label: "Continue" });
  section.append(button);
  document.body.append(section);
  const activate = vi.fn();
  const hold = vi.fn();
  const accepts = vi.fn(() => true);
  let identity = {};
  const action = {
    activate,
    available: () => true,
    element: button,
    hold,
    get identity() {
      return identity;
    },
  };
  const { root } = bind({ gate: { ...gate, accepts } }, [action], section);
  assertGameBound(root);
  button.click();
  pointer(button, "pointerdown");
  expect(button.hasAttribute("data-ui-pressed")).toBe(true);
  pointer(button, "pointerup");
  compatibilityClick(button);
  expect(activate).toHaveBeenCalledTimes(2);
  expect(button.hasAttribute("data-ui-pressed")).toBe(false);

  pointer(button, "pointerdown", 2);
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
  pointer(button, "pointerup", 2);
  compatibilityClick(button);
  expect(hold).toHaveBeenCalledOnce();
  expect(activate).toHaveBeenCalledTimes(2);

  pointer(button, "pointerdown", 3);
  identity = {};
  pointer(button, "pointerup", 3);
  accepts.mockReturnValue(false);
  button.click();
  expect(activate).toHaveBeenCalledTimes(2);
});

it("blocks a closing card's touch compatibility click on the newly exposed control", () => {
  const card = document.createElement("section");
  const close = document.createElement("button");
  const underlying = document.createElement("button");
  const activate = vi.fn();
  card.append(close);
  document.body.append(underlying, card);
  underlying.addEventListener("click", activate);
  const { root } = bind({}, [], card);
  const touch = (type: string) =>
    close.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        cancelable: true,
        clientX: 10,
        isPrimary: true,
        pointerId: 1,
        pointerType: "touch",
      }),
    );
  touch("pointerdown");
  touch("pointerup");
  root.dispose();
  card.remove();

  const click = new MouseEvent("click", {
    bubbles: true,
    cancelable: true,
    clientX: 10,
    detail: 1,
  });
  Object.defineProperty(click, "sourceCapabilities", { value: { firesTouchEvents: true } });
  underlying.dispatchEvent(click);
  expect(click.defaultPrevented).toBe(true);
  expect(activate).not.toHaveBeenCalled();
  underlying.click();
  expect(activate).toHaveBeenCalledOnce();
});

it("keeps coordinate actions observational and refuses a replaced logical identity", () => {
  vi.useFakeTimers();
  const root = document.createElement("section");
  const region = document.createElement("div");
  const canvas = document.createElement("canvas");
  root.append(region);
  document.body.append(root, canvas);
  const underlying = vi.fn();
  canvas.addEventListener("pointerdown", underlying);
  const activate = vi.fn();
  let identity = {};
  const action = {
    activate,
    available: () => true,
    element: region,
    get identity() {
      return identity;
    },
  };
  bind(
    {
      pointerRelease: {
        pointerTarget: document,
        resolvePointer: (event) => (event.clientX < 20 ? region : null),
      },
    },
    [action],
    root,
  );
  const event = pointer(canvas, "pointerdown");
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
  expect(activate).toHaveBeenCalledOnce();
  expect(underlying).toHaveBeenCalledOnce();
  expect(event.defaultPrevented).toBe(false);
  pointer(canvas, "pointerup");
  pointer(canvas, "pointerdown", 2);
  identity = {};
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
  pointer(canvas, "pointerup", 2);
  expect(activate).toHaveBeenCalledOnce();
  pointer(region, "pointerdown", 3, 30);
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
  expect(activate).toHaveBeenCalledOnce();
});

it("detects an unbound discrete control while inactive actions and native editors remain valid", () => {
  const root = document.createElement("section");
  const button = document.createElement("button");
  const text = document.createElement("input");
  const range = document.createElement("input");
  range.type = "range";
  root.append(button, text, range, document.createElement("select"));
  document.body.append(root);
  button.disabled = true;
  button.hidden = true;
  const action = { activate: vi.fn(), available: () => false, element: button };
  const {
    root: actions,
    unbind: [unbind],
  } = bind({}, [action], root);
  expect(() => actions.assertBound()).not.toThrow();
  const unregistered = document.createElement("button");
  root.append(unregistered);
  expect(() => actions.assertBound()).toThrow("Discrete control has no action binding");
  unregistered.remove();
  unbind!();
  expect(() => actions.assertBound()).toThrow("Discrete control has no action binding");
});
