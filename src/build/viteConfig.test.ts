import { resolve } from "node:path";

import type { Plugin, PluginOption } from "vite";
import { expect, it } from "vitest";

import configPromise from "../../vite.config.ts";

// Flatten plugin groups exactly in their declared order, without running build hooks.
async function pluginNames(plugins: PluginOption[]): Promise<string[]> {
  return (
    await Promise.all(
      plugins.map(async (plugin) => {
        const resolved = await plugin;
        return Array.isArray(resolved) ? pluginNames(resolved) : resolved ? [resolved.name] : [];
      }),
    )
  ).flat();
}

it("retains the game's ordered HTML, loading, atlas, offline and security pipeline", async () => {
  const config = await configPromise;
  const game = [
    "chibis-way-home-certified-pools",
    "home-page-copy",
    "game-kit-generated-stylesheet:loading",
    "game-loading-indicator",
    "bird-atlas",
    "game-kit-phaser-build",
    "game-kit-hashed-icons",
    "game-kit-web-manifest",
    "game-kit-public-files",
    "chibis-way-home-update-groups",
    "game-kit-precache",
    "game-kit-security-headers",
  ];
  const names = await pluginNames(config.plugins ?? []);
  // The kit's Cloudflare build follows the game's plugins and moves the Build Output last.
  expect([names.slice(0, game.length), names[game.length], names.at(-1)]).toEqual([
    game,
    "game-kit-cloudflare-config",
    "game-kit-cloudflare-output",
  ]);
});

it("builds only the player's pages and named public files, with the preview host and limits", async () => {
  const config = await configPromise;
  const repoRoot = resolve(import.meta.dirname, "../..");
  expect(config.environments?.client?.build?.rolldownOptions?.input).toEqual({
    main: resolve(repoRoot, "pages/index.html"),
    play: resolve(repoRoot, "pages/play/index.html"),
  });
  const publicFiles = (await Promise.all(config.plugins ?? [])).find(
    (plugin) => plugin && !Array.isArray(plugin) && plugin.name === "game-kit-public-files",
  ) as Plugin;
  expect((publicFiles.config as () => unknown)()).toEqual({ build: { copyPublicDir: false } });
  expect([config.preview?.allowedHosts, config.server?.allowedHosts]).toEqual([
    ["chibi-preview"],
    ["chibi-preview"],
  ]);
  expect(config.build?.chunkSizeWarningLimit).toBe(1100);
  expect(config.test?.testTimeout).toBe(5_000);
  expect(config.test?.maxWorkers).toBe(4);
});

it("discovers only game-owned tests, the happy-dom ones in their own project, on Node options", async () => {
  const config = await configPromise;
  type Project = { readonly test: Readonly<Record<string, unknown>> & { readonly name: string } };
  const projects = (config.test?.projects ?? []) as readonly Project[];
  const project = (name: string) => projects.find(({ test }) => test.name === name)?.test;
  const dom = project("dom")?.include;
  expect({
    dom,
    domEnvironment: project("dom")?.environment,
    node: project("node")?.include,
    nodeExcludes: project("node")?.exclude,
  }).toEqual({
    dom: expect.arrayContaining(["src/scenes/RestartScene.test.ts", "src/ui/dom/layer.test.ts"]),
    domEnvironment: "happy-dom",
    node: ["src/**/*.test.ts"],
    nodeExcludes: dom,
  });
  expect(config.test).toMatchObject({
    environment: "node",
    root: resolve(import.meta.dirname, "../.."),
    testTimeout: 5_000,
  });
});
