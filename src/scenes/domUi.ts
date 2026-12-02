import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import {
  createImageCache,
  type ImageCache,
  type Reveal,
  revealWhenDecoded,
} from "@andornaut/game-kit/runtime/web/ui/dom/imageReady";
import { cutFrame } from "@andornaut/game-kit/runtime/web/ui/dom/sheetFrames";
import { Core, type Game, Scale, type Scene } from "phaser";

import manifestJson from "../../public/art/manifest.json" with { type: "json" };
import type { ArtManifest } from "../assets/index.ts";
import {
  applySkin,
  createUiLayer,
  filledFrame,
  loadUiFonts,
  modalColour,
  type PressedStrip,
  pressedStripCanvas,
  remappedFrame,
  requiredUiFonts,
  type SkinFrame,
  UI_FRAMES,
  type UiLayer,
} from "../ui/index.ts";
import { registerSceneForeground } from "./foreground.ts";
import { sceneFit } from "./playCamera.ts";
import { palette } from "./scenePalette.ts";

// The game's HTML UI layer (src/ui/dom/layer.ts) in #game, over the canvas: kept on the play
// view through every refit, skinned from the loaded art once BootScene has it, and each scene's
// view mounted at the scene's place in the game's scene list.

const MANIFEST = manifestJson as ArtManifest;
const layers = new WeakMap<Game, UiLayer>();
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
// Each game's cut art frames' blob: URLs, by art key and frame name.
const frameUrls = new WeakMap<Game, Map<string, Promise<string>>>();
// Each game's cut pressed strips, by art key and tags.
const stripUrls = new WeakMap<Game, Map<string, Promise<PressedStrip>>>();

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
  return () => {
    game.scale.off(Scale.Events.RESIZE, fit);
    layers.delete(game);
    layer.dispose();
  };
}

// scene's game's UI layer, where the game mounted one.
export function sceneDomUi(scene: Scene): UiLayer | undefined {
  return layers.get(scene.game);
}

// Loads the UI fonts and cuts art's frames into the UI layer, once the scene's loader has the
// art. Both runtime font weights and the shared skin are required before game entry.
// Successful skin work is retained when a failed font is retried.
export async function prepareDomUi(
  scene: Scene,
  { required = true }: { readonly required?: boolean } = {},
): Promise<void> {
  const layer = sceneDomUi(scene);
  if (layer === undefined) {
    return;
  }
  const document = layer.element.ownerDocument;
  const fonts = required ? requiredUiFonts(document) : undefined;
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
    const dimmed = await applySkin(document, palette(scene), frames, layer.element);
    const values = [
      ...Array.from(layer.element.style, (name) => layer.element.style.getPropertyValue(name)),
      ...Object.values(dimmed),
    ];
    const urls = values.flatMap((value) =>
      [...String(value).matchAll(/url\("([^"]+)"\)/g)].map((match) => match[1]!),
    );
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
    if (required) {
      throw failed.reason;
    }
    console.warn("The recovery UI failed to load", failed.reason);
  }
}

// Mounts view in scene's UI layer at the scene's place in the game's scene list, until the
// scene shuts down. Returns its removal.
export function mountSceneView(scene: Scene, view: HTMLElement): () => void {
  view.dataset.menuScene = scene.scene.key;
  const unmount =
    sceneDomUi(scene)?.mount(scene.game.scene.getIndex(scene.sys.settings.key), view) ??
    (() => view.remove());
  const stopInput = registerSceneForeground(scene, view);
  const dispose = () => {
    stopInput();
    unmount();
  };
  scene.events.once("shutdown", dispose);
  return dispose;
}

// Call before mountSceneView. The canvas fallback keeps drawing until revealed resolves true;
// the caller then removes that fallback and enables its DOM input once. A cancelled view stays
// hidden by its readiness attribute. Inert and hidden remain owned by the modal layer and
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
// from the image the scene's loader has, filled with the palette colour fill where it is opaque
// (as a fill tint draws it) where one is given. Its dimmed cut, through the canvas dim's palette
// ramp, is registered with the UI layer, which shows it while a modal covers the image. A failed
// cut is tried again on the next call.
export function artFrameUrl(
  scene: Scene,
  art: string,
  frameName?: number | string,
  fill?: string,
): Promise<string> {
  const urls = frameUrls.get(scene.game) ?? new Map<string, Promise<string>>();
  frameUrls.set(scene.game, urls);
  const key = `${art}:${String(frameName ?? "")}:${fill ?? ""}`;
  const cached = urls.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const frame = scene.textures.getFrame(art, frameName);
  const rect = { height: frame.cutHeight, width: frame.cutWidth, x: frame.cutX, y: frame.cutY };
  const source = frame.source.image as CanvasImageSource;
  const url = (async () => {
    const lit =
      fill === undefined
        ? { rect, source }
        : {
            rect: { ...rect, x: 0, y: 0 },
            source: filledFrame(document, source, rect, paletteHex(palette(scene).colours, fill)),
          };
    const dim = remappedFrame(document, modalColour(palette(scene)), lit.source, lit.rect);
    const [cut, dimmed] = await Promise.all([
      cutFrame(document, lit.source, lit.rect),
      cutFrame(document, dim, { height: dim.height, width: dim.width, x: 0, y: 0 }),
    ]);
    sceneDomUi(scene)?.dimImage(cut, dimmed);
    sceneImages(scene, document).retain([cut, dimmed]);
    return cut;
  })();
  urls.set(key, url);
  url.catch(() => urls.delete(key));
  return url;
}

// A HUD disc's pressed strip (the kit's pressedStrip) of art's tags' frames in order, cut once per
// game from the image the scene's loader has (pressedStripCanvas). A disc under a modal takes no
// press, so the strip has no dimmed cut. A failed cut is tried again on the next call.
export function artStripUrl(
  scene: Scene,
  art: string,
  tags: readonly string[],
): Promise<PressedStrip> {
  const strips = stripUrls.get(scene.game) ?? new Map<string, Promise<PressedStrip>>();
  stripUrls.set(scene.game, strips);
  const key = `${art}:${tags.join()}`;
  const cached = strips.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const strip = (async () => {
    const sheet = sheetTags(scene.cache.json.get(art) as AsepriteSheet);
    const frames = tags.flatMap((tag) => {
      const tagged = sheet.get(tag);
      if (tagged === undefined) {
        throw new Error(`${art} has no ${tag} tag`);
      }
      return tagged.map(({ duration, frame: name }) => {
        const frame = scene.textures.getFrame(art, name);
        return {
          durationMs: duration,
          rect: { height: frame.cutHeight, width: frame.cutWidth, x: frame.cutX, y: frame.cutY },
          source: frame.source.image as CanvasImageSource,
        };
      });
    });
    const { canvas, durationMs } = pressedStripCanvas(document, frames);
    const url = await cutFrame(document, canvas, {
      height: canvas.height,
      width: canvas.width,
      x: 0,
      y: 0,
    });
    // Decoded before it is shown, so a first press draws it at once.
    await sceneImages(scene, document).decoded([url]);
    return { durationMs, frames: frames.length, url };
  })();
  strips.set(key, strip);
  strip.catch(() => strips.delete(key));
  return strip;
}
