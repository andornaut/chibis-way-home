// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import { NOTCHED_PHONE } from "@andornaut/game-kit/test/layoutViews";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import jumpSheet from "../../public/art/sprites/ui-touch-jump.json" with { type: "json" };
import useSheet from "../../public/art/sprites/ui-touch-use.json" with { type: "json" };
import { TOUCH } from "../data/touch.ts";
import type { Point } from "../data/types/index.ts";
import {
  type HeldTouch,
  hudClearance,
  setTouchSettingShown,
  shifted,
  STAGE_PROGRESS_RECT,
  type StageProgressView,
  type TouchControlsState,
  type TouchControlsView,
  touchIntent,
  touchLayout,
} from "../ui/index.ts";

vi.mock("phaser", () => ({
  Core: { Events: { PRE_RENDER: "prerender" } },
  Input: {},
  Scale: {},
  Scene: class {
    readonly events = new EventEmitter();
    readonly game = { canvas: document.createElement("canvas"), events: new EventEmitter() };
    // The notched phone's 874x402 canvas at two device pixels per CSS pixel.
    readonly scale = { gameSize: { height: 804, width: 1748 }, zoom: 0.5 };
    readonly scene = { isActive: () => true, isVisible: vi.fn(() => true) };
  },
  Scenes: {},
}));
vi.mock("../ui/input/frameTurn.ts", () => ({ frameTurn: () => ({ turn: () => 0 }) }));
vi.mock("./scenePalette.ts", () => ({
  paletteColour: (_scene: unknown, name: "cream" | "ink" | "white") =>
    ({ cream: 1, ink: 0, white: 2 })[name],
}));
vi.mock("./domUi.ts", async () => {
  const { NOTCHED_PHONE } = await import("@andornaut/game-kit/test/layoutViews");
  return {
    followSceneLayout: vi.fn(),
    mountSceneView: (scene: { events: EventEmitter }, root: HTMLElement) => {
      document.body.append(root);
      scene.events.once("shutdown", () => root.remove());
    },
    sceneDomUi: () => ({ element: document.body }),
    sceneFrameInsets: () => NOTCHED_PHONE.landscape.insets,
  };
});
vi.mock("./modalInput.ts", () => ({ modalInput: () => ({ accepts: () => true }) }));

import { canvasRect, sceneFit, sceneViewShift } from "./playCamera.ts";
import { ZoneScene } from "./ZoneScene.ts";

interface HudHarness extends Omit<ZoneScene, "showTouchControls"> {
  actionButtonsShown: boolean;
  backdrop: boolean;
  heldTouches: Map<number, HeldTouch>;
  hud: { readonly progress: StageProgressView; readonly touch: TouchControlsView } | undefined;
  loading: boolean;
  preview: object | undefined;
  touchVisuals: TouchControlsState["controls"];
  zone: { death?: object };
  createHud(): void;
  drawControls(nowMs: number, touches: readonly HeldTouch[]): void;
  drawMoveHint(touches: readonly HeldTouch[]): void;
  drawProgress(): void;
  placeControls(): void;
  showTouchControls(settings: { actionButtons: boolean; moveControls: boolean }): void;
  watchTouches(): void;
}

const scenes: HudHarness[] = [];
function fixture(): HudHarness {
  const scene = Object.assign(new ZoneScene(), {
    cache: { json: { get: (key: string) => (key === "ui-touch-jump" ? jumpSheet : useSheet) } },
    dialogueOpen: () => false,
    loading: false,
    progressFraction: () => 0.25,
    zone: {},
  }) as unknown as HudHarness;
  scenes.push(scene);
  return scene;
}

beforeEach(() => {
  document.body.replaceChildren();
  vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
  setTouchSettingShown("actionButtons", true);
  setTouchSettingShown("moveControls", true);
});
afterEach(() => {
  scenes.splice(0).forEach((scene) => scene.events.emit("shutdown"));
  vi.restoreAllMocks();
});

it("passes shifted action centres, floating canvas centres and game-area progress exactly once", () => {
  const scene = fixture();
  scene.createHud();
  scene.placeControls();
  const fit = sceneFit(scene);
  const shift = sceneViewShift(scene);
  expect(shift.x).toBeGreaterThan(0);
  const clearance = hudClearance(NOTCHED_PHONE.landscape.insets, fit);
  expect(scene.touchVisuals.jump.centre).toEqual(
    shifted(shift, touchLayout(clearance).buttons.jump.centre),
  );
  const mover: HeldTouch = { role: "move", startX: 1, startY: 250, x: 100 };
  scene.drawMoveHint([mover]);
  expect(scene.touchVisuals.move.centre).toEqual({ x: 1, y: 250 });
  expect(scene.touchVisuals.move.pose).toBe("held-right");
  expect(scene.hud!.touch.root.style.getPropertyValue("--touch-canvas-width")).toBe(
    String(canvasRect(scene).width),
  );
  const rect = STAGE_PROGRESS_RECT;
  expect(scene.hud!.progress.element!.style.left).toBe(`${rect.x}px`);
  expect(scene.hud!.progress.element!.style.top).toBe(`${rect.y}px`);
  expect(scene.hud!.progress.element!.getAttribute("aria-valuenow")).toBe("0.25");
});

it("keeps the existing press clock through the expanded frame, press tail, hold and release", () => {
  const scene = fixture();
  scene.createHud();
  const held: HeldTouch[] = [{ role: "jump", startX: 0, startY: 0, x: 0 }];
  const press = sheetTags(jumpSheet as AsepriteSheet).get("press")!;
  const first = press[0]!.duration;
  const total = press.reduce((sum, frame) => sum + frame.duration, 0);
  scene.drawControls(10, held);
  expect(scene.touchVisuals.jump).toMatchObject({ expanded: true, pose: "press", shown: true });
  scene.drawControls(10 + first, held);
  expect(scene.touchVisuals.jump).toMatchObject({ expanded: false, pose: "press" });
  scene.drawControls(10 + total, held);
  expect(scene.touchVisuals.jump.pose).toBe("held");
  scene.drawControls(10 + total + 1, []);
  expect(scene.touchVisuals.jump).toMatchObject({ expanded: false, pose: "rest" });
});

it("updates paused settings immediately while hidden touch drawings retain the same input roles", () => {
  const scene = fixture();
  scene.createHud();
  scene.watchTouches();
  setTouchSettingShown("actionButtons", false);
  setTouchSettingShown("moveControls", false);
  scene.showTouchControls({ actionButtons: false, moveControls: false });
  expect(scene.actionButtonsShown).toBe(false);
  expect(Object.values(scene.touchVisuals).every(({ shown }) => !shown)).toBe(true);
  const css = NOTCHED_PHONE.landscape.css;
  vi.spyOn(scene.game.canvas, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, css.width, css.height),
  );
  const canvas = canvasRect(scene);
  const at: Point = scene.touchVisuals.jump.centre;
  const send = (type: string) => {
    scene.game.canvas.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        clientX: (at.x * css.width) / canvas.width,
        clientY: (at.y * css.height) / canvas.height,
        pointerId: 1,
        pointerType: "touch",
      }),
    );
  };
  document.body.append(scene.game.canvas);
  send("pointerdown");
  expect(touchIntent(TOUCH, [...scene.heldTouches.values()]).jump).toBe(true);
  send("pointerup");
  expect(scene.heldTouches.size).toBe(0);
});

it("tracks Room hiding, loading and death without a world update, then removes its global listener", () => {
  const scene = fixture();
  scene.createHud();
  scene.placeControls();
  const { progress, touch } = scene.hud!;
  vi.mocked(scene.scene.isVisible).mockReturnValue(false);
  scene.game.events.emit("prerender");
  expect(touch.root.hidden).toBe(true);
  expect(progress.root.hidden).toBe(true);
  vi.mocked(scene.scene.isVisible).mockReturnValue(true);
  scene.loading = true;
  scene.game.events.emit("prerender");
  expect(progress.root.hidden).toBe(true);
  scene.loading = false;
  scene.zone.death = {};
  scene.showTouchControls({ actionButtons: true, moveControls: true });
  scene.game.events.emit("prerender");
  expect(progress.root.hidden).toBe(false);
  expect(touch.root.hidden).toBe(false);
  expect(Object.values(scene.touchVisuals).every(({ shown }) => !shown)).toBe(true);
  scene.events.emit("shutdown");
  expect(scene.game.events.listenerCount("prerender")).toBe(0);
  expect(touch.root.isConnected).toBe(false);
  expect(progress.root.isConnected).toBe(false);
});

it("does not mount a HUD for a stage preview or the title backdrop", () => {
  const preview = fixture();
  preview.preview = {};
  preview.createHud();
  const backdrop = fixture();
  backdrop.backdrop = true;
  backdrop.createHud();
  expect(document.querySelector(".touch-controls-scene, .stage-progress-scene")).toBeNull();
});

it("publishes actual frozen preview camera and steps only after rendering, then clears on shutdown", () => {
  const camera = {
    height: 360,
    scrollX: 0,
    scrollY: 0,
    setScroll(x: number, y: number) {
      this.scrollX = x;
      this.scrollY = y;
    },
    width: 720,
    x: 0,
    y: 0,
    zoom: 1,
  };
  const scene = Object.assign(fixture(), {
    bird: { anims: { isPlaying: false, stop: vi.fn() } },
    cameras: { main: camera },
    // The game's own camera at his start, which the requested scroll then replaces.
    drawBird: () => camera.setScroll(40, 300),
    drawObjects: vi.fn(),
    input: { enabled: true },
    layout: { areas: { main: { height: 720, width: 2000 } } },
    objects: { freezePreviewAnimations: vi.fn() },
    sys: { pause: vi.fn() },
    zone: { area: "main", steps: 0 },
  });
  const capture = scene as unknown as {
    freezePreview(preview: {
      assemblySeed: number;
      key: string;
      motionSeed: number;
      scroll: Point;
    }): void;
  };
  capture.freezePreview({
    assemblySeed: 1,
    key: "street",
    motionSeed: 42,
    scroll: { x: 1800, y: 500 },
  });
  expect(scene.input.enabled).toBe(false);
  expect(scene.game.canvas.dataset.stagePreviewReady).toBeUndefined();
  scene.events.emit("create");
  expect(scene.sys.pause).toHaveBeenCalledOnce();
  scene.game.events.emit("postrender");
  expect(scene.game.canvas.dataset.stagePreviewReady).toBe("true");
  expect(JSON.parse(scene.game.canvas.dataset.stagePreviewMetadata!)).toEqual({
    area: "main",
    areaSize: { height: 720, width: 2000 },
    assemblySeed: 1,
    camera: { height: 360, width: 720, x: 0, y: 0, zoom: 1 },
    inputEnabled: false,
    motionSeed: 42,
    scroll: { x: 1280, y: 360 },
    stage: "street",
    startScroll: { x: 40, y: 300 },
    steps: 0,
  });
  scene.events.emit("shutdown");
  expect(scene.game.canvas.dataset.stagePreviewMetadata).toBeUndefined();
  expect(scene.game.canvas.dataset.stagePreviewReady).toBeUndefined();
  expect(scene.game.events.listenerCount("postrender")).toBe(0);
});
