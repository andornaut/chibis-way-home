// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import type { UpdateOfferSnapshot } from "@andornaut/game-kit/runtime/web/pwa/dom/launch";
import { routePageBack } from "@andornaut/game-kit/runtime/web/pwa/dom/pageBackNavigation";
import type { Game } from "phaser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const captures = vi.hoisted(() => ({ pending: [] as Promise<void>[] }));
const dom = vi.hoisted(() => ({ layer: undefined as unknown }));
const offer = vi.hoisted(() => ({
  accept: vi.fn(),
  dismiss: vi.fn(),
  listener: undefined as ((shown: boolean) => void) | undefined,
  visible: false,
}));
vi.mock("phaser", () => ({ Core: { Events: { POST_RENDER: "postrender" } }, Scene: class {} }));
vi.mock("../ui/input/frameTurn.ts", () => ({ frameTurn: () => ({ onChange: () => () => {} }) }));
vi.mock("../pwa/index.ts", async () => {
  // A prompt snapshot with only visibility set, which is all the bridge reads.
  const promptSnapshot = (visible: boolean): UpdateOfferSnapshot => ({
    acceptFailed: false,
    accepting: false,
    version: visible ? "b" : undefined,
    visible,
  });
  const subscribers = new Set<(snapshot: UpdateOfferSnapshot) => void>();
  return {
    startWakeLock: vi.fn(),
    stopWakeLock: vi.fn(),
    updateOffer: {
      accept: offer.accept,
      current: () => promptSnapshot(offer.visible),
      dismiss: offer.dismiss,
      subscribe: (listener: (snapshot: UpdateOfferSnapshot) => void) => {
        subscribers.add(listener);
        offer.listener = (visible) => {
          offer.visible = visible;
          [...subscribers].forEach((subscriber) => subscriber(promptSnapshot(visible)));
        };
        listener(promptSnapshot(offer.visible));
        return () => {
          subscribers.delete(listener);
          if (subscribers.size === 0) {
            offer.listener = undefined;
          }
        };
      },
    },
    watchPromptShown: (await import("../pwa/updateOffer.ts")).watchPromptShown,
  };
});
vi.mock("./save.ts", () => ({
  activeSkill: () => undefined,
  savedSkills: () => [],
  settleSaves: vi.fn(),
  unlockAllPowerUps: vi.fn(),
  unlockAllZones: vi.fn(),
}));
vi.mock("./modalBackdrop.ts", () => ({
  showModalBackdrop: () => ({
    destroy: vi.fn(),
    ready: captures.pending.shift() ?? Promise.resolve(),
    setVisible: vi.fn(),
  }),
}));
vi.mock("./domUi.ts", () => ({
  artFrameUrl: () => Promise.resolve("blob:glyph"),
  mountSceneView: (scene: { events: EventEmitter }, view: HTMLElement) => {
    const unmount = (dom.layer as UiLayer).mount(10, view);
    scene.events.once("shutdown", unmount);
  },
  sceneDomUi: () => dom.layer,
}));

import { DEV_TEXT } from "../data/dev.ts";
import { TEXT } from "../data/text.ts";
import { createUiLayer, type UiLayer } from "../ui/index.ts";
import { CheatsScene } from "./CheatsScene.ts";
import { modalInput } from "./modalInput.ts";
import { createPauseScene, press, pressKey, settle, tap } from "./pauseFixture.ts";
import { installUpdateModalBridge, UpdateScene } from "./UpdateScene.ts";

let layer: UiLayer;
const stop: (() => void)[] = [];
beforeEach(() => {
  captures.pending = [];
  offer.visible = false;
  offer.dismiss.mockReset().mockImplementation(() => offer.listener?.(false));
  layer = createUiLayer([], document);
  dom.layer = layer;
  document.body.append(layer.element);
});
afterEach(() => {
  stop.splice(0).forEach((close) => close());
  layer.dispose();
});

// The modal's buttons besides Back to title and the bottom button: Start's stack reads
// Achievements, Cheats and Settings; the two-column grid's rows read Achievements and Settings,
// then Cheats and Back to title.
const STACK = [TEXT.start.achievements, DEV_TEXT.openCheats, TEXT.pause.settings];
const GRID = [TEXT.start.achievements, TEXT.pause.settings, DEV_TEXT.openCheats];

function menu(initial: string) {
  const active = new Set([initial, "pause"]),
    paused = new Set<string>();
  const game = { events: new EventEmitter() };
  const owners = new Map<
    string,
    { events: EventEmitter; game: typeof game; pausable: () => boolean }
  >();
  let pausable = true;
  const get = (key: string) => {
    if (key === "zone") {
      return { playCovered: () => false, skillState: () => undefined };
    }
    if (!owners.has(key)) {
      owners.set(key, {
        events: new EventEmitter(),
        game,
        pausable: () => key !== "start" && key !== "map" && pausable,
      });
    }
    return owners.get(key)!;
  };
  const scenes = {
    bringToTop: vi.fn(),
    get,
    isActive: (key: string) => active.has(key),
    isPaused: (key: string) => paused.has(key),
    key: "pause",
    launch: vi.fn((key: string) => active.add(key)),
    pause: vi.fn((key: string) => {
      active.delete(key);
      paused.add(key);
    }),
    resume: vi.fn((key: string) => {
      paused.delete(key);
      active.add(key);
    }),
    stop: vi.fn((key: string) => {
      active.delete(key);
      paused.delete(key);
      owners.get(key)?.events.emit("shutdown");
    }),
  };
  const pause = createPauseScene(game, scenes);
  pause.update();
  stop.push(() => {
    pause.events.emit("shutdown");
    owners.forEach((owner) => owner.events.emit("shutdown"));
    game.events.emit("destroy");
  });
  const card = (key: string) => {
    active.add(key);
    const owner = get(key) as { events: EventEmitter; game: typeof game };
    modalInput(owner as never).open();
    const root = document.createElement("section"),
      button = document.createElement("button");
    button.textContent = key;
    root.append(button);
    const unmount = layer.mount(10, root);
    const close = layer.modals.open({}, root);
    owner.events.once("shutdown", () => {
      close();
      unmount();
    });
    stop.push(close);
    button.focus();
    pause.update();
    return { button, close, owner, root };
  };
  return {
    active,
    card,
    game,
    pause,
    paused,
    scenes,
    setPausable: (value: boolean) => {
      pausable = value;
    },
  };
}

it("opens the Start Menu with bottom-primary Close and returns focus without changing Start", async () => {
  const f = menu("start");
  const origin = document.createElement("button");
  document.body.append(origin);
  origin.focus();
  f.pause.update();
  expect(f.pause.pauseButton.getAttribute("aria-label")).toBe(TEXT.menu.button);
  expect(f.pause.pauseButton.hasAttribute("data-start-menu-entry")).toBe(true);
  tap(f.pause.pauseButton);
  await settle();
  expect(f.pause.dialog.querySelector(".ui-card-title")?.textContent).toBe(TEXT.menu.title);
  expect(
    [...f.pause.dialog.querySelectorAll("button")].find(
      (button) => button.textContent === TEXT.pause.home,
    )!.hidden,
  ).toBe(true);
  const rows = [...f.pause.dialog.querySelectorAll<HTMLButtonElement>(".ui-text-button")].filter(
    (button) => !button.hidden,
  );
  expect(rows.map((button) => button.textContent)).toEqual([...STACK, TEXT.pause.close]);
  expect(rows.map((button) => button.classList.contains("ui-text-button-primary"))).toEqual([
    false,
    false,
    false,
    true,
  ]);
  expect(document.activeElement).toBe(f.pause.dialog);
  const names = Array.from({ length: 6 }, () => {
    pressKey([], "Tab");
    return (
      document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent
    );
  });
  expect(names).toEqual([...STACK, TEXT.pause.close, TEXT.pause.close, TEXT.start.achievements]);
  f.pause.dialog.focus();
  pressKey([f.pause.keyboard], "Enter");
  f.game.events.emit("postrender");
  expect(f.active.has("start")).toBe(true);
  expect(f.scenes.resume).toHaveBeenCalledExactlyOnceWith("start");
  expect(document.activeElement).toBe(origin);
  f.active.delete("start");
  f.active.add("map");
  f.pause.update();
  expect(f.pause.pauseButton.getAttribute("aria-label")).toBe(TEXT.menu.button);
  expect(f.pause.pauseButton.hasAttribute("data-start-menu-entry")).toBe(false);
  origin.remove();
});

it("keeps Menu covered by required Death without changing its scope, focus or held zone", async () => {
  const f = menu("death");
  f.paused.add("zone");
  const death = f.card("death");
  expect(death.root.inert).toBe(false);
  expect(f.pause.pauseButton.closest("[inert]")).not.toBeNull();
  tap(f.pause.pauseButton);
  await settle();
  expect(modalInput(death.owner as never).accepts()).toBe(true);
  expect(f.pause.dialog.closest<HTMLElement>(".ui-card-scene")!.hidden).toBe(true);
  expect(f.paused.has("zone")).toBe(true);
  expect(document.activeElement).toBe(death.button);
  expect(f.scenes.pause).not.toHaveBeenCalled();
});

it("retains the existing Settings subview across Menu", async () => {
  const f = menu("zone");
  tap(f.pause.pauseButton);
  await settle();
  tap(f.pause.button(TEXT.pause.settings));
  const settings = f.card("settings");
  tap(f.pause.pauseButton);
  await settle();
  tap(f.pause.button(TEXT.pause.settings));
  expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith("settings", { opener: "pause" });
  expect(document.activeElement).toBe(settings.button);
  expect(modalInput(settings.owner as never).accepts()).toBe(true);
  expect(f.paused.has("zone")).toBe(true);
  settings.close();
  modalInput(settings.owner as never).close();
  f.active.delete("settings");
  f.pause.scene.settingsClosed();
  tap(f.pause.button(TEXT.pause.resume));
  f.game.events.emit("postrender");
  expect(f.active.has("zone")).toBe(true);
});

it("opens the same Cheats from Pause and restores its invoker before resuming", async () => {
  const f = menu("zone");
  tap(f.pause.pauseButton);
  await settle();
  const cheats = f.pause.button(DEV_TEXT.openCheats);
  const resume = f.pause.button(TEXT.pause.resume);
  expect(
    [...f.pause.dialog.querySelectorAll("button")].find(
      (button) => button.textContent === TEXT.pause.home,
    )!.hidden,
  ).toBe(false);
  resume.focus();
  press(cheats, 1, { pointerType: "touch" }).lift();
  expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith("cheats", { opener: "pause" });
  const child = f.card("cheats");
  expect(f.paused.has("zone")).toBe(true);
  child.close();
  modalInput(child.owner as never).close();
  f.active.delete("cheats");
  f.pause.scene.cheatsClosed();
  expect(document.activeElement).toBe(cheats);
  expect(f.paused.has("zone")).toBe(true);
  tap(resume);
  f.game.events.emit("postrender");
  expect(f.active.has("zone")).toBe(true);
});

it("restores Cheats and then Pause after deferring Update over both", async () => {
  const f = menu("zone");
  const cheats = Object.assign(new CheatsScene(), f.scenes.get("cheats"), {
    scene: { get: () => f.pause.scene, stop: () => f.scenes.stop("cheats") },
    sys: { isActive: () => f.active.has("cheats") },
  });
  const update = Object.assign(new UpdateScene(), f.scenes.get("update"), {
    scene: { ...f.scenes, get: () => f.pause.scene, key: "update" },
  });
  f.scenes.launch.mockImplementationOnce((key) => {
    cheats.init({ opener: "pause" });
    f.active.add(key);
    cheats.create();
    return f.active;
  });
  const sceneManager = {
    ...f.scenes,
    getScenes: () => [...f.active].map((key) => ({ scene: { key } })),
    start: (key: string) => {
      f.active.add(key);
      update.create();
    },
  };
  installUpdateModalBridge(Object.assign(f.game, { scene: sceneManager }) as unknown as Game);

  tap(f.pause.pauseButton);
  await settle();
  const invoker = f.pause.button(DEV_TEXT.openCheats);
  invoker.focus();
  tap(invoker);
  expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith("cheats", { opener: "pause" });
  const back = [...document.querySelectorAll("button")].find(
    (button) => button.textContent === TEXT.achievements.back,
  )!;
  const cheatsDialog = back.closest("[role=dialog]")!;
  back.focus();
  expect(document.activeElement).toBe(back);
  expect(f.paused).toEqual(new Set(["zone"]));

  offer.listener!(true);
  await settle();
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve());
  });
  const updateDialog = document.querySelector("[role=alertdialog]")!;
  expect(updateDialog.contains(document.activeElement)).toBe(true);
  expect(cheatsDialog.closest("[inert]")).not.toBeNull();
  expect(f.paused).toEqual(new Set(["zone", "cheats"]));
  expect(modalInput(cheats).accepts()).toBe(false);
  expect(modalInput(f.pause.scene).accepts()).toBe(false);
  tap(back);
  expect(f.scenes.stop).not.toHaveBeenCalled();

  routePageBack(window);
  expect(offer.dismiss).toHaveBeenCalledOnce();
  expect(updateDialog.isConnected).toBe(false);
  expect(cheatsDialog.closest("[inert]")).toBeNull();
  expect(document.activeElement).toBe(back);
  expect(modalInput(cheats).accepts()).toBe(true);
  expect(modalInput(f.pause.scene).accepts()).toBe(false);
  expect(f.paused).toEqual(new Set(["zone"]));
  expect(f.scenes.resume).toHaveBeenCalledExactlyOnceWith("cheats");

  tap(back);
  expect(cheatsDialog.isConnected).toBe(false);
  expect(document.activeElement).toBe(invoker);
  expect(modalInput(f.pause.scene).accepts()).toBe(true);
  expect(f.paused).toEqual(new Set(["zone"]));
  tap(f.pause.button(TEXT.pause.resume));
  expect(f.paused).toEqual(new Set(["zone"]));
  f.game.events.emit("postrender");
  expect(f.paused.size).toBe(0);
  expect(f.active.has("zone")).toBe(true);
  expect(f.scenes.resume.mock.calls).toEqual([["cheats"], ["zone"]]);
});

it("invalidates held entry gestures on modal changes and removes the sole entry on shutdown", async () => {
  const f = menu("map");
  const held = press(f.pause.pauseButton);
  f.card("death");
  held.lift();
  await settle();
  expect(f.scenes.pause).not.toHaveBeenCalled();
  const entry = f.pause.pauseButton;
  f.pause.events.emit("shutdown");
  expect(entry.isConnected).toBe(false);
  tap(entry);
  await settle();
  expect(f.scenes.pause).not.toHaveBeenCalled();
});

it("keeps Menu covered through Update and retains the existing defer route before Home", async () => {
  const f = menu("zone");
  const sceneManager = {
    ...f.scenes,
    getScenes: () => [...f.active].map((key) => ({ scene: { key } })),
    start: (key: string) => f.active.add(key),
  };
  installUpdateModalBridge(Object.assign(f.game, { scene: sceneManager }) as unknown as Game);
  offer.listener!(true);
  const update = f.card("update");
  tap(f.pause.pauseButton);
  await settle();
  expect(document.activeElement).toBe(update.button);
  expect(offer.dismiss).not.toHaveBeenCalled();
  expect(f.pause.dialog.closest<HTMLElement>(".ui-card-scene")!.hidden).toBe(true);
  offer.dismiss();
  f.pause.update();
  expect(f.active.has("update")).toBe(false);
  expect(update.root.isConnected).toBe(false);
  tap(f.pause.pauseButton);
  await settle();
  tap(f.pause.button(TEXT.pause.home));
  expect(offer.dismiss).toHaveBeenCalledTimes(2);
  expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith("start", { returnedToTitle: true });
  expect(f.paused.has("update")).toBe(false);
});

it("restores Pause after Update covers it without allowing a covered Menu visit", async () => {
  const f = menu("zone");
  tap(f.pause.pauseButton);
  await settle();
  const update = f.card("update");
  expect(f.pause.dialog.closest<HTMLElement>(".ui-card-scene")!.hidden).toBe(false);
  tap(f.pause.pauseButton);
  await settle();
  expect(document.activeElement).toBe(update.button);
  expect(f.pause.dialog.querySelector(".ui-card-title")?.textContent).toBe(TEXT.pause.title);
  expect(f.paused.has("zone")).toBe(true);
  f.active.delete("update");
  update.close();
  modalInput(update.owner as never).close();
  f.pause.update();
  expect(f.pause.dialog.closest<HTMLElement>(".ui-card-scene")!.hidden).toBe(false);
  tap(f.pause.button(TEXT.pause.resume));
  f.game.events.emit("postrender");
  expect(f.active.has("zone")).toBe(true);
  expect(f.scenes.resume.mock.calls.filter(([key]) => key === "zone")).toHaveLength(1);
});

it("fences unready sources and invalidates entry holds across capture readiness", async () => {
  const f = menu("map");
  const source = f.scenes.get("map");
  const input = modalInput(source as never);
  input.ready(false);
  f.pause.update();
  expect(f.pause.pauseButton.disabled).toBe(true);
  input.ready(true);
  f.pause.update();
  const held = press(f.pause.pauseButton);
  input.ready(false);
  input.ready(true);
  held.lift();
  await settle();
  expect(f.scenes.pause).not.toHaveBeenCalled();
});

it("refuses an old capture completion after the menu owner restarts into a new pending visit", async () => {
  let oldReady = () => {},
    newReady = () => {};
  captures.pending.push(
    new Promise<void>((resolve) => {
      oldReady = resolve;
    }),
    new Promise<void>((resolve) => {
      newReady = resolve;
    }),
  );
  const f = menu("map");
  tap(f.pause.pauseButton);
  f.pause.events.emit("shutdown");
  f.pause.scene.create();
  f.pause.update();
  const entry = document.querySelector<HTMLButtonElement>(".pause-button")!;
  tap(entry);
  const card = document.querySelector<HTMLElement>(".pause-scene .ui-card-scene")!;
  oldReady();
  await settle();
  expect(card.hidden).toBe(true);
  newReady();
  await settle();
  expect(card.hidden).toBe(false);
  expect(document.querySelectorAll(".pause-button")).toHaveLength(1);
});

it("uses Menu for an active story phase that declines Pause, without advancing that phase", async () => {
  const f = menu("dialogue");
  f.setPausable(false);
  f.pause.update();
  expect(f.pause.pauseButton.getAttribute("aria-label")).toBe(TEXT.menu.button);
  tap(f.pause.pauseButton);
  await settle();
  expect(f.pause.dialog.querySelector(".ui-card-title")?.textContent).toBe(TEXT.menu.title);
  tap(f.pause.button(TEXT.pause.close));
  f.game.events.emit("postrender");
  expect(f.scenes.resume).toHaveBeenCalledExactlyOnceWith("dialogue");
  expect(f.scenes.launch).not.toHaveBeenCalled();
});

it("keeps Settings beneath Update and returns through its existing defer route", async () => {
  const f = menu("zone");
  tap(f.pause.pauseButton);
  await settle();
  tap(f.pause.button(TEXT.pause.settings));
  const settings = f.card("settings");
  const sceneManager = {
    ...f.scenes,
    getScenes: () => [...f.active].map((key) => ({ scene: { key } })),
    start: (key: string) => f.active.add(key),
  };
  installUpdateModalBridge(Object.assign(f.game, { scene: sceneManager }) as unknown as Game);
  offer.listener!(true);
  const update = f.card("update");
  tap(f.pause.pauseButton);
  await settle();
  expect(document.activeElement).toBe(update.button);
  expect(offer.dismiss).not.toHaveBeenCalled();
  offer.dismiss();
  expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith("settings", { opener: "pause" });
  expect(offer.dismiss).toHaveBeenCalledOnce();
  expect(f.active.has("settings")).toBe(true);
  expect(f.paused.has("zone")).toBe(true);
  expect(document.activeElement).toBe(settings.button);
});

it.each(["start", "map"])(
  "opens Achievements from %s Menu and restores its action focus and held subset",
  async (source) => {
    const f = menu(source);
    f.paused.add("zone");
    f.pause.update();
    tap(f.pause.pauseButton);
    await settle();
    const action = f.pause.button(TEXT.start.achievements);
    action.focus();
    tap(action);
    expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith("achievements", { opener: "pause" });
    const achievements = f.card("achievements");
    expect(modalInput(f.pause.scene).accepts()).toBe(false);
    tap(f.pause.pauseButton);
    await settle();
    tap(f.pause.button(TEXT.start.achievements));
    expect(f.scenes.launch).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(achievements.button);
    expect(modalInput(achievements.owner as never).accepts()).toBe(true);
    const back = vi.fn(() => {
      achievements.close();
      modalInput(achievements.owner as never).close();
      f.active.delete("achievements");
      f.pause.scene.achievementsClosed();
    });
    Object.assign(achievements.owner, { back });
    routePageBack(window);
    expect(back).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(action);
    expect(modalInput(f.pause.scene).accepts()).toBe(true);
    tap(f.pause.button(TEXT.pause.close));
    f.game.events.emit("postrender");
    expect(f.active.has(source)).toBe(true);
    expect(f.paused.has("zone")).toBe(true);
  },
);

it("opens Achievements above gameplay Pause and returns to its held context before Resume", async () => {
  const f = menu("zone");
  tap(f.pause.pauseButton);
  await settle();
  const rows = [...f.pause.dialog.querySelectorAll<HTMLButtonElement>(".ui-text-button")].filter(
    (button) => !button.hidden,
  );
  const actions = [...GRID, TEXT.pause.home, TEXT.pause.resume];
  expect(rows.map((button) => button.textContent)).toEqual(actions);
  expect(
    actions.map(() => {
      pressKey([], "Tab");
      return document.activeElement?.textContent;
    }),
  ).toEqual(actions);
  expect(rows.map((button) => button.classList.contains("ui-text-button-primary"))).toEqual([
    false,
    false,
    false,
    false,
    true,
  ]);
  const action = f.pause.button(TEXT.start.achievements);
  action.focus();
  tap(action);
  expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith("achievements", { opener: "pause" });
  const child = f.card("achievements");
  expect(f.paused.has("zone")).toBe(true);
  expect(f.pause.dialog.closest<HTMLElement>(".ui-card-scene")!.hidden).toBe(false);
  pressKey([f.pause.keyboard], "p");
  expect(document.activeElement).toBe(child.button);
  expect(f.scenes.resume).not.toHaveBeenCalled();
  child.close();
  f.active.delete("achievements");
  modalInput(child.owner as never).close();
  f.pause.scene.achievementsClosed();
  expect(document.activeElement).toBe(action);
  expect(f.pause.dialog.querySelector(".ui-card-title")?.textContent).toBe(TEXT.pause.title);
  tap(f.pause.button(TEXT.pause.resume));
  f.game.events.emit("postrender");
  expect(f.active.has("zone")).toBe(true);
  expect(f.scenes.resume).toHaveBeenCalledExactlyOnceWith("zone");
  f.active.delete("zone");
  f.active.add("map");
  f.pause.update();
  tap(f.pause.pauseButton);
  await settle();
  expect(f.pause.dialog.querySelector(".ui-card-title")?.textContent).toBe(TEXT.menu.title);
  expect(
    [...f.pause.dialog.querySelectorAll(".ui-text-button")].map((button) => button.textContent),
  ).toEqual([...GRID, TEXT.pause.home, TEXT.pause.close]);
});

it.each([
  { key: "achievements", label: TEXT.start.achievements },
  { key: "cheats", label: DEV_TEXT.openCheats },
  { key: "settings", label: TEXT.pause.settings },
] as const)(
  "restores focus to the touched $key action even when Close had focus",
  async ({ key, label }) => {
    const f = menu("start");
    tap(f.pause.pauseButton);
    await settle();
    const action = f.pause.button(label);
    const close = f.pause.button(TEXT.pause.close);
    close.focus();
    expect(document.activeElement).toBe(close);
    press(action, 1, { pointerType: "touch" }).lift();
    expect(f.scenes.launch).toHaveBeenCalledExactlyOnceWith(key, { opener: "pause" });
    const child = f.card(key);
    tap(f.pause.pauseButton);
    await settle();
    expect(document.activeElement).toBe(child.button);
    child.close();
    modalInput(child.owner as never).close();
    f.active.delete(key);
    f.pause.scene[`${key}Closed`]();
    expect(document.activeElement).toBe(action);
    tap(close);
    f.game.events.emit("postrender");
    expect(f.active.has("start")).toBe(true);
  },
);

it("keeps the card and held source until the dim-free game frame, rejecting repeated closes", async () => {
  const f = menu("zone");
  tap(f.pause.pauseButton);
  await settle();
  const card = f.pause.dialog.closest<HTMLElement>(".ui-card-scene")!;
  expect(card.hidden).toBe(false);
  tap(f.pause.button(TEXT.pause.resume));
  expect(card.hidden).toBe(false);
  expect(f.paused.has("zone")).toBe(true);
  expect(f.scenes.resume).not.toHaveBeenCalled();
  expect(modalInput(f.pause.scene).accepts()).toBe(false);
  tap(f.pause.button(TEXT.pause.resume));
  pressKey([f.pause.keyboard], "Escape");
  expect(f.game.events.listenerCount("postrender")).toBe(1);
  f.game.events.emit("postrender");
  expect(card.hidden).toBe(true);
  expect(f.scenes.resume).toHaveBeenCalledExactlyOnceWith("zone");
  expect(f.active.has("zone")).toBe(true);
  expect(f.game.events.listenerCount("postrender")).toBe(0);
});

it("cancels a pending close paint on shutdown without resuming the held scene", async () => {
  const f = menu("zone");
  tap(f.pause.pauseButton);
  await settle();
  tap(f.pause.button(TEXT.pause.resume));
  expect(f.game.events.listenerCount("postrender")).toBe(1);
  f.pause.events.emit("shutdown");
  expect(f.game.events.listenerCount("postrender")).toBe(0);
  f.game.events.emit("postrender");
  expect(f.scenes.resume).not.toHaveBeenCalled();
});
