// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { arrangeActions } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import type { UpdateOfferSnapshot } from "@andornaut/game-kit/runtime/web/pwa/dom/launch";
import { routePageBack } from "@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const offer = vi.hoisted(() => {
  // A prompt snapshot with only visibility set, which is all the bridge and the card read.
  const snapshot = (visible: boolean, accepting = false): UpdateOfferSnapshot => ({
    acceptFailed: false,
    accepting,
    version: visible ? "b" : undefined,
    visible,
  });
  const listeners = new Set<(snapshot: UpdateOfferSnapshot) => void>();
  let visible = false;
  return {
    accept: vi.fn(),
    current: () => snapshot(visible),
    dismiss: vi.fn(),
    // Hides the prompt and forgets every subscriber, between tests.
    reset() {
      visible = false;
      listeners.clear();
    },
    // Shows or hides the prompt for every subscriber, switching builds when accepting.
    show(next: boolean, accepting = false) {
      visible = next;
      [...listeners].forEach((listener) => listener(snapshot(visible, accepting)));
    },
    subscribe: vi.fn((listener: (snapshot: UpdateOfferSnapshot) => void) => {
      listeners.add(listener);
      listener(snapshot(visible));
      return () => listeners.delete(listener);
    }),
  };
});
const wake = vi.hoisted(() => ({ start: vi.fn(), stop: vi.fn() }));
const saves = vi.hoisted(() => ({ settleSaves: vi.fn(async () => {}) }));
const gate = vi.hoisted(() => ({
  accepts: vi.fn(() => true),
  capture: vi.fn(),
  close: vi.fn(),
  open: vi.fn(),
  // The gate notifies at once, as the scene input does.
  subscribe: vi.fn((listener: () => void) => {
    listener();
    return () => {};
  }),
}));
const dom = vi.hoisted(() => ({ layer: undefined as undefined | object }));
const backdrop = vi.hoisted(() => ({ destroy: vi.fn(), ready: Promise.resolve() }));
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
import { SCREEN } from "../data/screen.ts";
import { TEXT } from "../data/text.ts";
import { requiredLoading } from "../loading/index.ts";
import { createUiLayer, type UiLayer } from "../ui/index.ts";
import { FRAME_REQUEST_EVENT } from "./frameRequest.ts";
import { showModalBackdrop } from "./modalBackdrop.ts";
import { dispatchNativeKey, releaseKey } from "./nativeKeyFixture.ts";
import { installUpdateModalBridge, UpdateScene } from "./UpdateScene.ts";

let layer: UiLayer;
// Each test's scenes, shut down after it so none keeps a back listener.
const opened: EventEmitter[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  offer.reset();
  gate.accepts.mockReturnValue(true);
  gate.capture.mockImplementation(() => () => gate.accepts());
  backdrop.ready = Promise.resolve();
  layer = createUiLayer([], document);
  document.body.append(layer.element);
  dom.layer = layer;
});

afterEach(() => {
  opened.splice(0).forEach((events) => events.emit("shutdown"));
  bridged.splice(0).forEach((events) => events.emit("destroy"));
  layer.dispose();
  vi.restoreAllMocks();
});

// Settles the dim's readiness and the card's reveal, which waits for a painted frame.
const settle = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });
};

// Gives the card the play view's box and each button a text button's face, so the kit lays the
// card out and places its close X.
function measure() {
  const bounds = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.matches(".ui-modal-frame")
      ? new DOMRect(0, 0, SCREEN.width, SCREEN.height)
      : bounds.call(this);
  });
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.matches("button")) {
      this.style.width ||= "72px";
      this.style.height ||= `${TEXT_BUTTON.height}px`;
    }
    return [new DOMRect()] as unknown as DOMRectList;
  });
}

// The update card for a shown prompt, its scene created over a running zone; shown once its dim
// is ready unless ready is held.
async function openCard(hold = false, covered = false) {
  let release = () => {};
  if (hold) {
    backdrop.ready = new Promise<void>((resolve) => {
      release = resolve;
    });
  }
  const events = new EventEmitter();
  opened.push(events);
  const paused = new Set<string>();
  const game = {
    getScenes: () => ["update", "pause", "zone"].map((key) => ({ scene: { key } })),
    isPaused: (key: string) => paused.has(key),
    pause: vi.fn((key: string) => paused.add(key)),
    resume: vi.fn((key: string) => paused.delete(key)),
  };
  const scene = Object.assign(new UpdateScene(), {
    events,
    game: { scene: game },
    scene: {
      get: () => ({ modalBackdropShown: () => covered }),
      isActive: (key: string) => key === "pause" && covered,
      isPaused: () => false,
      key: "update",
    },
  });
  measure();
  offer.show(true);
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
  return { control, dialog, events, game, key, release };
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

it("pins the scene's input, so a card opened while the offer shows opens beneath it", async () => {
  await openCard();
  expect(gate.open.mock.calls).toEqual([[{ pinned: true }]]);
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
      role: control(name).getAttribute("data-ui-button-role") as "primary" | "secondary",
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

it("defers on Escape and P while the gate accepts, and on back even while it refuses", async () => {
  const { key } = await openCard();
  key("Escape");
  expect(offer.dismiss).toHaveBeenCalledOnce();
  key("p");
  expect(offer.dismiss).toHaveBeenCalledTimes(2);
  gate.accepts.mockReturnValue(false);
  key("Escape");
  key("P");
  expect(offer.dismiss).toHaveBeenCalledTimes(2);
  routePageBack(window);
  expect(offer.dismiss).toHaveBeenCalledTimes(3);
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
    expect(dialog.hasAttribute("data-ui-pending")).toBe(true);
    control(name).click();
    expect(offer.accept).not.toHaveBeenCalled();
    expect(offer.dismiss).not.toHaveBeenCalled();
    release();
    await settle();
    expect(dialog.hasAttribute("data-ui-pending")).toBe(false);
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
  routePageBack(window);
  expect(event.defaultPrevented).toBe(false);
  expect(offer.dismiss).not.toHaveBeenCalled();
});

it("keeps an already dimmed Pause world at one modal strength", async () => {
  await openCard(false, true);
  expect(showModalBackdrop).toHaveBeenCalledWith(expect.anything(), true);
});

it("pauses the other running scenes but Pause while the card shows and resumes them after", async () => {
  const { control, game } = await openCard();
  expect(game.pause.mock.calls.map(([key]) => key)).toEqual(["zone"]);
  expect(wake.stop).toHaveBeenCalledOnce();
  control(TEXT.update.cancel).click();
  offer.show(false);
  expect(game.resume.mock.calls.map(([key]) => key)).toEqual(["zone"]);
  expect(wake.start).toHaveBeenCalledOnce();
  expect(document.querySelector("[role=alertdialog]")?.closest("[hidden]")).not.toBeNull();
});

it("closes on Update now, releasing the dim, the scene's input and the pause during the switch", async () => {
  const earlier = vi.fn();
  window.addEventListener(PAGE_BACK_EVENT, earlier);
  const { game } = await openCard();
  offer.show(true, true);
  routePageBack(window);
  window.removeEventListener(PAGE_BACK_EVENT, earlier);
  expect(earlier).not.toHaveBeenCalled();
  expect({
    dim: backdrop.destroy.mock.calls.length,
    hidden: document.querySelector("[role=alertdialog]")?.closest("[hidden]") !== null,
    input: gate.close.mock.calls.length,
    resumed: game.resume.mock.calls.map(([key]) => key),
  }).toEqual({ dim: 1, hidden: true, input: 1, resumed: ["zone"] });
});

// The bridged games' events, destroyed after each test.
const bridged: EventEmitter[] = [];

// A game whose running scenes are keys, with pause running once entered.
function bridgedGame(keys: string[], entered: boolean) {
  const events = new EventEmitter();
  bridged.push(events);
  const running = new Set([...keys, ...(entered ? ["pause"] : [])]);
  const scene = {
    isActive: (key: string) => running.has(key),
    start: vi.fn((key: string) => running.add(key)),
    stop: vi.fn((key: string) => running.delete(key)),
  };
  installUpdateModalBridge({ events, scene } as unknown as Parameters<
    typeof installUpdateModalBridge
  >[0]);
  return { enter: () => running.add("pause"), events, scene };
}

it("runs the update scene wherever the player is while the prompt shows, waking the loop", () => {
  const { events, scene } = bridgedGame(["zone", "dialogue"], true);
  const woken = vi.fn();
  events.on(FRAME_REQUEST_EVENT, woken);
  offer.show(true);
  expect(woken).toHaveBeenCalled();
  expect(scene.start).toHaveBeenCalledExactlyOnceWith("update");
  offer.show(false);
  expect(scene.stop).toHaveBeenCalledExactlyOnceWith("update");
});

it("routes Back during required boot loading and keeps the staged offer for play", () => {
  const back = vi.fn();
  const ready = requiredLoading.observe({ retry: vi.fn(), status: () => "loading" });
  window.addEventListener(PAGE_BACK_EVENT, back);
  const { enter, events, scene } = bridgedGame(["boot"], false);
  try {
    offer.show(true);
    events.emit("poststep");
    routePageBack(window);
    expect(back).toHaveBeenCalledOnce();
    expect(offer.dismiss).not.toHaveBeenCalled();
    expect(offer.current()).toMatchObject({ version: "b", visible: true });
    expect(scene.start).not.toHaveBeenCalled();

    enter();
    events.emit("poststep");
    ready();
    events.emit("poststep");
    expect(scene.start).toHaveBeenCalledExactlyOnceWith("update");
    expect(events.listenerCount("poststep")).toBe(0);
  } finally {
    ready();
    window.removeEventListener(PAGE_BACK_EVENT, back);
  }
});

it.each(["withdrawal", "destroy"])("cleans up the pending mount on %s", (end) => {
  const { enter, events, scene } = bridgedGame(["boot"], false);
  offer.show(true);
  expect(events.listenerCount("poststep")).toBe(1);
  if (end === "withdrawal") {
    offer.show(false);
  } else {
    events.emit("destroy");
    offer.show(false);
    offer.show(true);
  }
  enter();
  events.emit("poststep");
  expect(events.listenerCount("poststep")).toBe(0);
  expect(scene.start).not.toHaveBeenCalled();
});

it("leaves back to the card once the update scene follows the prompt", () => {
  const later = vi.fn();
  bridgedGame(["zone"], true);
  window.addEventListener(PAGE_BACK_EVENT, later);
  try {
    offer.show(true);
    routePageBack(window);
    expect([offer.dismiss.mock.calls.length, later.mock.calls.length]).toEqual([0, 1]);
  } finally {
    window.removeEventListener(PAGE_BACK_EVENT, later);
  }
});

it("holds a prompt staged during boot until the game has entered play", () => {
  const { enter, events, scene } = bridgedGame(["boot"], false);
  offer.show(true);
  events.emit("poststep");
  expect(scene.start).not.toHaveBeenCalled();
  enter();
  scene.stop("boot");
  events.emit("poststep");
  events.emit("poststep");
  expect(scene.start).toHaveBeenCalledExactlyOnceWith("update");
});

it.each([false, true])(
  "holds a mounted card and reveals only a still-staged offer (withdrawn: %s)",
  async (withdrawn) => {
    const back = vi.fn();
    window.addEventListener(PAGE_BACK_EVENT, back);
    const ready = requiredLoading.observe({ retry: vi.fn(), status: () => "loading" });
    try {
      const { dialog, game } = await openCard();
      expect(dialog.closest("[hidden]")).not.toBeNull();
      expect(game.pause).not.toHaveBeenCalled();
      expect(showModalBackdrop).not.toHaveBeenCalled();
      expect(gate.open).not.toHaveBeenCalled();
      routePageBack(window);
      expect(back).toHaveBeenCalledOnce();
      expect(offer.dismiss).not.toHaveBeenCalled();

      if (withdrawn) {
        offer.show(false);
      }
      ready();
      await settle();
      expect(dialog.closest("[hidden]") !== null).toBe(withdrawn);
      if (!withdrawn) {
        expect(game.pause).toHaveBeenCalledExactlyOnceWith("zone");
        routePageBack(window);
        expect(back).toHaveBeenCalledOnce();
        expect(offer.dismiss).toHaveBeenCalledOnce();
      }
    } finally {
      ready();
      window.removeEventListener(PAGE_BACK_EVENT, back);
    }
  },
);
