// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { KEY_PRESS_CUE_MS } from "@andornaut/game-kit/runtime/web/input/dom/foregroundInput";
import type { Scene } from "phaser";
import { afterEach, expect, it, vi } from "vitest";

import { TOUCH } from "../data/touch.ts";
import {
  createGameButton,
  foregroundInput,
  foregroundPolicy,
  type GameAction,
} from "../ui/binding/index.ts";
import { bindGameAction, createGameActionRoot } from "../ui/index.ts";
import {
  globalMenuInput,
  modalInput,
  trackActionBinding,
  trackMenuActionBinding,
} from "./modalInput.ts";
import { dispatchNativeKey } from "./nativeKeyFixture.ts";

const stops: (() => void)[] = [];
const scene = (game: object = {}) => ({ events: new EventEmitter(), game }) as unknown as Scene;
const pointer = (target: HTMLElement, type: string, pointerId = 1) =>
  target.dispatchEvent(
    new PointerEvent(type, { bubbles: true, button: 0, isPrimary: true, pointerId }),
  );
const click = (target: HTMLElement) =>
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
const button = () => {
  const element = document.createElement("button");
  document.body.append(element);
  return element;
};

// element's pointer-release kit action root under guard with action bound, as a scene binding.
// A press takes its event target, as happy-dom has no hit test.
function bindAction(
  guard: Parameters<typeof createGameActionRoot>[0]["guard"],
  action: GameAction,
  element: HTMLElement,
) {
  const root = createGameActionRoot(
    { guard, pointerRelease: { resolvePointer: ({ target }) => target as HTMLElement } },
    element,
  );
  bindGameAction(root, action);
  const dispose = () => root.dispose();
  dispose.cancel = () => root.cancel();
  return dispose;
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  document.body.replaceChildren();
  vi.useRealTimers();
});

it("cancels an installed binding synchronously when actual scene readiness changes", () => {
  vi.useFakeTimers();
  const input = modalInput(scene());
  const element = button();
  const activate = vi.fn();
  const binding = trackActionBinding(
    input,
    bindAction({ gate: input }, { activate, available: () => true, element }, element),
  );
  stops.push(binding);
  pointer(element, "pointerdown");
  input.ready(false);
  expect(vi.getTimerCount()).toBe(0);
  input.ready(true);
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
  pointer(element, "pointerup");
  click(element);
  expect(activate).not.toHaveBeenCalled();
  pointer(element, "pointerdown", 2);
  pointer(element, "pointerup", 2);
  expect(activate).toHaveBeenCalledOnce();
});

it("paints guarded foreground keys and keeps the cue its minimum time after release or readiness loss", () => {
  vi.useFakeTimers();
  const root = document.createElement("section");
  const canvas = document.createElement("canvas");
  const { element } = createGameButton(document, {}, { kind: "text", label: "Continue" });
  root.append(element, canvas);
  document.body.append(root);
  const input = modalInput(scene({ canvas }));
  // Whether the key's press cue showed when each activation ran.
  const cued: boolean[] = [];
  const activate = vi.fn(() => cued.push(element.hasAttribute("data-ui-pressed")));
  const action = { activate, available: () => true, element };
  stops.push(bindAction({ gate: input }, action, root));
  stops.push(foregroundInput(document).register({ ...foregroundPolicy(root), root }));
  element.focus();
  const key = (type: string, code: string, key: string, repeat = false) => {
    const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, code, key, repeat });
    dispatchNativeKey(event, element);
    return event;
  };
  // The native button confirms by browser activation, Enter on its keydown and Space on its keyup,
  // so the game leaves their defaults. The kit acts on E, a press key, at once on its keydown. Each
  // shows the cue while held and for at least KEY_PRESS_CUE_MS after it activates.
  const keys = [
    ["Enter", "Enter", "keydown"],
    ["Space", " ", "keyup"],
    ["KeyE", "e", "keydown"],
  ] as const;
  for (const [index, [code, name, acts]] of keys.entries()) {
    const pressed = acts === "keydown" ? index + 1 : index;
    expect(key("keydown", code, name).defaultPrevented).toBe(code === "KeyE");
    expect(activate).toHaveBeenCalledTimes(pressed);
    expect(element.hasAttribute("data-ui-pressed")).toBe(true);
    key("keydown", code, name, true);
    expect(activate).toHaveBeenCalledTimes(pressed);
    if (code === "Enter") {
      input.ready(false);
      vi.advanceTimersByTime(KEY_PRESS_CUE_MS);
      expect(element.hasAttribute("data-ui-pressed")).toBe(false);
      input.ready(true);
    }
    key("keyup", code, name);
    expect(activate).toHaveBeenCalledTimes(index + 1);
    if (code !== "Enter") {
      expect(element.hasAttribute("data-ui-pressed")).toBe(true);
    }
    vi.advanceTimersByTime(KEY_PRESS_CUE_MS);
    expect(element.hasAttribute("data-ui-pressed")).toBe(false);
  }
  expect(cued).toEqual([true, true, true]);
});

it("keeps release suppression when the held action opens a modal and cancels reentrantly", () => {
  vi.useFakeTimers();
  const input = modalInput(scene());
  const element = button();
  const activate = vi.fn(() => input.open());
  stops.push(
    trackActionBinding(
      input,
      bindAction({ gate: input }, { activate, available: () => true, element }, element),
    ),
  );
  pointer(element, "pointerdown");
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
  expect(activate).toHaveBeenCalledOnce();
  pointer(element, "pointerup");
  click(element);
  expect(activate).toHaveBeenCalledOnce();
  pointer(element, "pointerdown", 2);
  pointer(element, "pointerup", 2);
  expect(activate).toHaveBeenCalledTimes(2);
});

it("rejects an inherited release in a new modal and after returning to the world", () => {
  const game = {};
  const world = modalInput(scene(game));
  const modal = modalInput(scene(game));
  const activateWorld = vi.fn();
  const activateModal = vi.fn();
  const underlying = button();
  const above = button();
  for (const [input, element, activate] of [
    [world, underlying, activateWorld],
    [modal, above, activateModal],
  ] as const) {
    stops.push(
      trackActionBinding(
        input,
        bindAction({ gate: input }, { activate, available: () => true, element }, element),
      ),
    );
  }

  pointer(underlying, "pointerdown");
  modal.open();
  pointer(above, "pointerup");
  expect(activateModal).not.toHaveBeenCalled();
  modal.close();
  pointer(underlying, "pointerup");
  expect(activateWorld).not.toHaveBeenCalled();

  pointer(underlying, "pointerdown", 2);
  pointer(underlying, "pointerup", 2);
  expect(activateWorld).toHaveBeenCalledOnce();
});

it("cancels the persistent menu binding on another source scene's readiness transition", () => {
  vi.useFakeTimers();
  const game = {};
  const pause = scene(game);
  const source = modalInput(scene(game));
  const element = button();
  const activate = vi.fn();
  const entry = globalMenuInput(pause, () => true);
  stops.push(
    trackMenuActionBinding(
      pause,
      trackActionBinding(
        modalInput(pause),
        bindAction({ gate: entry }, { activate, available: () => true, element }, element),
      ),
    ),
  );
  pointer(element, "pointerdown");
  source.ready(false);
  expect(vi.getTimerCount()).toBe(0);
  source.ready(true);
  vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
  pointer(element, "pointerup");
  click(element);
  expect(activate).not.toHaveBeenCalled();
});
