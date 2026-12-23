import { expect, it, vi } from "vitest";

import { traceRecorder } from "../ai/index.ts";
import { coldEncounterFacts, runColdEncounter } from "../testing/arenaApproaches.ts";
import { TRACE } from "../testing/behaviourTraceHook.ts";

vi.mock("../rules/zone/zone.ts", async (original) =>
  (await import("../testing/behaviourTraceHook.ts")).tracedZone(await original()),
);

// City Boundary's cold encounter, the canonical case of its certified arena approach: Chibi starts
// before the generated first arena's seam and the actual dog pursues and attacks him.

it("visits City Boundary's first arena from a cold start, where the dog pursues and attacks", () => {
  const recorder = traceRecorder({ retain: false });
  TRACE.active = recorder;
  let run: ReturnType<typeof runColdEncounter>;
  try {
    run = runColdEncounter("city-boundary");
  } finally {
    TRACE.active = undefined;
  }
  const { encounter, result } = run;
  expect(recorder.ticks()).toBeGreaterThan(0);
  expect(coldEncounterFacts(encounter, result)).toEqual({
    arenaVisited: true,
    attacked: true,
    pursued: true,
    traceRetained: true,
  });
}, 600_000);
