// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import { SETTLE_FRAMES } from "@andornaut/game-kit/runtime/web/pwa/dom/frameDemand";
import type { Game, Scene } from "phaser";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({
  Core: { Events: { POST_RENDER: "postrender" } },
  Renderer: { Events: { RESTORE_WEBGL: "restorewebgl" } },
  Scale: { Events: { RESIZE: "resize" } },
  Scenes: { LOADING: 3, PAUSED: 6, RUNNING: 5, SHUTDOWN: 8, START: 2 },
  Textures: { Events: { ADD: "addtexture" } },
}));

import { followFrameDemand, stillScreen } from "./frameDemand.ts";
import { modalInput } from "./modalInput.ts";

const LOADING = 3;
const RUNNING = 5;
const PAUSED = 6;
const SHUTDOWN = 8;

// A game with its scenes in the statuses given, and a loop that records its sleeps and wakes.
function fixture(statuses: Record<string, number>, timing = false) {
  const canvas = document.createElement("canvas");
  const loop = {
    running: true,
    sleep: vi.fn(() => {
      loop.running = false;
    }),
    started: true,
    wake: vi.fn(() => {
      loop.running = true;
    }),
  };
  const scenes: Scene[] = [];
  const game = {
    canvas,
    events: new EventEmitter(),
    loop,
    renderer: new EventEmitter(),
    scale: new EventEmitter(),
    scene: { getScenes: () => scenes },
    textures: new EventEmitter(),
  } as unknown as Game;
  for (const [key, status] of Object.entries(statuses)) {
    scenes.push({
      events: new EventEmitter(),
      game,
      sys: { settings: { key, status } },
      timing: () => timing,
    } as unknown as Scene);
  }
  const scene = (key: string) => scenes.find(({ sys }) => sys.settings.key === key)!;
  const draw = (frames = SETTLE_FRAMES) => {
    for (let frame = 0; frame < frames && loop.running; frame++) {
      game.events.emit("postrender");
    }
  };
  return { draw, game, loop, scene };
}

const PERSISTENT = { achievementNotice: RUNNING, pause: RUNNING };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
});
afterEach(() => {
  vi.useRealTimers();
});

it.each([
  ["start", { start: RUNNING }],
  ["a pause card over play", { zone: PAUSED, zoneBark: RUNNING }],
  ["settings over a paused map", { map: PAUSED, settings: RUNNING }],
  ["death", { death: RUNNING, zone: PAUSED }],
  ["a conversation", { dialogue: RUNNING, zone: PAUSED }],
  [
    "an introduction's conversation",
    { dialogue: RUNNING, zone: PAUSED, zoneIntroduction: RUNNING },
  ],
  ["the stage picker over the map", { map: RUNNING, stageSelect: RUNNING }],
])("holds still: %s", (_name, scenes) => {
  expect(stillScreen(fixture({ ...PERSISTENT, ...scenes }).game)).toBe(true);
});

it.each([
  ["play", { zone: RUNNING }],
  ["the opening", { opening: RUNNING }],
  ["the map's idle bird", { map: RUNNING }],
  ["a room's clock", { room: RUNNING, zone: PAUSED }],
  ["a zone introduction", { zone: PAUSED, zoneIntroduction: RUNNING }],
  ["the exit card's polled button", { exit: RUNNING, start: RUNNING }],
  ["the update card", { start: PAUSED, update: RUNNING }],
  ["a loading scene", { restart: LOADING, start: RUNNING }],
])("keeps its frames: %s", (_name, scenes) => {
  expect(stillScreen(fixture({ ...PERSISTENT, ...scenes }).game)).toBe(false);
});

it("keeps its frames while a notice's time runs, input waits or the canvas is hidden", () => {
  expect(stillScreen(fixture({ ...PERSISTENT, start: RUNNING }, true).game)).toBe(false);
  const { game, scene } = fixture({ ...PERSISTENT, start: RUNNING });
  modalInput(scene("start")).ready(false);
  expect(stillScreen(game)).toBe(false);
  modalInput(scene("start")).ready(true);
  expect(stillScreen(game)).toBe(true);
  game.canvas.style.visibility = "hidden";
  expect(stillScreen(game)).toBe(false);
});

it("sleeps a still screen, wakes it for each source and sleeps it again", () => {
  const onState = vi.fn();
  const { draw, game, loop, scene } = fixture({ ...PERSISTENT, start: RUNNING });
  const stop = followFrameDemand(onState, game);
  const input = modalInput(scene("start"));
  draw(SETTLE_FRAMES - 1);
  expect(loop.running).toBe(true);
  draw(1);
  expect(loop.running).toBe(false);
  expect(onState).toHaveBeenLastCalledWith("idle");
  const sources: Record<string, () => unknown> = {
    back: () => window.dispatchEvent(new Event(PAGE_BACK_EVENT)),
    context: () => (game.renderer as unknown as EventEmitter).emit("restorewebgl"),
    input: () => input.ready(false),
    key: () => window.dispatchEvent(new Event("keydown")),
    modal: () => input.open(),
    resize: () => game.scale.emit("resize"),
    texture: () => game.textures.emit("addtexture"),
    touch: () => window.dispatchEvent(new Event("pointerdown")),
  };
  for (const [name, change] of Object.entries(sources)) {
    change();
    vi.advanceTimersToNextFrame();
    expect(loop.running, name).toBe(true);
    input.ready(true);
    draw();
    expect(loop.running, name).toBe(false);
  }
  stop();
  window.dispatchEvent(new Event("pointerdown"));
  vi.advanceTimersToNextFrame();
  expect(loop.running).toBe(false);
});

it("leaves the loop BootScene sleeps for a newer save asleep", () => {
  const { draw, game, loop, scene } = fixture({ boot: RUNNING, start: SHUTDOWN });
  followFrameDemand(vi.fn(), game);
  draw();
  expect(loop.sleep).not.toHaveBeenCalled();
  loop.running = false;
  window.dispatchEvent(new Event("pointerdown"));
  vi.advanceTimersToNextFrame();
  expect(loop.wake).not.toHaveBeenCalled();
  loop.running = true;
  scene("boot").sys.settings.status = SHUTDOWN;
  scene("start").sys.settings.status = RUNNING;
  draw();
  expect(loop.running).toBe(false);
});
