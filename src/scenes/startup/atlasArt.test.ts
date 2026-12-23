import type { Scene } from "phaser";
import { expect, it, vi } from "vitest";

import { atlasPageKey } from "../../assets/index.ts";
import { repointAtlasPage } from "./atlasArt.ts";

it("points a loaded page's textures and their frames at its source, and no others", () => {
  const placeholder = { name: "placeholder" };
  const loaded = { name: "page" };
  const made = (source: object) => ({
    frames: { a: { source, updateUVs: vi.fn() }, b: { source, updateUVs: vi.fn() } },
    source: [source],
  });
  const list: Record<string, ReturnType<typeof made>> = {
    [atlasPageKey(0)]: made(loaded),
    cloud: made(placeholder),
    crate: made(placeholder),
  };
  const scene = {
    textures: { exists: (key: string) => key in list, get: (key: string) => list[key] },
  } as unknown as Scene;
  const atlas = {
    pages: [],
    textures: [
      { frames: [], key: "crate", page: 0 },
      { frames: [], key: "unmade", page: 0 },
      { frames: [], key: "cloud", page: 1 },
    ],
  };
  repointAtlasPage(scene, atlas, atlasPageKey(1));
  expect(list.crate!.source).toEqual([placeholder]);
  repointAtlasPage(scene, atlas, atlasPageKey(0));
  const sources = ({ frames, source }: ReturnType<typeof made>) => [
    ...source,
    ...Object.values(frames).map((frame) => frame.source),
  ];
  expect(sources(list.crate!)).toEqual([loaded, loaded, loaded]);
  expect(sources(list.cloud!)).toEqual([placeholder, placeholder, placeholder]);
  expect(
    [list.crate!, list.cloud!].map(({ frames }) =>
      Object.values(frames).map(({ updateUVs }) => updateUVs.mock.calls.length),
    ),
  ).toEqual([
    [1, 1],
    [0, 0],
  ]);
});
