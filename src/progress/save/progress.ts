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

// Common map fields are preserved by entry, introduction and completion writes and decoding.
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

// The progress save's format on map, zones and the chunk ids: a save that no longer fits the map
// or zones (a renamed node, a path not built, a zone removed) is refused, and the player starts
// from the beginning; unknown recent chunk ids are dropped.
function giftProblem(map: ZoneMap, progress: Progress): string | undefined {
  if (progress.giftVisit !== null && !isGiftVisit(map, progress.giftVisit)) {
    return "the save has an invalid gift visit";
  }
  if (
    !Array.isArray(progress.journeyGiftSkills) ||
    !progress.journeyGiftSkills.every(isSkillId) ||
    new Set(progress.journeyGiftSkills).size !== progress.journeyGiftSkills.length
  ) {
    return "the save has an invalid journey gift list";
  }
  return undefined;
}

export function progressFormat(
  map: ZoneMap,
  zones: Readonly<Record<string, unknown>>,
  chunks: ReadonlySet<string>,
): SaveFormat<Progress> {
  const checked = (progress: Progress): Checked<Progress> => {
    const giftIssue = giftProblem(map, progress);
    if (giftIssue !== undefined) {
      return { ok: false, reason: giftIssue };
    }
    if (
      !Array.isArray(progress.skills) ||
      !progress.skills.every(isSkillId) ||
      new Set(progress.skills).size !== progress.skills.length
    ) {
      return { ok: false, reason: "the save has an invalid skill list" };
    }
    if (
      progress.activeSkill !== null &&
      (!isSkillId(progress.activeSkill) || !progress.skills.includes(progress.activeSkill))
    ) {
      return { ok: false, reason: "the save has an invalid active skill" };
    }
    if (typeof progress.allZonesUnlocked !== "boolean") {
      return { ok: false, reason: "the save does not say whether every zone is unlocked" };
    }
    if (typeof progress.openingSeen !== "boolean") {
      return { ok: false, reason: "the save has no opening acknowledgement" };
    }
    if (
      !Array.isArray(progress.seenTips) ||
      !progress.seenTips.every(isSeenTip) ||
      new Set(progress.seenTips).size !== progress.seenTips.length
    ) {
      return { ok: false, reason: "the save has an invalid seen tip list" };
    }
    if (progress.at === "beginning") {
      return { ok: true, value: progress };
    }
    const seen = progress.seenZoneIntros;
    if (
      new Set(seen).size !== seen.length ||
      seen.some((id) => !map.destinations.some((destination) => destination.id === id))
    ) {
      return { ok: false, reason: "the save names invalid zone introductions" };
    }
    if (progress.recent !== undefined && recentChunks(map, chunks, progress.recent) === undefined) {
      return { ok: false, reason: "the save's recent chunks are not lists of chunk ids" };
    }
    const problem = progressProblem(
      map,
      zones,
      progress.allZonesUnlocked,
      progress.completed,
      progress.stand,
    );
    return problem === undefined ? { ok: true, value: progress } : { ok: false, reason: problem };
  };
  return {
    decode: ({
      activeSkill,
      allZonesUnlocked,
      at,
      completed,
      giftVisit,
      journeyGiftSkills,
      openingSeen,
      recent,
      seenTips,
      seenZoneIntros,
      skills,
      stand,
    }: StoredObject): Checked<Progress> => {
      if (typeof allZonesUnlocked !== "boolean") {
        return { ok: false, reason: "the save does not say whether every zone is unlocked" };
      }
      if (typeof openingSeen !== "boolean") {
        return { ok: false, reason: "the save has no opening acknowledgement" };
      }
      if (!Array.isArray(seenTips) || !seenTips.every(isSeenTip)) {
        return { ok: false, reason: "the save has no valid seen tip list" };
      }
      if (!Array.isArray(skills) || !skills.every(isSkillId)) {
        return { ok: false, reason: "the save has no valid skill list" };
      }
      if (giftVisit !== null && !isGiftVisit(map, giftVisit)) {
        return { ok: false, reason: "the save has no valid gift visit" };
      }
      if (!Array.isArray(journeyGiftSkills) || !journeyGiftSkills.every(isSkillId)) {
        return { ok: false, reason: "the save has no valid journey gift list" };
      }
      if (activeSkill !== null && !isSkillId(activeSkill)) {
        return { ok: false, reason: "the save has no valid active skill" };
      }
      if (at === "beginning") {
        return checked({
          activeSkill,
          allZonesUnlocked,
          at,
          giftVisit,
          journeyGiftSkills,
          openingSeen,
          seenTips,
          skills,
        });
      }
      if (at !== "map") {
        return { ok: false, reason: "the save does not say where he is" };
      }
      if (!isNames(completed)) {
        return { ok: false, reason: "the save's completed zones are not a list of map nodes" };
      }
      if (typeof stand !== "string") {
        return { ok: false, reason: "the save does not say where he stands" };
      }
      if (!isNames(seenZoneIntros)) {
        return { ok: false, reason: "the save has no zone introduction list" };
      }
      const kept = recent === undefined ? {} : recentChunks(map, chunks, recent);
      if (kept === undefined) {
        return { ok: false, reason: "the save's recent chunks are not lists of chunk ids" };
      }
      return checked({
        ...mapProgressBase({
          activeSkill,
          allZonesUnlocked,
          giftVisit,
          journeyGiftSkills,
          openingSeen,
          seenTips,
          skills,
        }),
        completed,
        ...(Object.keys(kept).length > 0 && { recent: kept }),
        seenZoneIntros,
        stand,
      });
    },
    encode: (progress: Progress): Checked<StoredObject> => {
      const valid = checked(progress);
      return valid.ok ? { ok: true, value: { ...valid.value } } : valid;
    },
    fresh: () => BEGINNING,
    migrations: {},
    version: PROGRESS_VERSION,
  };
}
