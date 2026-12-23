import type { LoadFailure } from "@andornaut/game-kit/runtime/load/phaser/watchLoader";
import type { Scene } from "phaser";
import { afterEach, expect, it, vi } from "vitest";

import manifest from "../../public/art/manifest.json" with { type: "json" };
import { ART_MANIFEST_KEY } from "../assets/index.ts";
import { ZONE_MAP } from "../data/map.ts";
import { requiredLoading } from "../loading/index.ts";
import { stageRequest } from "../rules/stage/index.ts";

vi.mock("./save.ts", () => ({
  commitStageGift: vi.fn(),
  prepareStageGift: () => undefined,
  recentStageChunks: () => [],
}));

import { noteMissingArt } from "./startup/stageArt.ts";
import { enterStage, planStageEntry, SCENE_ENTRY } from "./zoneStageEntry.ts";

const BLUE = ZONE_MAP.destinations.find(({ id }) => id === "blue-cityscape")!.stages[0]!;
const ENTRY = stageRequest(SCENE_ENTRY, "?assembly=0", { node: BLUE });
const tileset = (key: string): LoadFailure => ({
  config: undefined,
  key,
  rounds: 0,
  type: "json",
  url: `/art/tilesets/${key}.json`,
});
const scene = {
  cache: {
    json: { exists: () => false, get: (key: string) => key === ART_MANIFEST_KEY && manifest },
  },
  textures: { exists: () => false },
} as unknown as Scene;
const stops: (() => void)[] = [];
// Whether the Blue cityscape stage enters at once with missing left unloaded.
async function enters(missing: string): Promise<boolean> {
  noteMissingArt([tileset(missing)]);
  const enter = vi.fn();
  stops.push(enterStage(scene, ENTRY, BLUE, enter));
  const entered = enter.mock.calls.length === 1;
  await vi.waitFor(() => expect(requiredLoading.state.kind).toBe(entered ? "ready" : "failed"));
  return entered;
}

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  noteMissingArt([]);
});

// The tilesets the stage's plan names: its areas' and its objects'.
const { plan } = planStageEntry(ENTRY, BLUE);
const OWN = [
  ...new Set(
    Object.values(plan.areas).flatMap((area) => (area.tileset === undefined ? [] : [area.tileset])),
  ),
];

it("enters a Blue cityscape stage at once while only the woodland tileset is missing", async () => {
  expect(manifest.tilesets.map(({ key }) => key)).toContain("tiles-woodland");
  expect(OWN).not.toContain("tiles-woodland");
  expect(await enters("tiles-woodland")).toBe(true);
});

it.each(OWN)(
  "shows Loading failed for a Blue cityscape stage while its own %s is missing",
  async (key) => {
    expect(manifest.tilesets.map((file) => file.key)).toContain(key);
    expect(await enters(key)).toBe(false);
  },
);

it("has a tileset of its own to miss", () => {
  expect(OWN.length).toBeGreaterThan(0);
});
