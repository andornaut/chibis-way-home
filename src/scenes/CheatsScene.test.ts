// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { INSTALLED_APP_DISPLAY_QUERY } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import { FORM_ROW_STATE_CLASS } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const gate = vi.hoisted(() => ({
  accepts: vi.fn(() => true),
  capture: vi.fn(),
  invalidate: vi.fn(),
  open: vi.fn(),
  // The gate notifies at once, as the scene input does.
  subscribe: vi.fn((listener: () => void) => {
    listener();
    return () => {};
  }),
}));
const dom = vi.hoisted(() => ({ layer: undefined as undefined | object }));
const saves = vi.hoisted(() => ({
  resetSave: vi.fn(() => Promise.resolve({ status: "saved" })),
  resetSaveAvailable: vi.fn(() => Promise.resolve(true)),
  unlockAllPowerUps: vi.fn(),
  unlockAllZones: vi.fn(),
}));
vi.mock("./save.ts", () => saves);
vi.mock("phaser", () => ({ Scene: class {} }));
vi.mock("./modalInput.ts", async (original) => ({
  ...(await original<typeof import("./modalInput.ts")>()),
  modalInput: () => gate,
}));
vi.mock("./domUi.ts", () => ({
  mountSceneView: (scene: { events: EventEmitter }, view: HTMLElement) => {
    const unmount = (dom.layer as UiLayer).mount(1, view);
    scene.events.once("shutdown", unmount);
  },
  sceneDomUi: () => dom.layer,
}));

import { DEV_TEXT } from "../data/dev.ts";
import { TEXT } from "../data/text.ts";
import { TOUCH } from "../data/touch.ts";
import { invulnerabilityEnabled, setInvulnerability } from "../dev/mode.ts";
import { createUiLayer, type UiLayer } from "../ui/index.ts";
import { CheatsScene } from "./CheatsScene.ts";
import { dispatchNativeKey } from "./nativeKeyFixture.ts";

let layer: UiLayer;

beforeEach(() => {
  vi.clearAllMocks();
  saves.resetSave.mockReset().mockResolvedValue({ status: "saved" });
  saves.resetSaveAvailable.mockReset().mockResolvedValue(true);
  gate.accepts.mockReturnValue(true);
  gate.capture.mockImplementation(() => () => gate.accepts());
  layer = createUiLayer([], document);
  document.body.append(layer.element);
  dom.layer = layer;
});

afterEach(() => {
  layer.dispose();
  setInvulnerability(false);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// The card's close X, which shares its name with the footer's Back.
const closeX = () => document.querySelector<HTMLButtonElement>(".cheats-card .ui-close-button")!;

function openCard(installed = false) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({ matches: installed && query === INSTALLED_APP_DISPLAY_QUERY }) as MediaQueryList,
  );
  const dialog = document.createElement("section");
  const openCheats = document.createElement("button");
  openCheats.textContent = DEV_TEXT.openCheats;
  dialog.append(openCheats);
  layer.mount(0, dialog);
  layer.modals.open({ isolation: "dialog" }, dialog);
  openCheats.focus();
  const events = new EventEmitter();
  const owner = { cheatsClosed: vi.fn() };
  const scene = Object.assign(new CheatsScene(), {
    events,
    scene: { get: () => owner, stop: () => events.emit("shutdown") },
    sys: { isActive: () => true },
  });
  scene.init({ opener: "pause" });
  scene.create();
  // A button's accessible name: its label, or its text without the decorative parts.
  const name = (button: Element) => {
    const shown = button.cloneNode(true) as Element;
    shown.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    return button.getAttribute("aria-label") ?? shown.textContent;
  };
  const control = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => !button.closest("[hidden]") && name(button) === label,
    )!;
  const key = (value: string, options: KeyboardEventInit = {}) =>
    dispatchNativeKey(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: value, ...options }),
      document.activeElement ?? document.body,
    );
  return { control, dialog, key, name, openCheats, owner, scene };
}

it.each([false, true])("shows only the current cheat controls in app mode %s", (installed) => {
  const { control, name } = openCard(installed);
  const card = control(DEV_TEXT.invulnerable).closest<HTMLElement>("[role=dialog]")!;
  expect([...card.querySelectorAll("button")].map(name)).toEqual([
    DEV_TEXT.unlockAllPowerUps,
    DEV_TEXT.unlockAllZones,
    DEV_TEXT.invulnerable,
    TEXT.achievements.back,
    TEXT.achievements.back,
  ]);
  const invincibility = control(DEV_TEXT.invulnerable);
  const note = document.getElementById(invincibility.getAttribute("aria-describedby")!);
  expect(note?.textContent).toBe(DEV_TEXT.invulnerableNote);
  expect(card.hasAttribute("aria-describedby")).toBe(false);
  expect(document.querySelector("[role=alertdialog]")).toBeNull();
  expect(saves.resetSave).not.toHaveBeenCalled();
});

it("saves each unlock once, reports it, and switches the stored Invincibility setting", () => {
  const { control } = openCard();
  control(DEV_TEXT.unlockAllPowerUps).click();
  expect(saves.unlockAllPowerUps).toHaveBeenCalledOnce();
  expect(saves.unlockAllZones).not.toHaveBeenCalled();
  const status = document.querySelector("[role=status]");
  expect(status?.textContent).toBe(DEV_TEXT.results.unlockAllPowerUps);
  control(DEV_TEXT.unlockAllZones).click();
  expect(saves.unlockAllZones).toHaveBeenCalledOnce();
  expect(status?.textContent).toBe("");
  const toggle = control(DEV_TEXT.invulnerable);
  toggle.click();
  expect(invulnerabilityEnabled()).toBe(true);
  expect(localStorage.getItem("chibis-way-home.invincibility")).toBe("on");
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  expect(toggle.querySelector(`.${FORM_ROW_STATE_CLASS}`)?.textContent).toBe(
    TEXT.settings.state.on,
  );
  toggle.click();
  expect(invulnerabilityEnabled()).toBe(false);
  expect(localStorage.getItem("chibis-way-home.invincibility")).toBe("off");
  expect(saves.unlockAllPowerUps).toHaveBeenCalledOnce();
  expect(saves.resetSave).not.toHaveBeenCalled();
});

it.each(["tap", "hold", "keyboard"] as const)(
  "returns from Cheats once by %s and restores its invoker",
  async (action) => {
    const { control, dialog, key, openCheats, owner } = openCard();
    const close = closeX();
    vi.useFakeTimers();
    try {
      if (action === "keyboard") {
        control(TEXT.achievements.back).focus();
        key("Enter");
        key("Enter", { repeat: true });
      } else {
        const options = {
          bubbles: true,
          button: 0,
          cancelable: true,
          isPrimary: true,
          pointerId: 61,
          pointerType: "touch",
        };
        expect(close.dispatchEvent(new PointerEvent("pointerdown", options))).toBe(false);
        if (action === "hold") {
          await vi.advanceTimersByTimeAsync(TOUCH.actionHoldMilliseconds);
        }
        close.dispatchEvent(new PointerEvent("pointerup", options));
        close.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      }
      expect(owner.cheatsClosed).toHaveBeenCalledOnce();
      expect(dialog.closest("[hidden], [inert]")).toBeNull();
      expect(document.activeElement).toBe(openCheats);
      expect(saves.unlockAllPowerUps).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  },
);

it("keeps all actions behind the modal gate", () => {
  const { control, scene } = openCard();
  const toggle = control(DEV_TEXT.invulnerable);
  gate.accepts.mockReturnValue(false);
  control(DEV_TEXT.unlockAllPowerUps).click();
  toggle.click();
  control(TEXT.achievements.back).click();
  scene.back();
  expect(saves.unlockAllPowerUps).not.toHaveBeenCalled();
  expect(invulnerabilityEnabled()).toBe(false);
});

it("prevents compatibility mouse focus only for an eligible touch on a Cheats dismissal", () => {
  const { control } = openCard();
  const action = control(DEV_TEXT.unlockAllPowerUps);
  const cheats = action.closest<HTMLElement>("[role=dialog]")!;
  const close = control(TEXT.achievements.back);
  const closeButton = cheats.querySelector<HTMLButtonElement>(".ui-close-button")!;
  const prevented = (element: HTMLElement, overrides: PointerEventInit = {}) => {
    const options = {
      bubbles: true,
      button: 0,
      cancelable: true,
      isPrimary: true,
      pointerId: 1,
      pointerType: "touch",
      ...overrides,
    };
    const accepted = element.dispatchEvent(new PointerEvent("pointerdown", options));
    element.dispatchEvent(new PointerEvent("pointercancel", options));
    return !accepted;
  };
  expect(prevented(close)).toBe(true);
  expect(prevented(closeButton)).toBe(true);
  expect(prevented(closeButton, { pointerType: "mouse" })).toBe(false);
  expect(prevented(closeButton, { isPrimary: false })).toBe(false);
  expect(prevented(action)).toBe(false);
  gate.accepts.mockReturnValue(false);
  expect(prevented(closeButton)).toBe(false);
});
