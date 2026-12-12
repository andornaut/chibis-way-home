// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import pug from "../../public/art/sprites/dog-pug.json" with { type: "json" };
import dash from "../../public/art/sprites/icon-skill-dash.json" with { type: "json" };
import { GIFT_CONVERSATIONS } from "../data/dialogues.ts";
import { ZONE_MAP } from "../data/map.ts";
import { TEXT } from "../data/text.ts";
import { foregroundInput } from "../ui/binding/index.ts";
import { createUiLayer, type RoomView, type UiLayer } from "../ui/index.ts";

vi.mock("phaser", async () => {
  const { PHASER_EVENTS } = await import("@andornaut/game-kit/test/phaser/loaderStub");
  return {
    Core: { Events: { POST_RENDER: "postrender" } },
    Input: {},
    Scale: {},
    Scene: class {},
    Scenes: { Events: { PRE_RENDER: PHASER_EVENTS.Scenes.Events.PRE_RENDER } },
  };
});
vi.mock("./save.ts", () => ({
  activeSkill: () => undefined,
  grantSkill: vi.fn(),
  savedSkills: () => [],
}));
vi.mock("../ui/input/frameTurn.ts", () => ({ frameTurn: () => ({ onChange: () => () => {} }) }));
vi.mock("../pwa/index.ts", () => ({
  startWakeLock: vi.fn(),
  stopWakeLock: vi.fn(),
  updateOffer: { dismiss: vi.fn() },
}));
vi.mock("./modalBackdrop.ts", () => ({
  showModalBackdrop: () => ({ destroy: vi.fn(), ready: Promise.resolve(), setVisible: vi.fn() }),
}));
vi.mock("./domUi.ts", () => ({
  artFrameUrl: vi.fn(async (_scene, art, frame) => `blob:${art}:${frame}`),
  mountSceneView: vi.fn((scene: RoomScene, root: HTMLElement) => {
    scene.events.once("shutdown", layer.mount(0, root));
    mountFixtureForeground(scene, "room", root);
  }),
  revealSceneView: vi.fn(),
  sceneDomUi: () => layer,
}));
vi.mock("./scenePalette.ts", () => ({ paletteColour: () => 0 }));

import { artFrameUrl, revealSceneView } from "./domUi.ts";
import { mountFixtureForeground } from "./foregroundFixture.ts";
import { modalInput } from "./modalInput.ts";
import { releaseKey } from "./nativeKeyFixture.ts";
import { createPauseScene, pressKey, settle, tap } from "./pauseFixture.ts";
import { type RoomData, RoomScene } from "./RoomScene.ts";
import { grantSkill } from "./save.ts";

let layer: UiLayer;
const shutdowns: (() => void)[] = [];
beforeEach(() => {
  layer = createUiLayer([], document);
  document.body.append(layer.element);
});
afterEach(() => {
  shutdowns
    .splice(0)
    .reverse()
    .forEach((stop) => stop());
  layer.dispose();
  document.body.replaceChildren();
  vi.clearAllMocks();
});

function fixture(data: RoomData = { room: "dash-gift", stage: "street" }) {
  let resolve: (shown: boolean) => void = () => {};
  const revealed = new Promise<boolean>((done) => {
    resolve = done;
  });
  const cancel = vi.fn();
  vi.mocked(revealSceneView).mockImplementation((_scene, root) => {
    root.setAttribute("data-ui-unready", "");
    return { cancel, revealed };
  });
  const events = new EventEmitter();
  const game = { canvas: document.createElement("canvas"), events: new EventEmitter() };
  const active = new Set(["room"]);
  const paused = new Set(["zone"]);
  const zone = { playCovered: () => false, skillState: () => undefined };
  const controller = {
    get: (key: string) => (key === "room" ? room : zone),
    isActive: (key: string) => active.has(key),
    isPaused: (key: string) => paused.has(key),
    key: "room",
    launch: vi.fn(),
    pause: vi.fn((key?: string) => {
      active.delete(key ?? "room");
      paused.add(key ?? "room");
    }),
    resume: vi.fn((key?: string) => {
      paused.delete(key ?? "room");
      active.add(key ?? "room");
    }),
    setVisible: vi.fn(),
    stop: vi.fn(),
  };
  const idle = sheetTags(pug as AsepriteSheet).get("idle")!;
  const portrait = { frame: { name: idle[0]!.frame }, height: 32, width: 44 };
  const room = new RoomScene();
  room.init(data);
  Object.assign(room, {
    cache: { json: { get: (key: string) => (key === "dog-pug" ? pug : dash) } },
    events,
    game,
    input: {},
    portrait,
    scene: controller,
    sys: { isActive: () => active.has("room") },
  });
  const scene = room as unknown as {
    createDomView(): void;
    view: RoomView;
    watchInput(): void;
  };
  modalInput(room).ready(false);
  scene.watchInput();
  scene.createDomView();
  shutdowns.push(() => {
    events.emit("shutdown");
    game.events.emit("destroy");
  });
  return {
    cancel,
    controller,
    events,
    game,
    idle,
    paused,
    portrait,
    resolve(shown: boolean) {
      if (shown && !cancel.mock.calls.length) {
        scene.view.root.removeAttribute("data-ui-unready");
      }
      resolve(shown);
    },
    room,
    scene,
  };
}

it("hands off only after all idle frames decode, follows the native portrait frame and leaves once", async () => {
  const { controller, events, idle, portrait, resolve, scene } = fixture();
  scene.view.leave.click();
  expect(controller.resume).not.toHaveBeenCalled();
  const urls = await vi.mocked(revealSceneView).mock.calls[0]![2];
  expect(urls).toHaveLength(idle.length + 1);
  expect(artFrameUrl).toHaveBeenCalledTimes(idle.length + 1);
  resolve(true);
  await Promise.resolve();
  const image = scene.view.panel!.portrait;
  expect(image.src).toBe(`blob:dog-pug:${idle[0]!.frame}`);
  expect(image.style.getPropertyValue("--room-portrait-width")).toBe(String(portrait.width));
  const src = vi.spyOn(image, "src", "set");
  events.emit("prerender");
  expect(src).not.toHaveBeenCalled();
  portrait.frame.name = idle[1]!.frame;
  events.emit("prerender");
  expect(src).toHaveBeenCalledExactlyOnceWith(`blob:dog-pug:${idle[1]!.frame}`);
  scene.view.leave.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Tab" }));
  scene.view.leave.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, key: "Enter", repeat: true }),
  );
  expect(controller.resume).not.toHaveBeenCalled();
  scene.view.leave.click();
  scene.view.leave.click();
  expect(controller.resume).toHaveBeenCalledExactlyOnceWith("zone");
  expect(controller.stop).toHaveBeenCalledOnce();
});

it("opens the destination conversation once and restores the same room and Talk focus", async () => {
  const destination = ZONE_MAP.destinations.find(({ id }) => id === "home-city")!;
  const { controller, resolve, room, scene } = fixture({
    room: "dash-gift",
    stage: destination.stages[0]!,
  });
  const originalView = scene.view;
  expect(grantSkill).toHaveBeenCalledExactlyOnceWith("dash");
  scene.view.talk!.click();
  expect(controller.launch).not.toHaveBeenCalled();
  resolve(true);
  await Promise.resolve();
  scene.view.talk!.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Tab" }));
  expect(document.activeElement).toBe(scene.view.talk);
  scene.view.talk!.dispatchEvent(
    new KeyboardEvent("keydown", { bubbles: true, key: "Enter", repeat: true }),
  );
  expect(controller.launch).not.toHaveBeenCalled();
  scene.view.talk!.click();
  scene.view.talk!.click();
  scene.view.leave.click();
  expect(controller.launch).toHaveBeenCalledExactlyOnceWith("dialogue", {
    linear: true,
    opener: "room",
    scene: GIFT_CONVERSATIONS[destination.id],
  });
  expect(controller.pause).toHaveBeenCalledOnce();
  expect(controller.stop).not.toHaveBeenCalled();
  room.dialogueClosed();
  room.dialogueClosed();
  expect(controller.resume).toHaveBeenCalledExactlyOnceWith();
  expect(scene.view).toBe(originalView);
  expect(document.activeElement).toBe(scene.view.talk);
  expect(grantSkill).toHaveBeenCalledOnce();
  scene.view.leave.click();
  expect(controller.resume).toHaveBeenLastCalledWith("zone");
  expect(controller.stop).toHaveBeenCalledOnce();
});

it.each([false, true])(
  "shows the lifetime only for the source-provided zone-scoped flag %s",
  (zoneScopedGift) => {
    const { scene } = fixture({ room: "dash-gift", stage: "street", zoneScopedGift });
    expect(scene.view.root.querySelector("#room-gift-lifetime")?.textContent).toBe(
      zoneScopedGift ? TEXT.room.giftLifetime : undefined,
    );
  },
);

it("does not resume a stopped room from a late conversation completion", async () => {
  const { controller, events, resolve, room, scene } = fixture();
  resolve(true);
  await Promise.resolve();
  scene.view.talk!.click();
  expect(controller.launch).toHaveBeenCalledOnce();
  events.emit("shutdown");
  room.dialogueClosed();
  expect(controller.resume).not.toHaveBeenCalled();
});

it("cancels a pending room handoff on shutdown without enabling stale controls", async () => {
  const { cancel, controller, events, resolve, scene } = fixture();
  const view = scene.view;
  await vi.mocked(revealSceneView).mock.calls[0]![2];
  events.emit("shutdown");
  resolve(true);
  await Promise.resolve();
  view.leave.click();
  expect(cancel).toHaveBeenCalledOnce();
  expect(controller.resume).not.toHaveBeenCalled();
  expect(events.listenerCount("prerender")).toBe(0);
});

it.each([
  { action: TEXT.room.leave, room: "test" },
  { action: TEXT.room.continue, room: "dash-gift" },
])("opens Pause from the $room room and keeps $action explicit", async ({ action, room }) => {
  const { controller, game, paused, resolve, scene } = fixture({ room, stage: "street" });
  const pause = createPauseScene(game, { ...controller, key: "pause" });
  shutdowns.push(() => pause.events.emit("shutdown"));
  const { leave, root } = scene.view;
  const escape = () => {
    pressKey([pause.keyboard], "Escape");
    releaseKey("Escape");
  };
  const back = () => window.dispatchEvent(new Event(PAGE_BACK_EVENT, { cancelable: true }));
  const pauseKey = () => {
    pressKey([pause.keyboard], "P");
    releaseKey("P");
  };
  const shortcuts = [escape, back, pauseKey];

  shortcuts.forEach((shortcut) => shortcut());
  expect(controller.pause).not.toHaveBeenCalled();
  expect(controller.resume).not.toHaveBeenCalled();

  resolve(true);
  await settle();
  expect(leave.textContent).toBe(action);
  leave.focus();

  const modal = document.createElement("div");
  const close = document.createElement("button");
  modal.append(close);
  const unmount = layer.mount(1, modal);
  const modalEvents = new EventEmitter();
  const gate = modalInput({ events: modalEvents, game } as never);
  gate.open();
  const dismiss = vi.fn();
  const unregister = foregroundInput(document).register({
    dismiss: () => ({ activate: dismiss, available: () => true, element: close }),
    guard: { gate },
    layer: "modal",
    root: modal,
  });
  try {
    close.focus();
    shortcuts.forEach((shortcut) => shortcut());
    expect(dismiss).toHaveBeenCalledOnce();
    expect(controller.pause).not.toHaveBeenCalled();
    leave.click();
    expect(controller.resume).not.toHaveBeenCalled();
    expect(controller.stop).not.toHaveBeenCalled();
  } finally {
    unregister();
    modalEvents.emit("shutdown");
    unmount();
  }

  const opensAndResumes = async (shortcut: () => void) => {
    controller.pause.mockClear();
    controller.resume.mockClear();
    leave.focus();
    shortcut();
    await settle();
    expect(controller.pause).toHaveBeenCalledExactlyOnceWith("room");
    expect(pause.dialog.querySelector(".ui-card-title")?.textContent).toBe(TEXT.pause.title);
    expect(controller.resume).not.toHaveBeenCalled();
    expect(controller.stop).not.toHaveBeenCalled();
    tap(pause.button(TEXT.pause.resume));
    game.events.emit("postrender");
    expect(controller.resume).toHaveBeenCalledExactlyOnceWith("room");
    expect(paused.has("zone")).toBe(true);
  };
  await opensAndResumes(escape);
  await opensAndResumes(back);
  await opensAndResumes(pauseKey);

  controller.resume.mockClear();
  tap(root);
  expect(controller.resume).not.toHaveBeenCalled();
  tap(leave);
  leave.click();
  expect(controller.resume).toHaveBeenCalledExactlyOnceWith("zone");
  expect(controller.stop).toHaveBeenCalledOnce();
});
