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
  const storage = failingLocalStorage();
  const write = vi.spyOn(storage, "setItem");
  vi.stubGlobal("localStorage", storage);
  const save = openSave();
  await save.loadProgress();
  const destination = ZONE_MAP.destinations[0]!;
  const other = ZONE_MAP.destinations[1]!;
  const stage = destination.stages[0];
  save.saveZoneIntro(destination.id);
  save.saveCompleted(stage);
  save.saveStand(destination.stages[1] ?? stage);
  save.saveZoneIntro(other.id);
  await save.settleSaves();
  await save.loadProgress();
  expect(save.seenZoneIntros()).toEqual([destination.id, other.id]);
  const progress = save.savedProgress();
  write.mockClear();
  save.saveZoneIntro(destination.id);
  expect(save.savedProgress()).toBe(progress);
  await save.settleSaves();
  expect(write).not.toHaveBeenCalled();
  save.clearProgress();
  await save.loadProgress();
  expect(save.seenZoneIntros()).toEqual([]);
  expect(save.savedProgress().at).toBe("beginning");
});

it("keeps completed nodes in order and persists the stand on a repeated completion", async () => {
  vi.stubGlobal("localStorage", failingLocalStorage());
  const save = openSave();
  await save.loadProgress();
  const [first, second] = ZONE_MAP.destinations[0]!.stages;
  save.saveCompleted(first);
  save.saveCompleted(second!);
  const { completed, stand } = save.savedMap();
  expect(completed).toEqual([first, second]);
  expect(stand).toBe(second);
  save.saveCompleted(first);
  expect(save.savedMap().completed).toBe(completed);
  await save.settleSaves();
  const reopened = openSave();
  await reopened.loadProgress();
  expect(reopened.savedMap()).toEqual({ completed: [first, second], stand: first });
});
