// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { NOTCHED_PHONE } from "@andornaut/game-kit/runtime/web/view/layoutViews";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Point } from "../data/types/index.ts";
import {
  type HeldTouch,
  hudClearance,
  setTouchSettingShown,
  STAGE_PROGRESS_RECT,
  touchLayout,
} from "../ui/index.ts";
import { MOUSE_KEYS } from "../ui/input/mouseActions.ts";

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
  const { NOTCHED_PHONE } = await import("@andornaut/game-kit/runtime/web/view/layoutViews");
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
import type { MountedZoneHud } from "./zoneHud.ts";
import { ZoneScene } from "./ZoneScene.ts";

interface HudHarness extends Omit<ZoneScene, "showTouchControls"> {
  actionButtonsShown: boolean;
  backdrop: boolean;
  heldTouches: Map<number, HeldTouch>;
  hud: MountedZoneHud | undefined;
  loading: boolean;
  preview: object | undefined;
  zone: { death?: object };
  createHud(): void;
  drawMoveHint(touches: readonly HeldTouch[]): void;
  drawProgress(): void;
  placeControls(): void;
  showTouchControls(settings: { actionButtons: boolean; moveControls: boolean }): void;
  heldMouse: Set<string>;
  touchButtonsHeld(): { jump: boolean; use: boolean };
  watchMouse(): void;
  watchTouches(): void;
}

const scenes: HudHarness[] = [];
function fixture(): HudHarness {
  const scene = Object.assign(new ZoneScene(), {
    dialogueOpen: () => false,
    loading: false,
    progressFraction: () => 0.25,
    zone: {},
  }) as unknown as HudHarness;
  scenes.push(scene);
  return scene;
}

// Whether the primary pointer is coarse, and whether any is. The kit keeps the first query list
// it reads for the page, so each list reads these.
const pointers = { any: true, primary: true };
beforeEach(() => {
  document.body.replaceChildren();
  Object.assign(pointers, { any: true, primary: true });
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        get matches() {
          return query === "(pointer: coarse)" ? pointers.primary : pointers.any;
        },
      }) as MediaQueryList,
  );
  setTouchSettingShown("actionButtons", true);
  setTouchSettingShown("moveControls", true);
});
afterEach(() => {
  scenes.splice(0).forEach((scene) => scene.events.emit("shutdown"));
  vi.restoreAllMocks();
});

// A press on a touch button's disc.
const pressDisc = (type: string, element: HTMLElement) =>
  element.dispatchEvent(
    new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType: "touch" }),
  );

it("passes shifted action faces, floating canvas centres and game-area progress exactly once", () => {
  const scene = fixture();
  scene.createHud();
  scene.placeControls();
  const fit = sceneFit(scene);
  const shift = sceneViewShift(scene);
  expect(shift.x).toBeGreaterThan(0);
  const clearance = hudClearance(NOTCHED_PHONE.landscape.insets, fit);
  const canvas = canvasRect(scene);
  const { jump } = touchLayout(clearance, { ...canvas, x: -shift.x, y: -shift.y }).buttons;
  scene.showTouchControls({ actionButtons: true, moveControls: true });
  const disc = scene.hud!.view.touch.discs.jump.element;
  expect(Number(disc.style.getPropertyValue("--touch-control-x"))).toBe(jump.art.x + shift.x);
  expect(Number(disc.style.getPropertyValue("--touch-control-y"))).toBe(jump.art.y + shift.y);
  // Jump's press area reaches the canvas's bottom-right corner.
  expect(Number(disc.style.getPropertyValue("--ui-hud-disc-hit-right"))).toBe(
    canvas.width - (jump.art.x + shift.x + jump.art.width),
  );
  expect(Number(disc.style.getPropertyValue("--ui-hud-disc-hit-bottom"))).toBe(
    canvas.height - (jump.art.y + shift.y + jump.art.height),
  );
  const mover: HeldTouch = { startX: 1, startY: 250, x: 100 };
  scene.drawMoveHint([mover]);
  expect(scene.hud!.controls.move.centre).toEqual({ x: 1, y: 250 });
  expect(scene.hud!.controls.move.pose).toBe("held-right");
  expect(scene.hud!.view.touch.root.style.getPropertyValue("--touch-canvas-width")).toBe(
    String(canvasRect(scene).width),
  );
  const rect = STAGE_PROGRESS_RECT;
  expect(scene.hud!.view.progress.element!.style.left).toBe(`${rect.x}px`);
  expect(scene.hud!.view.progress.element!.style.top).toBe(`${rect.y}px`);
  expect(scene.hud!.view.progress.element!.getAttribute("aria-valuenow")).toBe("0.25");
});

it("places Jump and Use for the refitted canvas after the HUD mounts", () => {
  const scene = fixture();
  scene.createHud();
  const expected = () => {
    const shift = sceneViewShift(scene);
    const canvas = canvasRect(scene);
    return touchLayout(hudClearance(NOTCHED_PHONE.landscape.insets, sceneFit(scene)), {
      ...canvas,
      x: canvas.x - shift.x,
      y: canvas.y - shift.y,
    }).buttons;
  };
  const mounted = expected();
  expect(scene.hud!.buttons.layout).toEqual(mounted);
  Object.assign(scene.scale.gameSize, { height: 720, width: 1280 });
  scene.placeControls();
  expect(expected()).not.toEqual(mounted);
  expect(scene.hud!.buttons.layout).toEqual(expected());
});

it("hides the move hint while play is covered", () => {
  const scene = fixture();
  scene.createHud();
  scene.drawMoveHint([]);
  expect(scene.hud!.controls.move.shown).toBe(true);
  scene.zone.death = {};
  scene.drawMoveHint([]);
  expect(Object.values(scene.hud!.controls).every(({ shown }) => !shown)).toBe(true);
});

it("keeps the skill HUD while a bark shows, and hides it while play is covered", () => {
  const scene = fixture();
  Object.assign(scene.scene, { get: () => ({ idle: () => false }) });
  Object.assign(scene, { movementTuning: () => ({}) });
  expect(scene.skillState()?.shown).toBe(true);
  scene.zone.death = {};
  expect(scene.skillState()?.shown).toBe(false);
});

it("holds Jump and Use while a touch holds their disc, pressed until it lifts", () => {
  const scene = fixture();
  scene.createHud();
  scene.showTouchControls({ actionButtons: true, moveControls: true });
  const { jump, use } = scene.hud!.view.touch.discs;
  pressDisc("pointerdown", jump.element);
  expect(scene.touchButtonsHeld()).toEqual({ jump: true, use: false });
  expect(jump.element.hasAttribute("data-ui-pressed")).toBe(true);
  pressDisc("pointerup", jump.element);
  expect(scene.touchButtonsHeld()).toEqual({ jump: false, use: false });
  expect(jump.element.hasAttribute("data-ui-pressed")).toBe(false);
  pressDisc("pointerdown", use.element);
  expect(scene.touchButtonsHeld()).toEqual({ jump: false, use: true });
  scene.zone.death = {};
  pressDisc("pointerup", use.element);
  pressDisc("pointerdown", use.element);
  expect(scene.touchButtonsHeld().use).toBe(false);
});

it("updates paused settings immediately while hidden Jump and Use still press", () => {
  const scene = fixture();
  scene.createHud();
  scene.watchTouches();
  setTouchSettingShown("actionButtons", false);
  setTouchSettingShown("moveControls", false);
  scene.showTouchControls({ actionButtons: false, moveControls: false });
  expect(Object.values(scene.hud!.controls).every(({ shown }) => !shown)).toBe(true);
  expect(scene.hud!.buttons).toMatchObject({ pressable: true, shown: false });
  const { jump } = scene.hud!.view.touch.discs;
  expect(jump.element.hidden).toBe(false);
  expect(jump.element.hasAttribute("data-touch-unshown")).toBe(true);
  pressDisc("pointerdown", jump.element);
  expect(scene.touchButtonsHeld().jump).toBe(true);
  expect(scene.heldTouches.size).toBe(0);
  pressDisc("pointerup", jump.element);
  expect(scene.touchButtonsHeld().jump).toBe(false);
});

it("lets a touch hold unshown Jump and Use beside a fine primary pointer, a mouse the playfield", () => {
  pointers.primary = false;
  const scene = fixture();
  scene.createHud();
  scene.watchTouches();
  scene.watchMouse();
  scene.showTouchControls({ actionButtons: true, moveControls: true });
  expect(scene.hud!.buttons).toMatchObject({ pressable: true, shown: false });
  expect(Object.values(scene.hud!.controls).every(({ shown }) => !shown)).toBe(true);
  const { jump, use } = scene.hud!.view.touch.discs;
  expect(jump.element.hidden).toBe(false);
  expect(jump.element.hasAttribute("data-touch-unshown")).toBe(true);
  pressDisc("pointerdown", jump.element);
  expect(scene.touchButtonsHeld().jump).toBe(true);
  expect(scene.heldTouches.size).toBe(0);
  pressDisc("pointerup", jump.element);
  const mouse = { bubbles: true, button: 2, pointerId: 2 };
  use.element.dispatchEvent(new PointerEvent("pointerdown", { ...mouse, pointerType: "mouse" }));
  use.element.dispatchEvent(new MouseEvent("mousedown", mouse));
  expect(scene.touchButtonsHeld()).toEqual({ jump: false, use: false });
  expect([...scene.heldMouse]).toEqual([MOUSE_KEYS.use]);
});

it("keeps Jump and Use unpressable without a touch screen", () => {
  Object.assign(pointers, { any: false, primary: false });
  const scene = fixture();
  scene.createHud();
  scene.showTouchControls({ actionButtons: true, moveControls: true });
  expect(scene.hud!.buttons).toMatchObject({ pressable: false, shown: false });
  expect(scene.hud!.view.touch.discs.jump.element.hidden).toBe(true);
});

it("tracks Room hiding, loading and death without a world update, then removes its global listener", () => {
  const scene = fixture();
  scene.createHud();
  scene.placeControls();
  const { progress, touch } = scene.hud!.view;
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
  expect(Object.values(scene.hud!.controls).every(({ shown }) => !shown)).toBe(true);
  expect(scene.hud!.buttons.shown).toBe(false);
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
