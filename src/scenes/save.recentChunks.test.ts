import { localSaveStorage } from "@andornaut/game-kit/runtime/web/save/dom/localSaveStorage";
import { failingLocalStorage } from "@andornaut/game-kit/test/dom/failingLocalStorage";
import { afterEach, expect, it, vi } from "vitest";

import { CHUNKS } from "../data/chunks.ts";
import { ZONE_MAP } from "../data/map.ts";
import { createPageSave } from "../save/index.ts";
import { createSave } from "./save.ts";

// A page save of its own over the stubbed localStorage.
const openSave = () => createSave(createPageSave(localSaveStorage(), () => false));

afterEach(() => {
  vi.unstubAllGlobals();
});

it("records a stage entry's middle chunks, avoids them in its zone and clears them on Restart", async () => {
  vi.stubGlobal("localStorage", failingLocalStorage());
  const [known] = Object.keys(CHUNKS);
  const zone = ZONE_MAP.destinations[0]!;
  const save = openSave();
  await save.loadProgress();
  save.beginStageRun(zone.stages[0]!);
  save.recordStageChunks(zone.stages[0]!, [known!, "renamed-away"]);
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  const reopened = openSave();
  await reopened.loadProgress();
  const kept = reopened.recentStageChunks(zone.stages[0]!);
  const avoided = zone.stages.map((stage) => reopened.recentStageChunks(stage));
  reopened.clearProgress();
  expect({ avoided, cleared: reopened.recentStageChunks(zone.stages[0]!), kept }).toEqual({
    avoided: zone.stages.map(() => [[known]]),
    cleared: [],
    kept: [[known]],
  });
});
