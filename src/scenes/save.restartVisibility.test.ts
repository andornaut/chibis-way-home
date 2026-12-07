import { localSaveStorage } from "@andornaut/game-kit/runtime/web/save/dom/localSaveStorage";
import { afterEach, expect, it, vi } from "vitest";

import { ZONE_MAP } from "../data/map.ts";
import { BEGINNING } from "../progress/index.ts";
import { createPageSave } from "../save/index.ts";
import { createSave, loadProgress, recordRoomTime, settleSaves } from "./save.ts";

// A page save of its own over the stubbed localStorage.
const openSave = () => createSave(createPageSave(localSaveStorage(), () => false));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function storage(): void {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  });
}

it("keeps confirmed Restart cleared across map browsing and reopen until real stage entry", async () => {
  storage();
  const save = openSave();
  await save.loadProgress();
  const stage = ZONE_MAP.start;
  save.beginStageRun(stage);
  expect(save.savedProgress().at).toBe("map");
  save.retryStageRun(stage);
  const stats = save.stageRunStats(stage);
  save.clearProgress();
  save.saveStand(stage);
  save.saveStand(save.savedMap().stand);
  await save.flushStats();
  await save.loadProgress();
  expect(save.savedProgress()).toEqual(BEGINNING);
  expect(save.stageRunStats(stage)).toEqual(stats);
  expect(save.savedMap().stand).toBe(stage);
  save.beginStageRun(stage);
  await save.loadProgress();
  expect(save.savedProgress()).toMatchObject({ at: "map", completed: [], stand: stage });
  save.saveStand(stage);
  await save.loadProgress();
  expect(save.savedProgress().at).toBe("map");
});

it("does not begin saved progress for a non-catalogued diagnostic stage", async () => {
  storage();
  const save = openSave();
  await save.loadProgress();
  save.beginStageRun("diagnostic-fixture");
  save.saveStand(ZONE_MAP.start);
  await save.loadProgress();
  expect(save.savedProgress()).toEqual(BEGINNING);
});

it("installs one lazy save watcher and flushes every hidden signal and pagehide", async () => {
  storage();
  vi.useFakeTimers();
  const page = new EventTarget();
  const document = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const pageListeners = vi.spyOn(page, "addEventListener");
  const documentListeners = vi.spyOn(document, "addEventListener");
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", document);

  await openSave().loadProgress();
  expect(pageListeners).not.toHaveBeenCalled();
  expect(documentListeners).not.toHaveBeenCalled();
  await loadProgress();
  await loadProgress();
  expect(pageListeners).toHaveBeenCalledExactlyOnceWith("pagehide", expect.any(Function));
  expect(documentListeners).toHaveBeenCalledExactlyOnceWith(
    "visibilitychange",
    expect.any(Function),
  );

  const stage = ZONE_MAP.start;
  recordRoomTime(stage, 1);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(1);
  document.visibilityState = "hidden";
  document.dispatchEvent(new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(0);
  await settleSaves();

  recordRoomTime(stage, 1);
  expect(vi.getTimerCount()).toBe(1);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(0);
  await settleSaves();

  recordRoomTime(stage, 1);
  expect(vi.getTimerCount()).toBe(1);
  page.dispatchEvent(new Event("pagehide"));
  expect(vi.getTimerCount()).toBe(0);
  await settleSaves();
  const reloaded = openSave();
  await reloaded.loadProgress();
  expect(reloaded.activeStageTime(stage)).toBe(3);
});
