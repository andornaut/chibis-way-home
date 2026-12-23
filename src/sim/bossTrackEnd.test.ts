import { expect, it } from "vitest";

import { BIRD } from "../data/bird.ts";
import { TILE } from "../data/screen.ts";
import { KIWI_DROP } from "../testing/sampleScenarios.ts";
import { simulateBosses } from "./bossSimulator.ts";

// Kiwi's second rush faces right and stops past the end of her return's track.
it("carries Kiwi's return on from where her second rush stopped past its track end", () => {
  const samples = simulateBosses(BIRD, KIWI_DROP).ticks.map(({ agents }) => agents[0]!);
  const start = samples[0]!.at.x;
  const rested = samples.findLastIndex(
    ({ state }, index) => state === "charge-rest" && samples[index - 1]?.state !== "pursuit",
  );
  const rest = samples[rested]!;
  const next = samples[rested + 1]!;
  expect(rest.at.x - start).toBeGreaterThan(TILE);
  expect(next.state).toBe("pursuit");
  expect(Math.abs(next.at.x - rest.at.x)).toBeLessThan(TILE);
});
