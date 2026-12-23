import { encodeSave } from "@andornaut/game-kit/runtime/save/versionedSave";
import { storageFixture } from "@andornaut/game-kit/test/storageFixture";
import { expect, it, vi } from "vitest";

import { CHUNKS } from "../data/chunks.ts";
import { ZONE_MAP } from "../data/map.ts";
import { RECIPES } from "../data/zones.ts";
import {
  BEGINNING,
  PROGRESS_KEYS,
  PROGRESS_VERSION,
  progressFormat,
  STATS_KEYS,
} from "../progress/index.ts";
import { createPageSave } from "./pageSave.ts";
import type { StorageState } from "./storageState.ts";

const STAGE = ZONE_MAP.start;
const FRESH = encodeSave(
  progressFormat(ZONE_MAP, RECIPES, new Set(Object.keys(CHUNKS))),
  BEGINNING,
);
const fresh = FRESH.ok ? FRESH.value : "";

// Storage after a playthrough that cleared the first stage with a death, a retry and a skill use.
async function played() {
  const storage = storageFixture();
  const page = createPageSave(storage, () => false);
  await page.loadProgress();
  page.beginZoneVisit(ZONE_MAP.destinations[0]!.id);
  page.beginStageRun(STAGE);
  page.recordActiveStageStep(STAGE, () => 2, true);
  page.recordStageStepAchievements(STAGE, { escaped: [], skillUsed: true });
  page.retryStageRun(STAGE);
  page.recordActiveStageStep(STAGE, () => 3, false);
  page.completeStageRun(STAGE);
  page.saveCompleted(STAGE);
  await page.settleWrites();
  return { earned: page.achievementCard().filter(({ earned }) => earned), storage };
}

const storedLedger = (entries: ReadonlyMap<string, string>) =>
  JSON.parse(entries.get(STATS_KEYS.save)!).wholeRun as unknown;

it.each([
  ["a corrupt record", () => "{corrupt"],
  ["an older version", (raw: string) => raw.replace(/"version":\d+/, '"version":1')],
])("starts the run statistics over, as Restart does, on %s of progress", async (_, spoil) => {
  const { earned, storage } = await played();
  storage.entries.set(PROGRESS_KEYS.save, spoil(storage.entries.get(PROGRESS_KEYS.save)!));
  const write = vi.spyOn(storage, "write");
  const page = createPageSave(storage, () => false);
  expect(await page.loadProgress()).toBe("current");
  await page.settleWrites();
  expect({
    progress: page.savedProgress(),
    run: page.stageRunStats(STAGE),
    stored: [storage.entries.get(PROGRESS_KEYS.save), storedLedger(storage.entries)],
    whole: page.wholeRunStats(),
    zone: page.zoneVisitStats(ZONE_MAP.destinations[0]!.id).cumulativeSeconds,
  }).toEqual({
    progress: BEGINNING,
    run: { attemptSeconds: 0, attempts: 0, bestSeconds: 3, cumulativeSeconds: 0, runSeconds: 0 },
    stored: [fresh, { activeSeconds: 0, deaths: 0, skillUsed: false }],
    whole: { activeSeconds: 0, deaths: 0 },
    zone: 0,
  });
  expect(page.achievementCard().filter((entry) => entry.earned)).toEqual(earned);
  // The statistics go first, so a page that ends between the writes resets both next time.
  expect(write.mock.calls.map(([key]) => key).filter((key) => !key.endsWith("-backup"))).toEqual([
    STATS_KEYS.save,
    PROGRESS_KEYS.save,
  ]);
});

it.each([
  ["no progress", "current", (entries: Map<string, string>) => entries.delete(PROGRESS_KEYS.save)],
  ["valid progress", "current", () => undefined],
  [
    "a newer version's progress",
    "newer",
    (entries: Map<string, string>) =>
      entries.set(
        PROGRESS_KEYS.save,
        entries
          .get(PROGRESS_KEYS.save)!
          .replace(/"version":\d+/, `"version":${PROGRESS_VERSION + 1}`),
      ),
  ],
] as const)("keeps the run statistics and writes nothing on %s", async (_, age, change) => {
  const { storage } = await played();
  change(storage.entries);
  const before = [...storage.entries];
  const page = createPageSave(storage, () => false);
  expect(await page.loadProgress()).toBe(age);
  await page.settleWrites();
  expect([...storage.entries]).toEqual(before);
  expect(storedLedger(storage.entries)).toEqual({ activeSeconds: 5, deaths: 1, skillUsed: true });
});

it("reports storage unavailable until the store whose write failed writes again", async () => {
  const storage = storageFixture();
  const page = createPageSave(storage, () => false);
  await page.loadProgress();
  const seen: StorageState[] = [];
  const stop = page.watchStorageState((state) => seen.push(state));
  storage.failures.writeThrows = new Error("quota");
  page.saveOpeningSeen();
  await page.settleWrites();
  expect(page.storageState()).toBe("unavailable");
  delete storage.failures.writeThrows;
  // Another store's write succeeds: progress is still unsaved.
  const stored = storage.entries.get(STATS_KEYS.save);
  page.resetWholeRunStats();
  await page.flushStats();
  expect(storage.entries.get(STATS_KEYS.save)).not.toBe(stored);
  expect(page.storageState()).toBe("unavailable");
  page.unlockAllZones();
  await page.settleWrites();
  expect(page.storageState()).toBe("available");
  stop();
  storage.failures.writeThrows = new Error("quota");
  page.triggerTips(["doors"]);
  page.nextTip(() => false);
  await page.settleWrites();
  expect(page.storageState()).toBe("unavailable");
  expect(seen).toEqual(["available", "unavailable", "available"]);
});

it("reports a failed statistics or achievement write", async () => {
  const storage = storageFixture();
  const page = createPageSave(storage, () => false);
  await page.loadProgress();
  page.beginStageRun(STAGE);
  await page.settleWrites();
  storage.failures.writeThrows = new Error("quota");
  page.recordActiveStageStep(STAGE, () => 1, false);
  await page.flushStats();
  expect(page.storageState()).toBe("unavailable");
  delete storage.failures.writeThrows;
  page.recordActiveStageStep(STAGE, () => 1, false);
  await page.flushStats();
  expect(page.storageState()).toBe("available");
  page.grantAllSkills();
  await page.settleWrites();
  storage.failures.writeThrows = new Error("quota");
  expect(page.nextAchievementNotice(() => false)).toBeDefined();
  await page.settleWrites();
  expect(page.storageState()).toBe("unavailable");
});

it("keeps storage unavailable for the session once one record could not be read", async () => {
  const storage = storageFixture();
  const read = storage.read;
  storage.read = async (key) => {
    if (key === PROGRESS_KEYS.save) {
      throw new Error("blocked");
    }
    return read(key);
  };
  const page = createPageSave(storage, () => false);
  expect(page.storageState()).toBe("available");
  await page.loadProgress();
  expect(page.storageState()).toBe("unavailable");
  page.saveOpeningSeen();
  page.beginStageRun(STAGE);
  await page.flushStats();
  await page.settleWrites();
  expect(page.storageState()).toBe("unavailable");
  expect([...storage.entries.keys()]).toEqual([STATS_KEYS.save]);
});

it.each([
  ["a corrupt record", "{corrupt", "current"],
  ["a newer version's record", JSON.stringify({ version: PROGRESS_VERSION + 1 }), "newer"],
] as const)("keeps storage available on %s, whose writes are not failures", async (_, raw, age) => {
  const storage = storageFixture({}, new Map([[PROGRESS_KEYS.save, raw]]));
  const page = createPageSave(storage, () => false);
  expect(await page.loadProgress()).toBe(age);
  page.saveOpeningSeen();
  await page.flushStats();
  await page.settleWrites();
  expect(page.storageState()).toBe("available");
});

it("leaves a refused progress record refused while the statistics reset cannot be stored", async () => {
  const { storage } = await played();
  storage.entries.set(PROGRESS_KEYS.save, "{corrupt");
  const write = storage.write;
  let blocked = true;
  storage.write = async (key, value) => {
    if (blocked && key === STATS_KEYS.save) {
      throw new Error("quota");
    }
    return write(key, value);
  };
  const page = createPageSave(storage, () => false);
  await page.loadProgress();
  await page.settleWrites();
  expect(storage.entries.get(PROGRESS_KEYS.save)).toBe("{corrupt");
  expect(storedLedger(storage.entries)).toEqual({ activeSeconds: 5, deaths: 1, skillUsed: true });
  expect(page.storageState()).toBe("unavailable");

  // The next load finds the record refused again and resets both.
  blocked = false;
  const next = createPageSave(storage, () => false);
  await next.loadProgress();
  await next.settleWrites();
  expect(storage.entries.get(PROGRESS_KEYS.save)).toBe(fresh);
  expect(storedLedger(storage.entries)).toEqual({ activeSeconds: 0, deaths: 0, skillUsed: false });
});

it("keeps storage unavailable for the session when a corrupt record cannot be backed up", async () => {
  const storage = storageFixture({}, new Map([[PROGRESS_KEYS.save, "{corrupt"]]));
  const write = storage.write;
  storage.write = async (key, value) => {
    if (key === PROGRESS_KEYS.backup) {
      throw new Error("quota");
    }
    return write(key, value);
  };
  const page = createPageSave(storage, () => false);
  await page.loadProgress();
  page.saveOpeningSeen();
  page.resetWholeRunStats();
  await page.settleWrites();
  expect(page.storageState()).toBe("unavailable");
  expect(storage.entries.get(PROGRESS_KEYS.save)).toBe("{corrupt");
});
