import { encodeSave, loadSave } from "@andornaut/game-kit/runtime/save/versionedSave";
import { describe, expect, it } from "vitest";

import { ZONE_MAP } from "../../data/map.ts";
import { RECENT_STAGES } from "../../data/stageProgress.ts";
import { TEXT } from "../../data/text.ts";
import type { MapNode, ZoneMap } from "../../data/types/index.ts";
import { RECIPES } from "../../data/zones.ts";
import { openMap } from "../map.ts";
import { destinationForStage, destinationSelection } from "../mapDestinations.ts";
import { SKILL_IDS } from "../skills.ts";
import { type SeenTip, TIP_IDS } from "../tips.ts";
import { BEGINNING, type Progress, PROGRESS_VERSION, progressFormat } from "./progress.ts";

const node = (id: string, kind: MapNode["kind"], zone?: string): MapNode => ({
  at: { col: 0, row: 0 },
  id,
  kind,
  ...(zone === undefined ? {} : { zone }),
});

// A start zone, a fork to a built zone and an unbuilt one, a built path to a zone node whose zone
// is gone, and the finish.
const MAP: ZoneMap = {
  decorations: [],
  destinations: [
    {
      at: { col: 0, row: 0 },
      giftCount: 2,
      icon: "zone",
      id: "test-zone",
      stages: ["start", "built"],
    },
  ],
  edges: [
    { built: true, from: "start", to: "fork" },
    { built: true, from: "fork", to: "built" },
    { built: false, from: "fork", to: "unbuilt" },
    { built: true, from: "start", to: "gone" },
    { built: true, from: "built", to: "finish" },
  ],
  finish: "finish",
  nodes: [
    node("start", "zone", "start"),
    node("fork", "fork"),
    node("built", "zone", "built"),
    node("unbuilt", "zone", "unbuilt"),
    node("gone", "zone", "removed"),
    node("finish", "fork"),
  ],
  start: "start",
};
const ZONE_KEYS = { built: {}, start: {}, unbuilt: {} };
const FORMAT = progressFormat(MAP, ZONE_KEYS, new Set());

const stored = (fields: object, version = PROGRESS_VERSION) =>
  JSON.stringify({
    activeSkill: null,
    allZonesUnlocked: false,
    giftVisit: null,
    journeyGiftSkills: [],
    openingSeen: false,
    seenTips: [],
    seenZoneIntros: [],
    skills: [],
    ...fields,
    version,
  });
const at = (stand: string, completed: string[] = []): Progress => ({
  ...BEGINNING,
  activeSkill: null,
  allZonesUnlocked: false,
  at: "map",
  completed,
  openingSeen: false,
  seenTips: [],
  seenZoneIntros: [],
  skills: [],
  stand,
});

describe("progressFormat", () => {
  it.each<[string, Progress]>([
    ["the beginning", BEGINNING],
    [
      "a zone gift visit and journey gifts",
      {
        ...BEGINNING,
        giftVisit: { seed: 31, zone: "test-zone" },
        journeyGiftSkills: ["dash", "speedy"],
      },
    ],
    [
      "all permanent skills",
      { ...BEGINNING, activeSkill: "dash", skills: ["dash", "doubleJump", "speedy"] },
    ],
    ["owned skills with none selected", { ...BEGINNING, skills: ["dash", "speedy"] }],
    ["acknowledged beginning", { ...BEGINNING, openingSeen: true, skills: [] }],
    ["every zone unlocked from the beginning", { ...BEGINNING, allZonesUnlocked: true }],
    ["a stand only Unlock all zones opens", { ...at("built"), allZonesUnlocked: true } as Progress],
    ["some tips seen", { ...at("start"), seenTips: ["controls", "powerUp:dash"] } as Progress],
    [
      "every tip seen",
      {
        ...BEGINNING,
        seenTips: TIP_IDS.flatMap((id): SeenTip[] =>
          id === "powerUp" ? SKILL_IDS.map((skill) => `powerUp:${skill}` as const) : [id],
        ),
      },
    ],
    [
      "a remembered zone introduction",
      { ...at("start"), seenZoneIntros: ["test-zone"] } as Progress,
    ],
    ["the first zone, nothing completed", at("start")],
    ["a zone past the fork, the first completed", at("built", ["start"])],
    ["back on the first zone, both completed", at("start", ["start", "built"])],
  ])("round-trips %s", (_, progress) => {
    const encoded = encodeSave(FORMAT, progress);
    expect(encoded.ok && loadSave(FORMAT, encoded.value)).toEqual({
      save: progress,
      status: "loaded",
    });
  });

  it.each([
    ["missing active selection", stored({ activeSkill: undefined, at: "beginning" })],
    ["unowned active selection", stored({ activeSkill: "dash", at: "beginning" })],
    ["unknown active selection", stored({ activeSkill: "fly", at: "beginning" })],
    ["missing skills", stored({ at: "beginning", skills: undefined })],
    ["missing gift visit", stored({ at: "beginning", giftVisit: undefined })],
    ["unknown gift zone", stored({ at: "beginning", giftVisit: { seed: 1, zone: "missing" } })],
    ["invalid gift seed", stored({ at: "beginning", giftVisit: { seed: -1, zone: "test-zone" } })],
    ["invalid journey gifts", stored({ at: "beginning", journeyGiftSkills: ["dash", "dash"] })],
    ["missing zone unlock", stored({ allZonesUnlocked: undefined, at: "beginning" })],
    ["unknown skill", stored({ activeSkill: "dash", at: "beginning", skills: ["dash", "fly"] })],
    ["duplicate skill", stored({ activeSkill: "dash", at: "beginning", skills: ["dash", "dash"] })],
    [
      "missing opening acknowledgement",
      stored({ activeSkill: null, at: "beginning", openingSeen: undefined }),
    ],
    [
      "invalid opening acknowledgement",
      stored({ activeSkill: null, at: "beginning", openingSeen: "yes" }),
    ],
    [
      "missing introduction list",
      stored({ at: "map", completed: [], seenZoneIntros: undefined, stand: "start" }),
    ],
    [
      "unknown introduction",
      stored({ at: "map", completed: [], seenZoneIntros: ["unknown"], stand: "start" }),
    ],
    [
      "duplicate introduction",
      stored({
        at: "map",
        completed: [],
        seenZoneIntros: ["test-zone", "test-zone"],
        stand: "start",
      }),
    ],
    ["missing seen tips", stored({ at: "beginning", seenTips: undefined })],
    ["unknown seen tip", stored({ at: "beginning", seenTips: ["jump"] })],
    ["duplicate seen tip", stored({ at: "beginning", seenTips: ["doors", "doors"] })],
    ["a power-up tip without its skill", stored({ at: "beginning", seenTips: ["powerUp"] })],
    ["a power-up tip of an unknown skill", stored({ at: "beginning", seenTips: ["powerUp:fly"] })],
    ["a skill on another tip", stored({ at: "beginning", seenTips: ["doors:dash"] })],
    ["no place", stored({})],
    ["seen tips that are not a list", stored({ at: "beginning", seenTips: "doors" })],
    ["skills that are not a list", stored({ at: "beginning", skills: "dash" })],
    ["a gift visit that is not a record", stored({ at: "beginning", giftVisit: 3 })],
    [
      "a fractional gift seed",
      stored({ at: "beginning", giftVisit: { seed: 1.5, zone: "test-zone" } }),
    ],
    [
      "a gift seed past 32 bits",
      stored({ at: "beginning", giftVisit: { seed: 2 ** 32, zone: "test-zone" } }),
    ],
    ["missing journey gifts", stored({ at: "beginning", journeyGiftSkills: undefined })],
    ["an unknown journey gift", stored({ at: "beginning", journeyGiftSkills: ["fly"] })],
    [
      "an invalid zone unlock on the map",
      stored({ allZonesUnlocked: 1, at: "map", completed: [], stand: "start" }),
    ],
    [
      "a duplicate skill on the map",
      stored({ at: "map", completed: [], skills: ["dash", "dash"], stand: "start" }),
    ],
    ["a stand that is not a name", stored({ at: "map", completed: [], stand: 3 })],
    [
      "an introduction that is not a name",
      stored({ at: "map", completed: [], seenZoneIntros: [3], stand: "start" }),
    ],
    [
      "recent chunks that are not a record",
      stored({ at: "map", completed: [], recent: ["a"], stand: "start" }),
    ],
    [
      "recent chunks of an unknown zone",
      stored({ at: "map", completed: [], recent: { missing: [] }, stand: "start" }),
    ],
    [
      "recent chunks that are not lists of names",
      stored({ at: "map", completed: [], recent: { "test-zone": [[3]] }, stand: "start" }),
    ],
    [
      "more recent entries than are kept",
      stored({
        at: "map",
        completed: [],
        recent: { "test-zone": Array.from({ length: RECENT_STAGES + 1 }, () => []) },
        stand: "start",
      }),
    ],
    ["not JSON", "{not json"],
    ["no version", JSON.stringify({ at: "map", completed: [], stand: "start" })],
    ["version 1", stored({ at: "map", route: ["start"] }, 1)],
    ["version 2", stored({ at: "map", route: ["start"], seed: 7 }, 2)],
    [
      "the previous version, before seen tips",
      stored(
        { at: "map", completed: [], seenTips: undefined, stand: "start" },
        PROGRESS_VERSION - 1,
      ),
    ],
    ["an unknown place", stored({ at: "shop", completed: [], stand: "start" })],
    [
      "completed zones that are not a list",
      stored({ at: "map", completed: "start", stand: "start" }),
    ],
    ["a completed zone that is not a name", stored({ at: "map", completed: [3], stand: "start" })],
    ["no stand", stored({ at: "map", completed: [] })],
    ["a stand not yet open", stored({ at: "map", completed: [], stand: "built" })],
    ["a stand on a fork", stored({ at: "map", completed: ["start"], stand: "fork" })],
    ["a stand on a path not built", stored({ at: "map", completed: ["start"], stand: "unbuilt" })],
    ["a stand that no longer exists", stored({ at: "map", completed: [], stand: "moved" })],
    ["a zone that no longer exists", stored({ at: "map", completed: ["start"], stand: "gone" })],
    ["a completed zone not open", stored({ at: "map", completed: ["built"], stand: "start" })],
    [
      "a completed zone named twice",
      stored({ at: "map", completed: ["start", "start"], stand: "start" }),
    ],
  ])("starts from the beginning on a save with %s", (_, raw) => {
    expect(loadSave(FORMAT, raw)).toMatchObject({ save: BEGINNING, status: "corrupt" });
  });

  it("knows every tip TEXT.tips words", () => {
    expect([...TIP_IDS].sort()).toEqual(Object.keys(TEXT.tips).sort());
  });

  it("resets a save in the current shape that the previous version wrote", () => {
    const fields = { at: "map", completed: [], stand: "start" };
    expect(loadSave(FORMAT, stored(fields))).toMatchObject({ status: "loaded" });
    expect(loadSave(FORMAT, stored(fields, PROGRESS_VERSION - 1))).toMatchObject({
      save: BEGINNING,
      status: "corrupt",
    });
  });

  it("leaves a later version's save alone and starts from the beginning", () => {
    const raw = stored({ at: "map", completed: [], stand: "start" }, PROGRESS_VERSION + 1);
    expect(loadSave(FORMAT, raw)).toMatchObject({ save: BEGINNING, status: "newer" });
  });

  it.each<[string, object]>([
    ["a stand that is not open", at("built")],
    ["a completed zone named twice", at("start", ["start", "start"])],
    ["a completed zone not open", at("start", ["built"])],
    ["a duplicate skill", { ...BEGINNING, skills: ["dash", "dash"] }],
    ["an unknown skill", { ...BEGINNING, skills: ["fly"] }],
    ["an unowned active skill", { ...BEGINNING, activeSkill: "dash" }],
    ["a duplicate seen tip", { ...BEGINNING, seenTips: ["doors", "doors"] }],
    ["a duplicate journey gift", { ...BEGINNING, journeyGiftSkills: ["dash", "dash"] }],
    ["an unknown gift zone", { ...BEGINNING, giftVisit: { seed: 1, zone: "missing" } }],
    ["an unknown introduction", { ...at("start"), seenZoneIntros: ["unknown"] }],
    ["a duplicate introduction", { ...at("start"), seenZoneIntros: ["test-zone", "test-zone"] }],
    ["recent chunks of an unknown zone", { ...at("start"), recent: { missing: [] } }],
  ])("refuses to store %s", (_, progress) => {
    expect(encodeSave(FORMAT, progress as Progress).ok).toBe(false);
  });

  it("drops a beginning's map fields, unknown recent chunk ids and an empty recent record", () => {
    const format = progressFormat(MAP, ZONE_KEYS, new Set(["known"]));
    const map = { at: "map", completed: [], stand: "start" };
    expect(
      loadSave(format, stored({ at: "beginning", completed: ["start"], stand: "built" })),
    ).toEqual({ save: BEGINNING, status: "loaded" });
    expect(
      loadSave(format, stored({ ...map, recent: { "test-zone": [["known", "gone"]] } })),
    ).toEqual({ save: { ...at("start"), recent: { "test-zone": [["known"]] } }, status: "loaded" });
    expect(loadSave(format, stored({ ...map, recent: {} }))).toEqual({
      save: at("start"),
      status: "loaded",
    });
  });

  it("takes the game's map start, nothing completed, as a place to stand", () => {
    expect(encodeSave(progressFormat(ZONE_MAP, RECIPES, new Set()), at(ZONE_MAP.start)).ok).toBe(
      true,
    );
  });
});

describe("built cityscape progress", () => {
  const plans = RECIPES;
  const format = progressFormat(ZONE_MAP, plans, new Set());

  const stages = ZONE_MAP.destinations[0]!.stages;
  it.each([
    { completed: stages.slice(0, 1), stand: stages[0], unlocked: stages.slice(0, 2) },
    { completed: stages.slice(0, -1), stand: stages.at(-1)!, unlocked: stages },
    { completed: stages, stand: stages[0], unlocked: stages },
  ])(
    "keeps current-format progress at $stand with $completed completed",
    ({ completed, stand, unlocked }) => {
      const progress = {
        ...BEGINNING,
        activeSkill: null,
        allZonesUnlocked: false,
        at: "map" as const,
        completed,
        openingSeen: true,
        seenTips: [],
        seenZoneIntros: [],
        skills: [],
        stand,
      };
      const loaded = loadSave(format, JSON.stringify({ ...progress, version: PROGRESS_VERSION }));
      expect(loaded).toEqual({ save: progress, status: "loaded" });
      const encoded = encodeSave(format, loaded.save);
      expect(encoded.ok).toBe(true);
      if (!encoded.ok) {
        throw new Error("Expected valid cityscape progress");
      }
      const reopened = loadSave(format, encoded.value);
      expect(reopened).toEqual(loaded);
      if (reopened.save.at !== "map") {
        throw new Error("Expected saved map progress");
      }
      expect(
        destinationSelection(
          new Set(Object.keys(plans)),
          ZONE_MAP,
          openMap(ZONE_MAP, new Set(reopened.save.completed)),
          destinationForStage(ZONE_MAP, reopened.save.stand),
        ),
      ).toEqual({ kind: "choose", latest: unlocked.at(-1), stages: unlocked });
    },
  );
});
