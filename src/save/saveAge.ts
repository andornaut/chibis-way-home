import type { SaveStorage } from "@andornaut/game-kit/runtime/save/storage";
import { loadSave, type SaveFormat } from "@andornaut/game-kit/runtime/save/versionedSave";

import { ZONE_MAP } from "../data/map.ts";
import {
  ACHIEVEMENT_KEYS,
  ACHIEVEMENTS_FORMAT,
  type Progress,
  PROGRESS_KEYS,
  STATS_KEYS,
  statsFormat,
} from "../progress/index.ts";

// Whether the saves on the device are this version's or older ("current"), or any was written by
// a newer version ("newer").
export type SaveAge = "current" | "newer";

// These reads do not call SaveStore.load, so even a corrupt record leaves its backup alone.
async function readStoredSave<S>(
  source: Pick<SaveStorage, "read">,
  saved: SaveFormat<S>,
  key: string,
) {
  try {
    return loadSave(saved, await source.read(key));
  } catch {
    return { status: "unavailable" } as const;
  }
}

// The age of the three records in source, or "unavailable" when any could not be read. Nothing
// is written.
export async function probeSaveAge(
  source: Pick<SaveStorage, "read">,
  progress: SaveFormat<Progress>,
  stages: ReadonlySet<string>,
): Promise<SaveAge | "unavailable"> {
  const [player, earned, statistics] = await Promise.all([
    readStoredSave(source, progress, PROGRESS_KEYS.save),
    readStoredSave(source, ACHIEVEMENTS_FORMAT, ACHIEVEMENT_KEYS.save),
    readStoredSave(source, statsFormat(stages, ZONE_MAP.destinations), STATS_KEYS.save),
  ]);
  const statuses = [player.status, earned.status, statistics.status];
  if (statuses.includes("newer")) {
    return "newer";
  }
  return statuses.includes("unavailable") ? "unavailable" : "current";
}
