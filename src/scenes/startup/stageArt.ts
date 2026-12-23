import {
  createLoadingAttempts,
  type LoadingAttempt,
  requiredAttempt,
} from "@andornaut/game-kit/runtime/load/loadingAttempts";
import type { LoadFailure } from "@andornaut/game-kit/runtime/load/phaser/watchLoader";
import type { ProgressHandle } from "@andornaut/game-kit/runtime/progressState";
import type { Scene } from "phaser";

import { ART_MANIFEST_KEY, type ArtManifest } from "../../assets/index.ts";
import { requiredLoading } from "../../loading/index.ts";
import { ATLAS, repointAtlasPage } from "./atlasArt.ts";
import { filterLoadedArt } from "./textureFilters.ts";

// The art files that failed to load at boot and have not loaded since, by type and key. Boot's
// loader watch ends with its scene, so nothing retries them until a stage needs one.
const missing = new Map<string, LoadFailure>();

const fileId = ({ key, type }: LoadFailure) => `${type}\u0000${key}`;

// Replaces the record with the files Boot leaves unloaded.
export function noteMissingArt(failures: readonly LoadFailure[]): void {
  missing.clear();
  for (const failure of failures) {
    missing.set(fileId(failure), failure);
  }
}

const loaded = (scene: Scene, { key, type }: LoadFailure) =>
  type === "json" ? scene.cache.json.exists(key) : scene.textures.exists(key);

// Every string root holds, and every string the characters it names hold: a superset of the
// tileset keys a stage plan uses, its areas', its objects' and their skins', and those of what
// its objects spawn.
export function namesIn(characters: Readonly<Record<string, unknown>>, root: unknown): Set<string> {
  const names = new Set<string>();
  const seen = new Set<object>();
  const visit = (value: unknown) => {
    if (typeof value === "string") {
      if (!names.has(value)) {
        names.add(value);
        if (Object.hasOwn(characters, value)) {
          visit(characters[value]);
        }
      }
    } else if (typeof value === "object" && value !== null && !seen.has(value)) {
      seen.add(value);
      Object.values(value).forEach(visit);
    }
  };
  visit(root);
  return names;
}

// Takes each file that has loaded out of the record, however it loaded: an atlas page with its
// textures drawing from it, and the texture filters applied again.
function dropLoaded(scene: Scene): void {
  let textures = false;
  for (const [id, failure] of missing) {
    if (loaded(scene, failure)) {
      missing.delete(id);
      textures ||= failure.type !== "json";
      if (ATLAS !== null) {
        repointAtlasPage(scene, ATLAS, failure.key);
      }
    }
  }
  if (textures) {
    filterLoadedArt(scene, scene.cache.json.get(ART_MANIFEST_KEY) as ArtManifest, ATLAS);
  }
}

// The missing files a stage cannot enter without. A tileset's own file counts only for a stage
// whose plan names the tileset (names). Every other file counts for every stage, an atlas page
// whatever it holds, as the drawing code picks art no plan names: all but a standalone image,
// which only screens outside the stages draw (the manifest's images: logos, stage previews, the
// start background). A file that has loaded since leaves the record first (dropLoaded).
function requiredMissing(scene: Scene, names: () => ReadonlySet<string>): LoadFailure[] {
  dropLoaded(scene);
  const { images, tilesets } = scene.cache.json.get(ART_MANIFEST_KEY) as ArtManifest;
  const listed = (files: readonly { readonly key: string }[], key: string) =>
    files.some((file) => file.key === key);
  return [...missing.values()].filter(
    ({ key }) => !listed(images, key) && (!listed(tilesets, key) || names().has(key)),
  );
}

// Loads failures again with scene's loader, and resolves once its run ends or attempt is
// cancelled. requiredMissing then takes what loaded out of the record.
function reloadArt(
  scene: Scene,
  attempt: LoadingAttempt,
  failures: readonly LoadFailure[],
): Promise<void> {
  const { load } = scene;
  for (const { config, key, type, url } of failures) {
    if (type === "json") {
      load.json(key, url);
    } else if (type === "image") {
      load.image(key, url);
    } else if (type === "spritesheet") {
      load.spritesheet(key, url, config as Parameters<typeof load.spritesheet>[2]);
    }
  }
  // Phaser gives a file its own request settings, not the loader's timeout.
  load.list.forEach((file) => {
    file.xhrSettings.timeout ||= load.xhr.timeout ?? 0;
  });
  return new Promise((resolve) => {
    const done = () => {
      stop();
      resolve();
    };
    const stop = attempt.onCancel(() => {
      load.off("complete", done);
      resolve();
    });
    load.once("complete", done);
    load.start();
  });
}

// Calls enter once the art the stage needs has loaded: at once when none is missing, which is
// every launch whose files all loaded. names gives every string the stage's plan holds; it runs
// only when a tileset is missing. While a file the stage needs is missing, the page's Loading
// failed view shows at once, as the file already failed every retry at boot. Its Retry loads only
// those files again, the view hidden behind the strip busy begins until the load ends. Returns the
// cleanup for the scene's shutdown, after which enter is never called.
export function enterWithArt(
  scene: Scene,
  names: () => ReadonlySet<string>,
  enter: () => void,
  busy: () => Pick<ProgressHandle, "finish">,
): () => void {
  let named: ReadonlySet<string> | undefined;
  const required = () => requiredMissing(scene, () => (named ??= names()));
  if (missing.size === 0 || required().length === 0) {
    enter();
    return () => undefined;
  }
  const attempts = createLoadingAttempts({
    load: async (attempt) => {
      if (attempt.id > 1) {
        const strip = busy();
        await reloadArt(scene, attempt, required());
        strip.finish();
      }
      if (attempt.isCurrent() && required().length > 0) {
        throw new Error("Required stage art failed to load");
      }
    },
    onReady: enter,
    onState: () => requiredLoading.invalidate(),
  });
  const stop = requiredLoading.observe(requiredAttempt({ disposed: "ready" }, attempts));
  void attempts.start();
  return () => {
    stop();
    attempts.dispose();
  };
}
