import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import { cutFrameSkin, type SkinFrame } from "@andornaut/game-kit/runtime/web/ui/dom/buttonSkin";
import {
  createImageCache,
  type ImageCache,
  type Reveal,
  revealWhenDecoded,
} from "@andornaut/game-kit/runtime/web/ui/dom/imageReady";
import {
  createFrameCuts,
  type FrameCuts,
} from "@andornaut/game-kit/runtime/web/ui/dom/sheetFrames";
import { followFrameInsets } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";
import { Core, type Game, Scale, type Scene } from "phaser";

import manifestJson from "../../public/art/manifest.json" with { type: "json" };
import type { ArtManifest } from "../assets/index.ts";
import {
  applySkin,
  createUiLayer,
  filledFrame,
  loadUiFonts,
  modalColour,
  requiredUiFonts,
  UI_FRAMES,
  type UiLayer,
} from "../ui/index.ts";
import { registerSceneForeground } from "./foreground.ts";
import { requestFrame } from "./frameRequest.ts";
import { sceneFit } from "./playCamera.ts";
import { palette } from "./scenePalette.ts";

// The game's HTML UI layer (src/ui/dom/layer.ts) in #game, over the canvas: kept on the play
// view through every refit, skinned from the loaded art once BootScene has it, and each scene's
// view mounted at the scene's place in the game's scene list.

const MANIFEST = manifestJson as ArtManifest;
const layers = new WeakMap<Game, UiLayer>();
const frameInsets = new WeakMap<Game, EdgeBox>();

// The game event each change of the frame's safe-area insets emits, after sceneFrameInsets reads
// the new ones.
const FRAME_INSETS_EVENT = "frameinsets";
const imageCaches = new WeakMap<Game, ImageCache>();
const preparedSkins = new WeakMap<Game, Promise<void>>();

function sceneImages(scene: Scene, document: Document): ImageCache {
  let cache = imageCaches.get(scene.game);
  if (cache === undefined) {
    cache = createImageCache(document);
    imageCaches.set(scene.game, cache);
  }
  return cache;
}
// Each game's cut art frames' blob: URLs, by art key, frame name and fill.
const frameCuts = new WeakMap<Game, FrameCuts>();

// An explicit caller skin slice takes precedence over the general artwork metadata.
function frameSlice(override: SkinFrame["slice"], art: string): NonNullable<SkinFrame["slice"]> {
  const slice = override ?? MANIFEST.sprites.find(({ key }) => key === art)?.slice;
  if (slice === undefined) {
    throw new Error(`No 9-slice edges for ${art}`);
  }
  return slice;
}

function paletteHex(colours: Readonly<Record<string, string>>, name: string): string {
  const colour = colours[name];
  if (colour === undefined) {
    throw new Error(`The palette has no ${name}`);
  }
  return colour;
}

// Mounts game's UI layer in host, the canvas's parent, and returns its removal.
export function mountDomUi(game: Game, host: HTMLElement): () => void {
  const edges = UI_FRAMES.flatMap(({ art, slice, whole }) => {
    if (whole) {
      return [];
    }
    const { bottom, left, right, top } = frameSlice(slice, art);
    return [bottom, left, right, top];
  });
  const layer = createUiLayer(edges, host.ownerDocument);
  host.append(layer.element);
  layers.set(game, layer);
  const fit = () => {
    const { canvas } = game;
    if (canvas?.parentElement === host) {
      layer.fit({ x: canvas.offsetLeft, y: canvas.offsetTop }, sceneFit(game));
    }
  };
  game.events.once(Core.Events.READY, fit);
  game.scale.on(Scale.Events.RESIZE, fit);
  const stopInsets = followInsets(game, host.ownerDocument);
  return () => {
    stopInsets();
    game.scale.off(Scale.Events.RESIZE, fit);
    frameInsets.delete(game);
    layers.delete(game);
    layer.dispose();
  };
}

// Keeps game's safe-area insets on the frame's own edges (the kit's turned-frame stylesheet's
// --inset-*, in CSS px) current. A document without that stylesheet has none.
function followInsets(game: Game, document: Document): () => void {
  try {
    return followFrameInsets(document, (insets) => {
      frameInsets.set(game, insets);
      game.events.emit(FRAME_INSETS_EVENT);
      requestFrame(game);
    });
  } catch (error) {
    console.warn("The frame's safe-area insets are unavailable", error);
    return () => {};
  }
}

// scene's game's UI layer. Every scene needs it: the game mounts it before its scenes start.
export function sceneDomUi(scene: Pick<Scene, "game">): UiLayer {
  const layer = layers.get(scene.game);
  if (layer === undefined) {
    throw new Error("The game has no HTML UI layer");
  }
  return layer;
}

// The safe-area insets on the frame's own edges, in CSS px, that scene's HUD and edge controls
// clear (src/ui/layout/playView.ts hudClearance).
export function sceneFrameInsets(scene: Pick<Scene, "game">): EdgeBox {
  return frameInsets.get(scene.game) ?? NO_INSETS;
}

// Calls listener on each resize of scene's canvas and each change of the frame's safe-area insets,
// until scene shuts down.
export function followSceneLayout(scene: Scene, listener: () => void): void {
  scene.scale.on(Scale.Events.RESIZE, listener);
  scene.game.events.on(FRAME_INSETS_EVENT, listener);
  scene.events.once("shutdown", () => {
    scene.scale.off(Scale.Events.RESIZE, listener);
    scene.game.events.off(FRAME_INSETS_EVENT, listener);
  });
}

// Loads the UI fonts and cuts art's frames into the UI layer, once the scene's loader has the
// art. Both runtime font weights and the shared skin are required before game entry.
// Successful skin work is retained when a failed font is retried.
export async function prepareDomUi(
  scene: Scene,
  { optional = false }: { readonly optional?: boolean } = {},
): Promise<void> {
  const layer = sceneDomUi(scene);
  const document = layer.element.ownerDocument;
  const fonts = optional ? undefined : requiredUiFonts(document);
  const skin = async () => {
    const frames = UI_FRAMES.map(({ art, name, slice, tag, whole }): SkinFrame => {
      const frameName =
        tag === undefined
          ? undefined
          : sheetTags(scene.cache.json.get(art) as AsepriteSheet).get(tag)?.[0]?.frame;
      if (tag !== undefined && frameName === undefined) {
        throw new Error(`No ${tag} frame for ${art}`);
      }
      const frame = scene.textures.getFrame(art, frameName);
      return {
        name,
        rect: { height: frame.cutHeight, width: frame.cutWidth, x: frame.cutX, y: frame.cutY },
        ...(whole === undefined && { slice: frameSlice(slice, art) }),
        source: frame.source.image as CanvasImageSource,
      };
    });
    const { dimmed, urls } = await applySkin(document, palette(scene), frames, layer.element);
    await sceneImages(scene, document).decoded(urls);
    layer.setDimmedSkin(dimmed);
  };
  let prepared = preparedSkins.get(scene.game);
  if (prepared === undefined) {
    prepared = skin().catch((error: unknown) => {
      preparedSkins.delete(scene.game);
      throw error;
    });
    preparedSkins.set(scene.game, prepared);
  }
  const settled = await Promise.allSettled([
    prepared,
    ...(fonts === undefined
      ? [Promise.resolve().then(() => loadUiFonts(document.fonts))]
      : fonts.map((resource) => Promise.resolve().then(() => resource.retry()))),
  ]);
  const failed = settled.find((result) => result.status === "rejected");
  if (failed?.status === "rejected") {
    if (!optional) {
      throw failed.reason;
    }
    console.warn("The recovery UI failed to load", failed.reason);
  }
}

// Mounts view in scene's UI layer at the scene's place in the game's scene list, until the
// scene shuts down, then disposes owner (the view's fits and frames). Returns its removal.
export function mountSceneView(
  scene: Scene,
  view: HTMLElement,
  owner?: { dispose(): void },
): () => void {
  view.dataset.menuScene = scene.scene.key;
  const unmount = sceneDomUi(scene).mount(scene.game.scene.getIndex(scene.sys.settings.key), view);
  const stopInput = registerSceneForeground(scene, view);
  const dispose = () => {
    stopInput();
    unmount();
    owner?.dispose();
  };
  scene.events.once("shutdown", dispose);
  return dispose;
}

// Call before mountSceneView. The view stays hidden by its readiness attribute until revealed
// resolves true, once its fonts and images are ready; the caller then enables its DOM input
// once. A cancelled view stays hidden. Inert and hidden remain owned by the modal layer and
// scene controller. Shutdown cancels a pending reveal before it can enable stale input.
export function revealSceneView(
  scene: Scene,
  view: HTMLElement,
  urls: readonly string[] | Promise<readonly string[]>,
): Reveal {
  const pending = "data-ui-unready";
  view.setAttribute(pending, "");
  let cancelled = false;
  const ready = Promise.all([loadUiFonts(view.ownerDocument.fonts), urls]).then(([, urls]) => urls);
  const reveal = revealWhenDecoded(sceneImages(scene, view.ownerDocument), ready, view);
  const cancel = () => {
    cancelled = true;
    view.setAttribute(pending, "");
    reveal.cancel();
    scene.events.off("shutdown", cancel);
  };
  scene.events.once("shutdown", cancel);
  return {
    cancel,
    revealed: reveal.revealed.then((shown) => {
      if (!shown || cancelled) {
        cancel();
        return false;
      }
      view.removeAttribute(pending);
      return true;
    }),
  };
}

// A blob: URL of art's frameName (its sheet's first where none) for an <img>, cut once per game
// (the kit's createFrameCuts) from the image the scene's loader has, filled with the palette
// colour fill where it is opaque (as a fill tint draws it) where one is given. Its dimmed cut (the
// kit's cutFrameSkin), through the canvas dim's palette ramp, is registered with the UI layer,
// which shows it while a modal covers the image. A failed cut is tried again on the next call.
export function artFrameUrl(
  scene: Scene,
  art: string,
  frameName?: number | string,
  fill?: string,
): Promise<string> {
  const cuts = frameCuts.get(scene.game) ?? createFrameCuts();
  frameCuts.set(scene.game, cuts);
  return cuts.get(`${art}:${String(frameName ?? "")}:${fill ?? ""}`, async () => {
    const frame = scene.textures.getFrame(art, frameName);
    const rect = { height: frame.cutHeight, width: frame.cutWidth, x: frame.cutX, y: frame.cutY };
    const source = frame.source.image as CanvasImageSource;
    const lit =
      fill === undefined
        ? { rect, source }
        : {
            rect: { ...rect, x: 0, y: 0 },
            source: filledFrame(document, source, rect, paletteHex(palette(scene).colours, fill)),
          };
    const skin = await cutFrameSkin(document, { dim: modalColour(palette(scene)) }, [
      { ...lit, name: art },
    ]);
    const [cut, dimmed] = skin.urls as readonly [string, string];
    sceneDomUi(scene).dimImage(cut, dimmed);
    sceneImages(scene, document).retain([cut, dimmed]);
    return cut;
  });
}
