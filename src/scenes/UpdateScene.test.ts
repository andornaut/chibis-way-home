// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { arrangeActions } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import type { UpdateOfferSnapshot } from "@andornaut/game-kit/runtime/web/pwa/dom/launch";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const offer = vi.hoisted(() => {
  // A prompt snapshot with only visibility set, which is all the bridge reads.
  const promptSnapshot = (visible: boolean): UpdateOfferSnapshot => ({
    acceptFailed: false,
    accepting: false,
    version: visible ? "b" : undefined,
    visible,
  });
  const offer = {
    accept: vi.fn(),
    dismiss: vi.fn(),
    listener: undefined as ((visible: boolean) => void) | undefined,
    subscribe: vi.fn((listener: (snapshot: UpdateOfferSnapshot) => void) => {
      offer.listener = (visible) => listener(promptSnapshot(visible));
      offer.listener(false);
      return () => undefined;
    }),
  };
  return offer;
});
const wake = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }));
const saves = vi.hoisted(() => ({ settleSaves: vi.fn(async () => {}) }));
const gate = vi.hoisted(() => ({
  accepts: vi.fn(() => true),
  capture: vi.fn(),
  subscribe: vi.fn(),
}));
const dom = vi.hoisted(() => ({ layer: undefined as undefined | object }));
const backdrop = vi.hoisted(() => ({ ready: Promise.resolve() }));
vi.mock("phaser", () => ({ Scene: class {} }));
vi.mock("../pwa/index.ts", async () => ({
  startWakeLock: wake.start,
  stopWakeLock: wake.stop,
  updateOffer: offer,
  watchPromptShown: (await import("../pwa/updateOffer.ts")).watchPromptShown,
}));
vi.mock("./save.ts", () => saves);
vi.mock("./modalInput.ts", async (original) => ({
  ...(await original<typeof import("./modalInput.ts")>()),
  modalInput: () => gate,
}));
vi.mock("./modalBackdrop.ts", () => ({ showModalBackdrop: vi.fn(() => backdrop) }));
vi.mock("./domUi.ts", () => ({
  mountSceneView: (scene: { events: EventEmitter }, view: HTMLElement) => {
    const unmount = (dom.layer as UiLayer).mount(0, view);
    scene.events.once("shutdown", unmount);
    return unmount;
  },
  sceneDomUi: () => dom.layer,
}));

import { TEXT_BUTTON } from "../data/layout.ts";
import { TEXT } from "../data/text.ts";
import { actionRole } from "../ui/dom/actions.ts";
import { createUiLayer, type UiLayer } from "../ui/index.ts";
import { showModalBackdrop } from "./modalBackdrop.ts";
import { dispatchNativeKey, releaseKey } from "./nativeKeyFixture.ts";
import { installUpdateModalBridge, UpdateScene } from "./UpdateScene.ts";

let layer: UiLayer;
// Each test's scenes, shut down after it so none keeps a back listener.
const opened: EventEmitter[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  gate.accepts.mockReturnValue(true);
  gate.capture.mockImplementation(() => () => gate.accepts());
  backdrop.ready = Promise.resolve();
  layer = createUiLayer([], document);
  document.body.append(layer.element);
  dom.layer = layer;
});

afterEach(() => {
  opened.splice(0).forEach((events) => events.emit("shutdown"));
  layer.dispose();
});

const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

// The update card, created; shown once its dim is ready unless ready is held.
async function openCard(hold = false, covered = false) {
  let release = () => {};
  if (hold) {
    backdrop.ready = new Promise<void>((resolve) => {
      release = resolve;
    });
  }
  const events = new EventEmitter();
  opened.push(events);
  const scene = Object.assign(new UpdateScene(), {
    events,
    scene: {
      get: () => ({ modalBackdropShown: () => covered }),
      isActive: (key: string) => key === "pause" && covered,
      isPaused: () => false,
    },
    sys: { isActive: () => true },
  });
  scene.create();
  await settle();
  const dialog = document.querySelector<HTMLElement>("[role=alertdialog]")!;
  const control = (name: string) =>
    [...dialog.querySelectorAll("button")].find(
      (element) => (element.getAttribute("aria-label") ?? element.textContent) === name,
    )!;
  const key = (value: string, options: KeyboardEventInit = {}) => {
    const event = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      key: value,
      ...options,
    });
    dispatchNativeKey(event, document.activeElement ?? document.body);
    return event;
  };
  return { control, dialog, events, key, release };
}

const focusedName = () =>
  document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent;

it("shows the offer as an alert dialog named from TEXT, focused on the card", async () => {
  const { dialog } = await openCard();
  const named = (id: string | null) => document.getElementById(id ?? "")?.textContent;
  expect({
    buttons: [...dialog.querySelectorAll("button")].map(
      (button) => button.getAttribute("aria-label") ?? button.textContent,
    ),
    focused: document.activeElement === dialog,
    modal: dialog.getAttribute("aria-modal"),
    name: named(dialog.getAttribute("aria-labelledby")),
  }).toEqual({
    buttons: [TEXT.update.cancel, TEXT.update.accept, TEXT.update.close],
    focused: true,
    modal: "true",
    name: TEXT.update.title,
  });
});

it("centres Cancel and primary Update now as one group, 16 px apart, each at its own width", async () => {
  const { control } = await openCard();
  const room = 400;
  const widths = new Map([
    [TEXT.update.accept, 144],
    [TEXT.update.cancel, 112],
  ]);
  const { actions, axis } = arrangeActions(
    { width: room },
    [TEXT.update.accept, TEXT.update.cancel].map((name) => ({
      key: name,
      role: actionRole(control(name)),
      size: { height: TEXT_BUTTON.height, width: widths.get(name)! },
    })),
  );
  const [accept, cancel] = actions.map((action) => {
    if (action.hidden) {
      throw new Error("Both actions show");
    }
    return action.face;
  });
  expect(axis).toBe("row");
  expect(TEXT_BUTTON.gap).toBe(16);
  expect(accept!.x - (cancel!.x + cancel!.width)).toBe(TEXT_BUTTON.gap);
  expect(cancel!.x).toBe(room - (accept!.x + accept!.width));
  expect([cancel!.width, accept!.width]).toEqual([112, 144]);
});

it("moves the keyboard's focus through Cancel, Update now and the X, wrapping, both ways", async () => {
  const { key } = await openCard();
  const { accept, cancel, close } = TEXT.update;
  key("Tab", { shiftKey: true });
  const back = focusedName();
  const steps = (["Tab", "ArrowRight", "ArrowDown", "Tab", "ArrowLeft", "ArrowUp"] as const).map(
    (value) => {
      key(value);
      return focusedName();
    },
  );
  expect([back, ...steps]).toEqual([close, cancel, accept, close, cancel, close, accept]);
});

it("presses only the focused control: Update now accepts, Cancel and the X defer", async () => {
  const { control, key } = await openCard();
  key("Enter");
  expect(offer.accept).not.toHaveBeenCalled();
  expect(offer.dismiss).not.toHaveBeenCalled();
  control(TEXT.update.accept).focus();
  key("Enter");
  key("Enter", { repeat: true });
  expect(offer.accept).toHaveBeenCalledExactlyOnceWith(saves.settleSaves);
  control(TEXT.update.cancel).focus();
  key(" ");
  // A native button confirms Space on its release.
  expect(offer.dismiss).not.toHaveBeenCalled();
  releaseKey(" ");
  expect(offer.dismiss).toHaveBeenCalledOnce();
  control(TEXT.update.close).focus();
  key("Enter");
  expect(offer.dismiss).toHaveBeenCalledTimes(2);
  expect(offer.accept).toHaveBeenCalledOnce();
});

it("defers on Escape and on back while the gate accepts, and ignores P", async () => {
  const { key } = await openCard();
  const heard = vi.fn();
  window.addEventListener("keydown", heard);
  key("p");
  key("P");
  window.removeEventListener("keydown", heard);
  expect(heard).not.toHaveBeenCalled();
  expect(offer.dismiss).not.toHaveBeenCalled();
  key("Escape");
  expect(offer.dismiss).toHaveBeenCalledOnce();
  gate.accepts.mockReturnValue(false);
  window.dispatchEvent(new Event(PAGE_BACK_EVENT));
  key("Escape");
  expect(offer.dismiss).toHaveBeenCalledOnce();
  gate.accepts.mockReturnValue(true);
  window.dispatchEvent(new Event(PAGE_BACK_EVENT));
  expect(offer.dismiss).toHaveBeenCalledTimes(2);
});

it("defers on a tap outside the card, never on one that lands on it or travels", async () => {
  const { dialog } = await openCard();
  const outside = document.querySelector<HTMLElement>(".ui-modal-backdrop")!;
  const tap = (target: HTMLElement, travel: number) => {
    target.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: 5,
        clientY: 5,
        isPrimary: true,
        pointerId: 1,
      }),
    );
    target.dispatchEvent(
      new PointerEvent("pointerup", {
        bubbles: true,
        button: 0,
        clientX: 5 + travel,
        clientY: 5,
        isPrimary: true,
        pointerId: 1,
      }),
    );
  };
  tap(dialog, 0);
  tap(outside, 40);
  expect(offer.dismiss).not.toHaveBeenCalled();
  tap(outside, 0);
  expect(offer.dismiss).toHaveBeenCalledOnce();
});

it.each([TEXT.update.accept, TEXT.update.cancel, TEXT.update.close])(
  "guards %s until the dim under the card is ready",
  async (name) => {
    const { control, dialog, release } = await openCard(true);
    expect(dialog.closest("[hidden]")).not.toBeNull();
    control(name).click();
    expect(offer.accept).not.toHaveBeenCalled();
    expect(offer.dismiss).not.toHaveBeenCalled();
    release();
    await settle();
    expect(dialog.closest("[hidden]")).toBeNull();
    control(name).click();
    expect(offer.accept).toHaveBeenCalledTimes(name === TEXT.update.accept ? 1 : 0);
    expect(offer.dismiss).toHaveBeenCalledTimes(name === TEXT.update.accept ? 0 : 1);
  },
);

it("removes the card and gives back the keys and back when the scene shuts down", async () => {
  const { events } = await openCard();
  events.emit("shutdown");
  expect(document.querySelector("[role=alertdialog]")).toBeNull();
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Tab" });
  document.body.dispatchEvent(event);
  window.dispatchEvent(new Event(PAGE_BACK_EVENT));
  expect(event.defaultPrevented).toBe(false);
  expect(offer.dismiss).not.toHaveBeenCalled();
});

it("keeps an already dimmed Pause world at one modal strength", async () => {
  await openCard(false, true);
  expect(showModalBackdrop).toHaveBeenCalledWith(expect.anything(), true);
});

// A game whose running scenes are keys, with pause running once entered.
function bridgedGame(keys: string[], entered: boolean) {
  const events = new EventEmitter();
  const running = new Set([...keys, ...(entered ? ["pause"] : [])]);
  const paused = new Set<string>();
  const scene = {
    getScenes: () => [...running].map((key) => ({ scene: { key } })),
    isActive: (key: string) => running.has(key) && !paused.has(key),
    isPaused: (key: string) => paused.has(key),
    pause: vi.fn((key: string) => paused.add(key)),
    resume: vi.fn((key: string) => paused.delete(key)),
    start: vi.fn((key: string) => running.add(key)),
    stop: vi.fn((key: string) => running.delete(key)),
  };
  installUpdateModalBridge({ events, scene } as unknown as Parameters<
    typeof installUpdateModalBridge
  >[0]);
  return { enter: () => running.add("pause"), events, scene };
}

it("shows the card wherever the player is, pausing play, and resumes it when the card closes", () => {
  const { scene } = bridgedGame(["zone", "dialogue"], true);
  offer.listener!(true);
  expect(scene.pause.mock.calls.map(([key]) => key)).toEqual(["zone", "dialogue"]);
  expect(scene.start).toHaveBeenCalledExactlyOnceWith("update");
  expect(wake.stop).toHaveBeenCalledOnce();
  offer.listener!(false);
  expect(scene.stop).toHaveBeenCalledWith("update");
  expect(scene.resume.mock.calls.map(([key]) => key)).toEqual(["zone", "dialogue"]);
  expect(wake.start).toHaveBeenCalledOnce();
});

it("holds a prompt staged during boot until the game has entered play", () => {
  const { enter, events, scene } = bridgedGame(["boot"], false);
  offer.listener!(true);
  events.emit("poststep");
  expect(scene.start).not.toHaveBeenCalled();
  enter();
  scene.stop("boot");
  events.emit("poststep");
  events.emit("poststep");
  expect(scene.start).toHaveBeenCalledExactlyOnceWith("update");
});
