import { EventEmitter } from "node:events";

import { pageToGame } from "@andornaut/game-kit/runtime/view/pagePoint";
import {
  MAX_RENDER_SCALE,
  renderFit,
  renderScale,
} from "@andornaut/game-kit/runtime/view/renderScale";
import { layoutViews } from "@andornaut/game-kit/test/layoutViews";
import type { Scene } from "phaser";
import { describe, expect, it, vi } from "vitest";

import { SCREEN } from "../data/screen.ts";
import type { Size } from "../data/types/index.ts";
import { deviceScale } from "../testing/renderScale.ts";
import { pressRoleAt } from "../testing/touchPress.ts";
import {
  areaPoint,
  gameArea,
  hudClearance,
  PAUSE_BUTTON,
  shifted,
  touchLayout,
} from "../ui/index.ts";
import {
  canvasRect,
  fitCanvasCamera,
  fitPlayCamera,
  playPoint,
  sceneFit,
  sceneViewShift,
} from "./playCamera.ts";

// A camera that records its viewport, origin and zoom as Phaser's does.
function camera() {
  const self = {
    height: 0,
    originX: 0.5,
    originY: 0.5,
    setOrigin(x: number, y: number) {
      return Object.assign(self, { originX: x, originY: y });
    },
    setScroll: vi.fn(),
    setViewport(x: number, y: number, width: number, height: number) {
      return Object.assign(self, { height, width, x, y });
    },
    setZoom(zoom: number) {
      return Object.assign(self, { zoom });
    },
    width: 0,
    x: 0,
    y: 0,
    zoom: 1,
  };
  return self;
}

function sceneAt(css: Size, devicePixelRatio: number) {
  const scale = Object.assign(
    new EventEmitter(),
    deviceScale(css, renderScale(MAX_RENDER_SCALE, devicePixelRatio)),
  );
  const main = camera();
  return { cameras: { main }, events: new EventEmitter(), scale } as unknown as Scene & {
    cameras: { main: ReturnType<typeof camera> };
    scale: EventEmitter & ReturnType<typeof deviceScale>;
  };
}

// The two layout views: the 720x360 base view at DPR 1 and the notched phone at DPR 3.
const [BASE, NOTCHED] = layoutViews("landscape", SCREEN);
const PHONE = NOTCHED.css;

describe("the scene's fit", () => {
  it.each([
    ["the base view", BASE.css, BASE.devicePixelRatio],
    ["the notched phone", NOTCHED.css, NOTCHED.devicePixelRatio],
  ])("in %s reads the kit's fit back from the scale manager", (_, css, dpr) => {
    const scene = sceneAt(css, dpr);
    const expected = renderFit(SCREEN, renderScale(MAX_RENDER_SCALE, dpr), css);
    const fit = sceneFit(scene);
    expect(fit.backing).toEqual(expected.backing);
    expect(fit.view).toEqual(expected.view);
    expect(fit.zoom).toBeCloseTo(expected.zoom, 12);
    expect(canvasRect(scene).height).toBeCloseTo(SCREEN.height, 9);
  });

  it("keeps the play and canvas cameras at the fit's zoom, origin top-left, across a refit", () => {
    const scene = sceneAt(BASE.css, BASE.devicePixelRatio);
    const canvas = camera();
    fitPlayCamera(scene);
    fitCanvasCamera(scene, canvas as never);
    Object.assign(scene.scale, deviceScale(PHONE, 2));
    scene.scale.emit("resize");
    const fit = sceneFit(scene);
    expect(scene.cameras.main).toMatchObject({
      ...gameArea(fit),
      originX: 0,
      originY: 0,
      zoom: fit.zoom,
    });
    expect(canvas).toMatchObject({ ...fit.backing, originX: 0, originY: 0, x: 0, y: 0 });
    expect(canvas.zoom).toBe(fit.zoom);
    expect(scene.cameras.main.setScroll).not.toHaveBeenCalled();
    expect(canvas.setScroll).not.toHaveBeenCalled();
  });

  it("stops resizing both cameras at shutdown and binds only the new camera on restart", () => {
    const scene = sceneAt(PHONE, NOTCHED.devicePixelRatio);
    const canvas = camera();
    fitPlayCamera(scene);
    fitCanvasCamera(scene, canvas as never);
    const initialZoom = scene.cameras.main.zoom;
    scene.events.emit("shutdown");

    Object.assign(scene.scale, deviceScale(BASE.css, 1));
    scene.scale.emit("resize");
    expect(scene.cameras.main.zoom).toBe(initialZoom);
    expect(canvas.zoom).toBe(initialZoom);

    const restarted = camera();
    fitPlayCamera(scene, restarted as never);
    expect(scene.scale.listenerCount("resize")).toBe(1);
    expect(restarted).toMatchObject(gameArea(sceneFit(scene)));
    Object.assign(scene.scale, deviceScale(PHONE, 2));
    scene.scale.emit("resize");
    const fit = sceneFit(scene);
    expect(restarted).toMatchObject({ ...gameArea(fit), zoom: fit.zoom });
    expect(scene.cameras.main.zoom).toBe(initialZoom);
    expect(canvas.zoom).toBe(initialZoom);
    expect(restarted.setScroll).not.toHaveBeenCalled();
  });
});

describe("pointer mapping at a fractional zoom", () => {
  // The notched phone at DPR 3: two device pixels per CSS pixel and 402 / 180 per base pixel.
  const scene = sceneAt(PHONE, NOTCHED.devicePixelRatio);
  fitPlayCamera(scene);
  const fit = sceneFit(scene);
  const shift = sceneViewShift(scene);
  const canvas = canvasRect(scene);
  const { buttons } = touchLayout(hudClearance(NOTCHED.insets, fit), {
    ...canvas,
    x: canvas.x - shift.x,
    y: canvas.y - shift.y,
  });

  it("round-trips a point in the view through the camera's device pixels", () => {
    const view = scene.cameras.main;
    for (const point of [PAUSE_BUTTON.at, buttons.jump.centre, { x: 719, y: 359 }]) {
      const pointer = { x: view.x + point.x * view.zoom, y: view.y + point.y * view.zoom };
      const back = playPoint(scene, pointer);
      expect(back.x).toBeCloseTo(point.x, 9);
      expect(back.y).toBeCloseTo(point.y, 9);
    }
  });

  // A page touch maps to the logical canvas (pageToGame over canvasRect), and back into the view
  // the game area (areaPoint) reads the control drawn there.
  it("reads Use and Jump under a page touch where the controls camera draws them", () => {
    const box = { ...PHONE, x: 30, y: 12 };
    const roles = (["jump", "use"] as const).map((control) => {
      const at = shifted(shift, buttons[control].centre);
      const client = { x: box.x + (at.x * fit.zoom) / fit.r, y: box.y + (at.y * fit.zoom) / fit.r };
      return pressRoleAt(buttons, areaPoint(fit, pageToGame(0, box, canvasRect(scene), client)));
    });
    expect(roles).toEqual(["jump", "use"]);
  });
});
