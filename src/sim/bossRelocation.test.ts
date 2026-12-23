import { expect, it } from "vitest";

import { BIRD } from "../data/bird.ts";
import { perched, standing } from "../testing/sampleScenarios.ts";
import { simulateBosses } from "./bossSimulator.ts";

// Chibi stands still at column 60 of the entry floor in Pebble's sample arena with the perch
// ledge, where a relocation once chose a landing on him.
it("hits a still Chibi only with Pebble's committed attack, never with a relocation", () => {
  const ticks = 2600;
  const scenario = {
    ...perched("Pebble", "pebble still", [], ticks),
    place: standing("Pebble", "pebble still", 60, ticks).place!,
  };
  const run = simulateBosses(BIRD, scenario);
  const hits = run.ticks.filter(({ failure }) => failure);
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.map(({ agents, tick }) => [tick, agents[0]?.attack?.phase])).toEqual(
    hits.map(({ tick }) => [tick, "committed"]),
  );
});
