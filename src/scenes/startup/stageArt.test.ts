import type { LoadFailure } from "@andornaut/game-kit/runtime/load/phaser/watchLoader";
import type { Scene } from "phaser";
import { afterEach, expect, it, vi } from "vitest";

import { ART_MANIFEST_KEY, atlasPageKey } from "../../assets/index.ts";
import { requiredLoading } from "../../loading/index.ts";

const art = vi.hoisted(() => ({ filter: vi.fn(), repoint: vi.fn() }));
vi.mock("./atlasArt.ts", () => ({
  ATLAS: { pages: [{}, {}], textures: [{ key: "door", page: 0 }] },
  repointAtlasPage: art.repoint,
}));
vi.mock("./textureFilters.ts", () => ({ filterLoadedArt: art.filter }));

import { enterWithArt, namesIn, noteMissingArt } from "./stageArt.ts";

const DATA = "contact-silhouettes";
const failure = (type: LoadFailure["type"], key: string): LoadFailure => ({
  config: type === "spritesheet" ? { frameWidth: 12 } : undefined,
  key,
  rounds: 0,
  type,
  url: `art/${key}.${type}`,
});
const TILESET = failure("json", "street");
const PAGE = failure("image", atlasPageKey(0));
// A standalone image: only screens outside the stages draw it.
const LOGO = failure("image", "logo");
const SHEET = failure("spritesheet", "street");

// A scene whose loader records what it queues, and loads the urls in served when its run ends.
function stage(served = new Set<string>()) {
  const json = new Map<string, unknown>([
    [
      ART_MANIFEST_KEY,
      { images: [{ key: LOGO.key }], tilesets: [{ key: "street" }, { key: "harbour" }] },
    ],
  ]);
  const textures = new Set<string>();
  const runs: (readonly unknown[])[][] = [];
  let queued: { args: readonly unknown[]; into: { add(key: string): void } }[] = [];
  let complete: (() => void) | undefined;
  const files: { xhrSettings: { timeout?: number } }[] = [];
  const queue =
    (into: { add(key: string): void }) =>
    (...args: unknown[]) => {
      queued.push({ args, into });
      files.push({ xhrSettings: {} });
    };
  const load = {
    image: queue(textures),
    json: queue({ add: (key) => json.set(key, {}) }),
    list: files,
    off: vi.fn(() => {
      complete = undefined;
    }),
    once: (_: string, listener: () => void) => {
      complete = listener;
    },
    spritesheet: queue(textures),
    start: () => {
      runs.push(queued.map(({ args }) => args));
    },
    xhr: { timeout: 30_000 },
  };
  const scene = {
    cache: {
      json: { exists: (key: string) => json.has(key), get: (key: string) => json.get(key) },
    },
    load,
    textures: { exists: (key: string) => textures.has(key) },
  } as unknown as Scene;
  // Ends the loader's run, then lets the attempt settle.
  const finish = async () => {
    await vi.waitFor(() => expect(complete).toBeDefined());
    for (const { args, into } of queued) {
      if (served.has(args[1] as string)) {
        into.add(args[0] as string);
      }
    }
    queued = [];
    const done = complete!;
    complete = undefined;
    done();
    await vi.waitFor(() => expect(requiredLoading.state.kind).not.toBe("loading"));
  };
  return { files, finish, json, load, runs, scene, served, textures };
}

const stops: (() => void)[] = [];
function enterWith(scene: Scene) {
  // The stage's plan names the street tileset.
  const names = vi.fn(() => new Set(["street"]));
  const enter = vi.fn();
  const strip = { finish: vi.fn() };
  const busy = vi.fn(() => strip);
  const stop = enterWithArt(scene, names, enter, busy);
  stops.push(stop);
  return { busy, enter, names, stop, strip };
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  noteMissingArt([]);
  vi.clearAllMocks();
});

it("enters at once, without loading, when no art is missing", () => {
  const { runs, scene } = stage();
  const { enter, names } = enterWith(scene);
  expect(enter).toHaveBeenCalledExactlyOnceWith();
  expect(names).not.toHaveBeenCalled();
  expect(runs).toEqual([]);
  expect(requiredLoading.state.kind).not.toBe("failed");
});

it("keeps only the files last noted", async () => {
  noteMissingArt([TILESET]);
  noteMissingArt([]);
  const { enter } = enterWith(stage().scene);
  expect(enter).toHaveBeenCalledOnce();
  expect(requiredLoading.state.kind).not.toBe("failed");
});

it.each([
  ["an image no stage draws", LOGO, 0],
  ["a tileset the stage's plan does not name", failure("json", "harbour"), 1],
  ["the sheet of such a tileset", failure("spritesheet", "harbour"), 1],
])("enters at once when only %s is missing", (_, file, planned) => {
  noteMissingArt([file]);
  const { runs, scene } = stage();
  const { enter, names } = enterWith(scene);
  expect(enter).toHaveBeenCalledExactlyOnceWith();
  expect(names).toHaveBeenCalledTimes(planned);
  expect(runs).toEqual([]);
  expect(requiredLoading.state.kind).not.toBe("failed");
});

const failed = () => vi.waitFor(() => expect(requiredLoading.state.kind).toBe("failed"));

it.each([
  ["a tileset its plan names", TILESET, [TILESET.key, TILESET.url]],
  ["that tileset's sheet", SHEET, [SHEET.key, SHEET.url, SHEET.config]],
  // No stage plan names the door's art: the drawing code picks it. Every atlas page counts.
  ["the atlas page that holds the door's art", PAGE, [PAGE.key, PAGE.url]],
  ["one of art's data files", failure("json", DATA), [DATA, `art/${DATA}.json`]],
])(
  "shows Loading failed at once for %s, and loads only it on each Retry",
  async (_, file, queued) => {
    // The other tileset is never loaded.
    noteMissingArt([LOGO, failure("json", "harbour"), file]);
    const { files, finish, runs, scene, served } = stage();
    const { busy, enter, names, strip } = enterWith(scene);
    await failed();
    expect(runs).toEqual([]);
    expect(busy).not.toHaveBeenCalled();
    expect(enter).not.toHaveBeenCalled();

    void requiredLoading.retry();
    await vi.waitFor(() => expect(runs).toHaveLength(1));
    expect(requiredLoading.state.kind).toBe("loading");
    expect([busy.mock.calls.length, strip.finish.mock.calls.length]).toEqual([1, 0]);
    await finish();
    expect(runs).toEqual([[queued]]);
    expect(files.map(({ xhrSettings }) => xhrSettings.timeout)).toEqual([30_000]);
    expect(requiredLoading.state.kind).toBe("failed");
    expect(strip.finish).toHaveBeenCalledOnce();
    expect(enter).not.toHaveBeenCalled();

    served.add(file.url);
    const retries = [requiredLoading.retry(), requiredLoading.retry()];
    await vi.waitFor(() => expect(runs).toHaveLength(2));
    await finish();
    await Promise.all(retries);
    expect(runs).toEqual([[queued], [queued]]);
    expect(enter).toHaveBeenCalledExactlyOnceWith();
    expect(requiredLoading.state.kind).not.toBe("failed");
    expect([busy.mock.calls.length, strip.finish.mock.calls.length]).toEqual([2, 2]);
    expect(art.repoint.mock.calls.map(([, , key]) => key)).toEqual([file.key]);
    expect(art.filter).toHaveBeenCalledTimes(file.type === "json" ? 0 : 1);

    // The file has left the record: the next entry needs no load.
    expect(names).toHaveBeenCalledOnce();
    const next = enterWith(scene);
    expect(next.enter).toHaveBeenCalledOnce();
    expect(runs).toHaveLength(2);
  },
);

it("enters at once, with no view, when the file has loaded since boot", async () => {
  noteMissingArt([TILESET]);
  const { json, runs, scene } = stage();
  json.set(TILESET.key, {});
  const states: string[] = [];
  const off = requiredLoading.subscribe(({ kind }) => states.push(kind));
  const { enter } = enterWith(scene);
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
  off();
  expect(enter).toHaveBeenCalledOnce();
  expect(states).not.toContain("failed");
  expect(runs).toEqual([]);
});

it("repoints and filters an atlas page that loaded after its Retry was cancelled", async () => {
  noteMissingArt([PAGE]);
  const { runs, scene, textures } = stage();
  const first = enterWith(scene);
  await failed();
  void requiredLoading.retry();
  await vi.waitFor(() => expect(runs).toHaveLength(1));
  first.stop();
  textures.add(PAGE.key);
  expect(art.repoint).not.toHaveBeenCalled();
  const { enter } = enterWith(scene);
  expect(enter).toHaveBeenCalledOnce();
  expect(art.repoint.mock.calls.map(([, , key]) => key)).toEqual([PAGE.key]);
  expect(art.filter).toHaveBeenCalledOnce();
});

it("never enters, and ends the strip, once the scene is left while a Retry is pending", async () => {
  noteMissingArt([TILESET]);
  const { load, runs, scene } = stage(new Set([TILESET.url]));
  const { enter, stop, strip } = enterWith(scene);
  await failed();
  void requiredLoading.retry();
  await vi.waitFor(() => expect(runs).toHaveLength(1));
  stop();
  expect(load.off).toHaveBeenCalledOnce();
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
  expect(strip.finish).toHaveBeenCalledOnce();
  expect(enter).not.toHaveBeenCalled();
  expect(requiredLoading.state.kind).not.toBe("failed");
});

it("clears Loading failed, and ignores Retry, once the scene is left", async () => {
  noteMissingArt([TILESET]);
  const { runs, scene, served } = stage();
  const { enter, stop } = enterWith(scene);
  await failed();
  stop();
  expect(requiredLoading.state.kind).not.toBe("failed");
  served.add(TILESET.url);
  await requiredLoading.retry();
  expect(runs).toEqual([]);
  expect(enter).not.toHaveBeenCalled();
});

it("names every string of a plan and of the characters it names, each character once", () => {
  const characters = {
    bolt: { art: "bolt-art", tileset: "sparks" },
    boss: { art: "boss-art", spawns: [{ character: "bolt" }, { character: "boss" }] },
    unused: { art: "unused-art", tileset: "unused-tiles" },
  };
  const plan = { areas: { a: { objects: [{ character: "boss", col: 1 }], tileset: "street" } } };
  expect([...namesIn(characters, plan)].sort()).toEqual(
    ["bolt", "bolt-art", "boss", "boss-art", "sparks", "street"].sort(),
  );
});
