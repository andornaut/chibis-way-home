import { describe, expect, it } from "vitest";

import { BOSS_FAIRNESS } from "../data/bossFairness.ts";
import { dodgeForks } from "../testing/bossDodges.ts";
import { BOSS_SCENARIOS } from "../testing/bossScenarios.ts";
import { ORDINARY } from "../testing/encounterLayouts.ts";

const fairness = (kind: string) => BOSS_FAIRNESS[kind]!;
const FORKS = BOSS_SCENARIOS.map(({ scenario }) => ({
  forks: dodgeForks(ORDINARY, fairness, scenario),
  name: scenario.name,
}));

describe.each(FORKS.map(({ forks, name }) => [name, forks] as const))(
  "dodge witness %s",
  (_, forks) => {
    it("survives every tell start with one of the attack's named dodges", () => {
      for (const { attack, kind, outcomes, tick } of forks) {
        expect(
          Object.values(outcomes).some((death) => death === undefined),
          `${kind} ${attack} at tick ${tick}: ${JSON.stringify(outcomes)}`,
        ).toBe(true);
      }
    });
  },
);

const TOLD = new Set(
  FORKS.flatMap(({ forks }) => forks.map(({ attack, kind }) => `${kind} ${attack}`)),
);

it("tells every attack that names a dodge in some scenario", () => {
  const named = Object.entries(BOSS_FAIRNESS).flatMap(([kind, { dodges }]) =>
    Object.keys(dodges).map((attack) => `${kind} ${attack}`),
  );
  expect(named.length).toBeGreaterThan(0);
  expect([...TOLD].sort()).toEqual(named.sort());
});

it("witnesses every named dodge of a told attack surviving", () => {
  const survived = new Set(
    FORKS.flatMap(({ forks }) =>
      forks.flatMap(({ attack, kind, outcomes }) =>
        Object.entries(outcomes).flatMap(([dodge, death]) =>
          death === undefined ? [`${kind} ${attack} ${dodge}`] : [],
        ),
      ),
    ),
  );
  expect(TOLD.size).toBeGreaterThan(0);
  for (const key of TOLD) {
    const [kind, attack] = key.split(" ");
    for (const dodge of fairness(kind!).dodges[attack!]!) {
      expect(survived, `${key} ${dodge}`).toContain(`${key} ${dodge}`);
    }
  }
});
