import { describe, expect, it } from "vitest";

import { ARENAS } from "../../data/arenas/index.ts";
import {
  admittedArenas,
  CHUNK_LIBRARY,
  STAGE_RECIPES,
  withCertifiedPairs,
  zonePlanFor,
} from "./zonePlans.ts";

// Seeds whose assembly backtracks through many states. A change to the search must keep these
// runs; update them only with a deliberate change to the chunks or recipes.
const PINNED: readonly (readonly [string, number, readonly string[]])[] = [
  [
    "city-boundary",
    3,
    [
      "blue-vertical-city-boundary-start",
      "outdoor-drop-descent",
      "blue-city-roof-stair-ascent--city-roof-drop-channel",
      "blue-city-crumbling-offset-bridge--city-tap-strip",
      "blue-city-crumbling-offset-bridge--city-ledge-pit",
      "blue-city-crossbeam-recovery--city-crumbling-climb",
      "blue-city-drop-gap--city-crossbeam-recovery",
      "outdoor-deep-descent",
      "outdoor-deep-ascent",
      "arena-dog-city-boundary",
      "blue-city-tap-step--city-crumbling-offset-bridge",
      "blue-city-ledge-pit--city-crossbeam-recovery",
      "outdoor-lift-ascent",
      "outdoor-upper-ascent",
      "outdoor-guarded-return",
      "blue-vertical-city-boundary-finish",
    ],
  ],
  [
    "freight-terminal",
    7,
    [
      "industrial-tall-freight-terminal-start",
      "industrial-descent",
      "industrial-crane-lookout--industrial-staggered-bridge",
      "industrial-tunnel-compound-low-ceiling-shuttle",
      "industrial-tunnel-compound-low-ceiling-hazard",
      "industrial-tunnel-compound-transfer-gate",
      "industrial-industrial-vent-stair--crane-ride",
      "industrial-industrial-vent-stair--industrial-vent-stair",
      "industrial-tunnel-compound-low-ceiling-shuttle",
      "industrial-industrial-staggered-bridge--industrial-overhead-transfer",
      "arena-pigeon-freight-terminal",
      "industrial-tunnel-compound-low-ceiling-shuttle",
      "industrial-industrial-low-roof-strip--industrial-low-roof-strip",
      "industrial-tunnel-warned-vent-terrace",
      "industrial-lift-ascent",
      "industrial-tall-freight-terminal-finish",
    ],
  ],
  [
    "river-crossing",
    5,
    [
      "countryside-vertical-river-crossing-start",
      "outdoor-drop-descent",
      "countryside-countryside-terrace-spine--countryside-terrace-spine",
      "countryside-vertical-compound-low-ceiling-shuttle",
      "countryside-countryside-raised-red-channel--countryside-raised-red-channel",
      "countryside-countryside-red-gully--countryside-red-gully",
      "countryside-vertical-compound-transfer-gate",
      "countryside-countryside-raised-red-channel--windmill",
      "countryside-vertical-city-boundary-upper-climb",
      "countryside-vertical-compound-return-shuttle",
      "countryside-countryside-raised-red-channel--countryside-red-gully",
      "arena-goose-river-crossing",
      "outdoor-lift-ascent",
      "outdoor-upper-ascent",
      "outdoor-surface-return",
      "countryside-vertical-river-crossing-finish",
    ],
  ],
];

describe("the certified lists", () => {
  it("admit the arenas they name and refuse an id no arena has", () => {
    const [arena] = ARENAS;
    expect(admittedArenas(ARENAS, [{ arenas: [{ id: arena!.id }] }])).toEqual([arena]);
    expect(() => admittedArenas(ARENAS, [{ arenas: [{ id: "arena-nowhere" }] }])).toThrow(
      "arena-nowhere",
    );
  });

  it("refuse an authored pool whose theme no zone frame draws", () => {
    const recipe = Object.values(STAGE_RECIPES).find(({ chunks }) => chunks !== undefined)!;
    expect(() => withCertifiedPairs({ ...recipe, theme: "theme-nowhere" })).toThrow(
      "theme-nowhere",
    );
  });
});

describe("zonePlanFor", () => {
  it("keeps City seed 2's assigned gift in its declared fixed start door", () => {
    const recipe = STAGE_RECIPES["city-boundary"]!;
    const room = recipe.doors[0]!.room;
    expect(recipe.startDoors).toEqual([room]);
    const area = zonePlanFor(2, "city-boundary").areas.main!;
    const start = area.chunks![0]!;
    expect(start.chunk).toBe(recipe.start);
    const declaredSlot = CHUNK_LIBRARY.chunks[recipe.start]!.slots!.find(
      ({ kind }) => kind === "door",
    )!;
    const filled = area.slots!.filter(({ fill }) => fill === room);
    expect(filled).toHaveLength(1);
    expect(filled[0]).toMatchObject({ chunk: 0, id: declaredSlot.id });
    const doors = area.objects.filter((object) => object.room === room);
    expect(doors).toHaveLength(1);
    expect(doors[0]!.col).toBeLessThan(start.cols);
  });

  it("retains the lobby's single assigned room without adding a start placement policy", () => {
    const recipe = STAGE_RECIPES.lobby!;
    const room = recipe.doors[0]!.room;
    const area = zonePlanFor(1, "lobby").areas.main!;
    expect(area.slots!.filter(({ fill }) => fill === room)).toHaveLength(1);
    expect(area.objects.filter((object) => object.room === room)).toHaveLength(1);
  });
  it.each(PINNED)("assembles %s seed %i from its pinned chunks", (key, seed, chunks) => {
    expect(zonePlanFor(seed, key).areas.main?.chunks?.map(({ chunk }) => chunk)).toEqual(chunks);
  });
});
