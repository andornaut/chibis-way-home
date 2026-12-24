import { describe, expect, it } from "vitest";

import { CERTIFIED_LISTS } from "../data/certified/index.ts";
import { MODULE_RULES } from "../data/modules/index.ts";
import type { CertifiedChunks, ZoneKey } from "../data/types/index.ts";
import { ZONE_FRAMES } from "../data/zoneFrames.ts";
import { recipeChunkPool } from "../rules/stage/assemble.ts";
import { certifiedChunks } from "../rules/stage/modules.ts";
import { CHUNK_LIBRARY, STAGE_RECIPES, zoneOfTheme } from "../rules/stage/zonePlans.ts";
import { stageLoader } from "../sim/catalogue.ts";
import { firstArenaEncounter } from "./arenaApproaches.ts";
import { FIXTURE_MODULES } from "./modules.ts";
import {
  distinctLayouts,
  GAME_CONTEXT,
  ORDINARY_PROOF_PROFILE,
  prepareArenaApproachCandidate,
  verifyStructure,
  ZONES,
} from "./pairCertify.ts";

const listOf = (zone: ZoneKey): CertifiedChunks => {
  const list = CERTIFIED_LISTS.find((candidate) => candidate.zone === zone);
  if (!list) {
    throw new Error(`No certified list for ${zone}`);
  }
  return list;
};

describe("certified lists", () => {
  it("cover every zone once", () => {
    expect(CERTIFIED_LISTS.map(({ zone }) => zone).sort()).toEqual([...ZONES]);
  });

  it("keeps Blue's replacement pool entirely ordinary and physically distinct", () => {
    const blue = listOf("blue");
    expect(distinctLayouts(blue).total).toBe(blue.entries.length);
    for (const { id, proof } of blue.entries) {
      expect(proof, id).toEqual(ORDINARY_PROOF_PROFILE);
    }
  });

  it("reconstructs the exact City node-art context from an explicit pending certificate", () => {
    const { approaches, ...pending } = listOf("blue");
    expect(approaches).toHaveLength(1);
    const candidate = prepareArenaApproachCandidate({ stage: "city-boundary" }, pending);
    expect(candidate.status).toBe("unqualified");
    expect(candidate.prepared).toEqual(stageLoader("city-boundary")(2));
    const encounter = firstArenaEncounter(candidate.prepared);
    const ids = candidate.prepared.source!.chunkIds![encounter.area]!;
    expect(ids[encounter.arenaIndex - 1]).toBe(candidate.relation.predecessors[0]);
    expect(() =>
      prepareArenaApproachCandidate(
        { stage: "city-boundary" },
        {
          ...pending,
          inputs: { ...pending.inputs, proofs: "stale" },
        },
      ),
    ).toThrow("proofs hash is stale");
  });

  it("reports a stale data hash and a changed layout", () => {
    const list = listOf("blue");
    const [first, ...rest] = list.entries;
    const problems = verifyStructure(GAME_CONTEXT, {
      ...list,
      entries: [{ ...first!, layout: "0" }, ...rest],
      inputs: { ...list.inputs, data: "stale" },
    });
    expect(problems).toContain("blue: data hash is stale; rerun certify");
    expect(problems.some((problem) => problem.startsWith(`${first!.id}: recorded facts`))).toBe(
      true,
    );
  }, 60_000);

  // Every middle chunk a stage draws is certified for its zone, and nothing else is drawn.
  it.each(
    Object.entries(STAGE_RECIPES).flatMap(([key, recipe]) => {
      const zone = zoneOfTheme(recipe.theme);
      return zone ? [[key, zone, recipe] as const] : [];
    }),
  )("%s draws exactly its zone's certified middles", (_, zone, recipe) => {
    const { connectors } = ZONE_FRAMES[zone];
    const drawn = recipeChunkPool(CHUNK_LIBRARY, recipe).filter((id) => {
      const grade = CHUNK_LIBRARY.chunks[id]!.difficulty;
      return (
        !connectors.includes(id) &&
        grade >= recipe.difficulty.min &&
        grade <= recipe.difficulty.max &&
        (recipe.difficultyWeights?.[grade] ?? 1) > 0
      );
    });
    expect(drawn.sort()).toEqual(listOf(zone).entries.map(({ id }) => id));
  });
});

describe("certifiedChunks", () => {
  const entry = (left: string, right: string) => ({
    encounters: 0 as const,
    grade: 4 as const,
    id: `blue-${left}--${right}`,
    kind: "pair" as const,
    layout: "",
    modules: [left, right] as const,
    route: "",
    slots: { door: 1, event: 0 },
    trace: "",
    work: 0,
  });
  const context = {
    frames: ZONE_FRAMES,
    grades: {},
    modules: FIXTURE_MODULES,
    rules: MODULE_RULES,
  };

  it("composes only listed pairs, so an unlisted pair is never drawn", () => {
    const { chunks, pools } = certifiedChunks(context, [
      {
        arenas: [],
        entries: [entry("fixture-step", "fixture-red-strip")],
        zone: "blue",
      },
    ]);
    expect(Object.keys(chunks)).toEqual(["blue-fixture-step--fixture-red-strip"]);
    expect(pools).toEqual({ blue: ["blue-fixture-step--fixture-red-strip"] });
  });

  it("refuses a listed pair whose modules are missing", () => {
    expect(() =>
      certifiedChunks(context, [
        {
          arenas: [],
          entries: [entry("fixture-step", "fixture-gone")],
          zone: "blue",
        },
      ]),
    ).toThrow("names a missing module");
  });
});

// The distinct layouts with an ordinary proof that every zone's list holds (gameplay/playtesting.md,
// Targets). Legacy entries stay eligible but do not count.
const ORDINARY_LAYOUTS = 35;

it.each(ZONES)("%s certifies enough distinct ordinary layouts", (zone) => {
  const list = listOf(zone);
  const ordinary = list.entries.filter(({ proof }) => proof?.kind === "ordinary");
  expect(distinctLayouts({ ...list, entries: ordinary }).total).toBeGreaterThanOrEqual(
    ORDINARY_LAYOUTS,
  );
});
