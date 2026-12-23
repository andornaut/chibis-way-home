import { isRecord } from "@andornaut/game-kit/runtime/json";
import type {
  Checked,
  SaveFormat,
  StoredObject,
} from "@andornaut/game-kit/runtime/save/versionedSave";

import { RECENT_STAGES } from "../../data/stageProgress.ts";
import type { SkillSelection, ZoneMap } from "../../data/types/index.ts";
import { type GiftVisit, isGiftVisit } from "../gifts.ts";
import { openMap } from "../map.ts";
import { isSkillId } from "../skills.ts";
import { isSeenTip, type SeenTip } from "../tips.ts";

// Middle chunk ids of each map destination's latest stage entries, newest first: at most
// RECENT_STAGES entries per destination. Absent means none.
export type RecentChunks = Readonly<Partial<Record<string, readonly (readonly string[])[]>>>;

// The player's progress: the beginning (no progress saved, the start screen offers Start), or
// the map, with the zone nodes he has completed, the zone node he stands on and the recent
// middle chunks. seenTips: the first-time tips shown this playthrough, in the order they showed
// (SeenTip). allZonesUnlocked: Unlock all zones opened every zone and stage on the map.
type ProgressProfile = SkillSelection & {
  readonly allZonesUnlocked: boolean;
  readonly giftVisit: GiftVisit | null;
  readonly journeyGiftSkills: SkillSelection["skills"];
  readonly openingSeen: boolean;
  readonly seenTips: readonly SeenTip[];
};

export type Progress = ProgressProfile &
  (
    | { readonly at: "beginning" }
    | {
        readonly at: "map";
        readonly completed: readonly string[];
        readonly recent?: RecentChunks;
        readonly seenZoneIntros: readonly string[];
        readonly stand: string;
      }
  );

export const BEGINNING: Progress = {
  activeSkill: null,
  allZonesUnlocked: false,
  at: "beginning",
  giftVisit: null,
  journeyGiftSkills: [],
  openingSeen: false,
  seenTips: [],
  skills: [],
};

// The save format's version. Before the first release, a change to the format or a map node or
// zone renamed bumps it, and older saves reset to the beginning. Chunk ids are advisory: an
// unknown one is dropped on load, so renaming a chunk needs no bump.
export const PROGRESS_VERSION = 14;
export const PROGRESS_KEYS = {
  backup: "chibis-way-home.save-backup",
  save: "chibis-way-home.save",
} as const;

// Common map fields are preserved by entry, introduction and completion writes.
export function mapProgressBase(progress: ProgressProfile) {
  return {
    activeSkill: progress.activeSkill,
    allZonesUnlocked: progress.allZonesUnlocked,
    at: "map" as const,
    giftVisit: progress.giftVisit,
    journeyGiftSkills: progress.journeyGiftSkills,
    openingSeen: progress.openingSeen,
    seenTips: progress.seenTips,
    skills: progress.skills,
  };
}

// Where he is on the map for progress: the beginning stands him on the map's start with
// nothing completed.
export function mapProgress(
  map: ZoneMap,
  progress: Progress,
): { readonly completed: readonly string[]; readonly stand: string } {
  return progress.at === "beginning"
    ? { completed: [], stand: map.start }
    : { completed: progress.completed, stand: progress.stand };
}

const isNames = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((name) => typeof name === "string");

// Why progress does not fit map and zones, or undefined when it does: each completed zone node,
// and the node he stands on, is a zone node the completed zones open (openMap), or with
// allZonesUnlocked any built zone node, whose zone is in zones, named once.
function progressProblem(
  map: ZoneMap,
  zones: Readonly<Record<string, unknown>>,
  allZonesUnlocked: boolean,
  completed: readonly string[],
  stand: string,
): string | undefined {
  const done = new Set(completed);
  if (done.size !== completed.length) {
    return "the save names a completed zone twice";
  }
  const open = openMap(map, done, allZonesUnlocked).zones.filter((id) => {
    const zone = map.nodes.find((node) => node.id === id)?.zone;
    return zone !== undefined && zone in zones;
  });
  const closed = completed.find((id) => !open.includes(id));
  if (closed !== undefined) {
    return `the completed zone ${closed} is not open on the map`;
  }
  return open.includes(stand) ? undefined : `he stands on ${stand}, not an open zone`;
}

// stored as recent chunks for map, keeping only the ids in chunks: undefined when it is not a
// record of destination ids to at most RECENT_STAGES lists of strings.
function recentChunks(
  map: ZoneMap,
  chunks: ReadonlySet<string>,
  stored: unknown,
): RecentChunks | undefined {
  if (!isRecord(stored)) {
    return undefined;
  }
  const kept: Record<string, (readonly string[])[]> = {};
  for (const [zone, entries] of Object.entries(stored)) {
    if (
      !map.destinations.some(({ id }) => id === zone) ||
      !Array.isArray(entries) ||
      entries.length > RECENT_STAGES ||
      !entries.every(isNames)
    ) {
      return undefined;
    }
    kept[zone] = entries.map((ids: string[]) => ids.filter((id) => chunks.has(id)));
  }
  return kept;
}

const RECENT_REASON = "the save's recent chunks are not lists of chunk ids";

// Whether value lists each of its items once, all of them passing is.
function isSet<T>(is: (item: unknown) => item is T, value: unknown): value is T[] {
  return Array.isArray(value) && value.every(is) && new Set(value).size === value.length;
}

// Why the fields every progress has do not make a profile, or undefined when they do.
function profileProblem(map: ZoneMap, stored: StoredObject): string | undefined {
  const { activeSkill, giftVisit, skills } = stored;
  if (typeof stored.allZonesUnlocked !== "boolean") {
    return "the save does not say whether every zone is unlocked";
  }
  if (typeof stored.openingSeen !== "boolean") {
    return "the save has no opening acknowledgement";
  }
  if (!isSet(isSeenTip, stored.seenTips)) {
    return "the save has an invalid seen tip list";
  }
  if (!isSet(isSkillId, skills)) {
    return "the save has an invalid skill list";
  }
  if (activeSkill !== null && (!isSkillId(activeSkill) || !skills.includes(activeSkill))) {
    return "the save has an invalid active skill";
  }
  if (giftVisit !== null && !isGiftVisit(map, giftVisit)) {
    return "the save has an invalid gift visit";
  }
  return isSet(isSkillId, stored.journeyGiftSkills)
    ? undefined
    : "the save has an invalid journey gift list";
}

// The progress save's format on map, zones and the chunk ids: a save that no longer fits the map
// or zones (a renamed node, a path not built, a zone removed) is refused, and the player starts
// from the beginning; unknown recent chunk ids are dropped. checked owns every rule, for a stored
// save and a save to store alike.
export function progressFormat(
  map: ZoneMap,
  zones: Readonly<Record<string, unknown>>,
  chunks: ReadonlySet<string>,
): SaveFormat<Progress> {
  const mapProblem = (stored: StoredObject): string | undefined => {
    const { completed, recent, seenZoneIntros, stand } = stored;
    if (!isNames(completed)) {
      return "the save's completed zones are not a list of map nodes";
    }
    if (typeof stand !== "string") {
      return "the save does not say where he stands";
    }
    if (
      !isSet((id): id is string => map.destinations.some((each) => each.id === id), seenZoneIntros)
    ) {
      return "the save names invalid zone introductions";
    }
    if (recent !== undefined && recentChunks(map, chunks, recent) === undefined) {
      return RECENT_REASON;
    }
    return progressProblem(map, zones, stored.allZonesUnlocked === true, completed, stand);
  };
  const checked = (stored: StoredObject): Checked<Progress> => {
    if (stored.at !== "beginning" && stored.at !== "map") {
      return { ok: false, reason: "the save does not say where he is" };
    }
    const problem =
      profileProblem(map, stored) ?? (stored.at === "map" ? mapProblem(stored) : undefined);
    return problem === undefined
      ? { ok: true, value: stored as unknown as Progress }
      : { ok: false, reason: problem };
  };
  return {
    // The stored fields in the order progress keeps them, a beginning without the map's.
    decode: (stored: StoredObject): Checked<Progress> => {
      const { completed, recent, seenZoneIntros, stand } = stored;
      const profile = {
        activeSkill: stored.activeSkill,
        allZonesUnlocked: stored.allZonesUnlocked,
        at: stored.at,
        giftVisit: stored.giftVisit,
        journeyGiftSkills: stored.journeyGiftSkills,
        openingSeen: stored.openingSeen,
        seenTips: stored.seenTips,
        skills: stored.skills,
      };
      if (stored.at !== "map") {
        return checked(profile);
      }
      const kept = recent === undefined ? {} : recentChunks(map, chunks, recent);
      if (kept === undefined) {
        return { ok: false, reason: RECENT_REASON };
      }
      return checked({
        ...profile,
        completed,
        ...(Object.keys(kept).length > 0 && { recent: kept }),
        seenZoneIntros,
        stand,
      });
    },
    encode: (progress: Progress): Checked<StoredObject> => {
      const valid = checked({ ...progress });
      return valid.ok ? { ok: true, value: { ...valid.value } } : valid;
    },
    fresh: () => BEGINNING,
    migrations: {},
    version: PROGRESS_VERSION,
  };
}
