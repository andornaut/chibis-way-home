import { localSaveStorage } from "@andornaut/game-kit/runtime/web/save/dom/localSaveStorage";
import { failingLocalStorage } from "@andornaut/game-kit/test/dom/failingLocalStorage";
import { afterEach, expect, it, vi } from "vitest";

import { ZONE_MAP } from "../data/map.ts";
import { createPageSave } from "../save/index.ts";
import { createSave } from "./save.ts";

// A page save of its own over the stubbed localStorage.
const openSave = () => createSave(createPageSave(localSaveStorage(), () => false));

afterEach(() => {
  vi.unstubAllGlobals();
});

it("persists a zone introduction across stage moves, clears and reopen, then resets on Restart", async () => {
  vi.stubGlobal("localStorage", failingLocalStorage());
  const save = openSave();
  await save.loadProgress();
  const destination = ZONE_MAP.destinations[0]!;
  const stage = destination.stages[0];
  save.saveZoneIntro(destination.id);
  save.saveCompleted(stage);
  save.saveStand(destination.stages[1] ?? stage);
  await save.loadProgress();
  expect(save.seenZoneIntros()).toEqual([destination.id]);
  save.saveZoneIntro(destination.id);
  expect(save.seenZoneIntros()).toEqual([destination.id]);
  save.clearProgress();
  await save.loadProgress();
  expect(save.seenZoneIntros()).toEqual([]);
  expect(save.savedProgress().at).toBe("beginning");
});
