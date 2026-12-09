import { removeItem } from "@andornaut/game-kit/runtime/arrays";
import { mountModalBackdrop } from "@andornaut/game-kit/runtime/view/phaser/modalBackdrop";
import { canvasSize, renderFit } from "@andornaut/game-kit/runtime/view/renderScale";
import { Core, type GameObjects, type Scene, Scenes } from "phaser";

import { SCREEN } from "../data/screen.ts";
import { areaShift, modalColour } from "../ui/index.ts";
import { modalInput } from "./modalInput.ts";
import { canvasRect, fitCanvasCamera, sceneFit } from "./playCamera.ts";
import { palette, paletteColour } from "./scenePalette.ts";

// Capture only the underlying scenes, and draw the owned backdrop before the card cameras.
export function showModalBackdrop(
  scene: Scene,
  alreadyDimmed = false,
): { destroy(): void; ready: Promise<void>; setVisible(visible: boolean): void } {
  const input = modalInput(scene);
  input.open();
  input.ready(false);
  const cameras = scene.cameras.cameras.map((camera) => ({ camera, visible: camera.visible }));
  const backdropCamera = scene.cameras.add();
  fitCanvasCamera(scene, backdropCamera);
  backdropCamera.ignore(scene.children.list);
  const list = scene.cameras.cameras;
  removeItem(backdropCamera, list);
  list.unshift(backdropCamera);
  cameras.forEach(({ camera }) => camera.setVisible(false));
  backdropCamera.setVisible(false);
  let disposed = false;
  let settleReady = () => {};
  const ready = new Promise<void>((resolve) => {
    settleReady = resolve;
  });
  const painted = () => {
    if (!disposed) {
      input.ready(true);
    }
    settleReady();
  };
  let image: GameObjects.Image | GameObjects.Rectangle | undefined;
  // A fallback fill covers the whole canvas. A captured image is the whole backing at capture,
  // in device pixels, so it keeps that canvas's size in base pixels and moves with the game area
  // (areaShift): its frozen game area stays over the live one, unstretched, when a refit changes the
  // canvas's shape.
  const fit = () => {
    if (image?.type !== "Image") {
      const { height, width } = canvasRect(scene);
      image?.setPosition(0, 0).setDisplaySize(width, height);
      return;
    }
    const captured = renderFit(SCREEN, 1, { height: image.height, width: image.width });
    const { height, width } = canvasSize(captured);
    const from = areaShift(captured);
    const to = areaShift(sceneFit(scene));
    image.setPosition(to.x - from.x, to.y - from.y).setDisplaySize(width, height);
  };
  const toBackdrop = (object: GameObjects.GameObject) => {
    cameras.forEach(({ camera }) => camera.ignore(object));
    image = object as GameObjects.Image | GameObjects.Rectangle;
    fit();
  };
  scene.events.on(Scenes.Events.ADDED_TO_SCENE, toBackdrop);
  const context = {
    depth: -100,
    fallbackColour: paletteColour(scene, "ink"),
    remap: alreadyDimmed ? (colour: number) => colour : modalColour(palette(scene)),
    scene,
  };
  // The capture reads the whole backing, in device pixels; the backdrop draws over the whole
  // canvas, in base pixels (fit).
  const { height, width } = scene.scale.gameSize;
  const backing = { height, width, x: 0, y: 0 };
  const backdrop = mountModalBackdrop(context, backing);
  const toContent = (object: GameObjects.GameObject) => backdropCamera.ignore(object);
  const destroy = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    scene.game.events.off(Core.Events.POST_RENDER, painted);
    settleReady();
    scene.events.off(Scenes.Events.ADDED_TO_SCENE, toBackdrop);
    scene.events.off(Scenes.Events.ADDED_TO_SCENE, toContent);
    scene.scale.off("resize", fit);
    backdrop.destroy();
    scene.cameras.remove(backdropCamera);
  };
  scene.events.once("shutdown", destroy);
  scene.scale.on("resize", fit);
  // Capture completion creates the image after a rendered frame. The next game postrender
  // proves that its camera has drawn before DOM consumers reveal the card or accept input.
  void backdrop.ready.then(() => {
    scene.events.off(Scenes.Events.ADDED_TO_SCENE, toBackdrop);
    if (!disposed) {
      cameras.forEach(({ camera, visible }) => camera.setVisible(visible));
      backdropCamera.setVisible(true);
      scene.events.on(Scenes.Events.ADDED_TO_SCENE, toContent);
      scene.game.events.once(Core.Events.POST_RENDER, painted);
    }
  });
  return { destroy, ready, setVisible: (visible) => backdropCamera.setVisible(visible) };
}
