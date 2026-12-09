import { bindCameraViewport } from "@andornaut/game-kit/runtime/view/phaser/cameraFit";
import {
  canvasSize,
  readCameraFit,
  type RenderFit,
} from "@andornaut/game-kit/runtime/view/renderScale";
import type { Cameras, Input, Scene } from "phaser";

import { SCREEN } from "../data/screen.ts";
import type { Point, Rect } from "../data/types/index.ts";
import { areaShift, gameArea } from "../ui/index.ts";

// The canvas's fit, from the scale manager: its backing is the game size, in device pixels, and
// its zoom is 1 / r (followFrameTurn's deviceResolution), so the canvas's CSS size is the game
// size times that zoom.
export function sceneFit(scene: Pick<Scene, "scale">): RenderFit {
  return readCameraFit(SCREEN, scene.scale);
}

// The whole canvas, in base pixels.
export function canvasRect(scene: Pick<Scene, "scale">): Rect {
  return { ...canvasSize(sceneFit(scene)), x: 0, y: 0 };
}

// How far the controls placed in the game area's coordinates move to sit in scene's canvas
// (areaShift), in base pixels.
export function sceneViewShift(scene: Pick<Scene, "scale">): Point {
  return areaShift(sceneFit(scene));
}

// Keeps camera's viewport at rectOf the canvas's fit, in device pixels, at the fit's zoom with
// its origin at the top-left, so scrollX and scrollY are the view's top-left in base pixels, now
// and on every resize, until scene shuts down. It reads the scale manager rather than the resize
// event's size, since one refit fires several.
function keepViewport(
  scene: Scene,
  camera: Cameras.Scene2D.Camera,
  rectOf: (fit: RenderFit) => Rect,
): void {
  bindCameraViewport({ camera, fit: (scale) => readCameraFit(SCREEN, scale), scene }, (fit) => ({
    viewport: rectOf(fit),
  }));
}

// Keeps camera (scene's main camera by default) on the game area in the canvas (gameArea).
export function fitPlayCamera(scene: Scene, camera = scene.cameras.main): void {
  keepViewport(scene, camera, gameArea);
}

// Keeps camera on the whole canvas, for controls anchored to its corners.
export function fitCanvasCamera(scene: Scene, camera: Cameras.Scene2D.Camera): void {
  keepViewport(scene, camera, ({ backing }) => ({ ...backing, x: 0, y: 0 }));
}

// A pointer's point, in base pixels, in camera's view (scene's main camera by default), for a
// camera that fitPlayCamera or fitCanvasCamera keeps and that never scrolls.
export function playPoint(
  scene: Scene,
  pointer: Pick<Input.Pointer, "x" | "y">,
  camera: Pick<Cameras.Scene2D.Camera, "x" | "y" | "zoom"> = scene.cameras.main,
): Point {
  return { x: (pointer.x - camera.x) / camera.zoom, y: (pointer.y - camera.y) / camera.zoom };
}
