import { deferredBundleFiles } from "@andornaut/game-kit/build/precacheList";
import {
  bundleRoots,
  precachePlugin as kitPrecachePlugin,
} from "@andornaut/game-kit/build/precachePlugin";
import type { Plugin } from "vite";

import type { ArtManifest } from "../assets/index.ts";
import { CACHE_POLICY, SOUNDS } from "../pwa/index.ts";
import { ART_MANIFEST_URL, artUrls, bootArtUrls } from "./precacheArt.ts";

// The kit's precache plugin with the game's cache policy, building the router /sw.js from
// serviceWorkerSource (serviceWorker.ts) and writing the build's manifest of the game page at
// pageHtmlFile and what it loads, with its pointer /.game-kit/build.json. BootScene loads the art
// at runtime rather than linking it, so the kit emits the named public files at their own paths.
// The public file selection uses the atlas keys to omit packed images. The boot files, which the
// launch counts into the first install's one progress value, are the atlas pages and the art
// BootScene's file load reads.
export function precachePlugin(
  buildId: string | undefined,
  pageHtmlFile: string,
  serviceWorkerSource: string,
  atlas: {
    pageUrls(): readonly string[];
    textureKeys(): readonly string[];
  },
): Plugin[] {
  let boot: string[] = [];
  let deferred = new Set<string>();
  // The kit computes first-install reachability. Update groups still classify URLs against the
  // bundle's entry graph before the kit's post hook writes the archives.
  const archiveOnly = (url: string) =>
    atlas.pageUrls().includes(url) || (url.endsWith(".json") && boot.includes(url));
  const classifyUpdates: Plugin = {
    apply: "build",
    generateBundle(_options, bundle) {
      deferred = new Set(
        deferredBundleFiles(bundle, bundleRoots(bundle)).map((name) => `/${name}`),
      );
    },
    name: "chibis-way-home-update-groups",
  };
  return [
    classifyUpdates,
    kitPrecachePlugin({
      boot: () => [...boot, ...atlas.pageUrls()],
      buildId,
      groupedFirstInstall: { archiveOnly, deferDynamicImports: true },
      hashedFiles: () => ({ sounds: SOUNDS, urls: atlas.pageUrls() }),
      pageHtmlFile,
      policy: CACHE_POLICY,
      publicFiles: async ({ read }) => {
        const manifest = JSON.parse(
          new TextDecoder().decode(await read(ART_MANIFEST_URL)),
        ) as ArtManifest;
        boot = bootArtUrls(new Set(atlas.textureKeys()), manifest);
        return artUrls(boot);
      },
      serviceWorkerSource,
      updateGroup: (url) => {
        if (url.startsWith("/assets/phaser-")) {
          return "engine";
        }
        if (deferred.has(url)) {
          return "game";
        }
        if (archiveOnly(url)) {
          return "game-art";
        }
        return "shell";
      },
    }),
  ];
}
