import { describe, expect, it } from "vitest";

import { BIRD_FRAME } from "../assets/index.ts";
import { STEP_SECONDS } from "../core/index.ts";
import { SKILL_PROFILES } from "../progress/index.ts";
import { effectiveHazardPhase } from "../rules/boss/effectiveCollision.ts";
import { phaseFollowerTag } from "../rules/boss/phaseSource.ts";
import { timedHazardRect } from "../rules/boss/timedHazard.ts";
import { composePair } from "../rules/stage/modules.ts";
import { zoneLayout } from "../rules/stage/tiles.ts";
import { CHUNK_LIBRARY } from "../rules/stage/zonePlans.ts";
import {
  preparedZone,
  startZone,
  stepZone,
  type ZoneInput,
  type ZoneState,
} from "../rules/zone/zone.ts";
import {
  requiredRouteObservation,
  requiredRouteTargetReached,
  surfaceAt,
  zoneSurfaces,
} from "../sim/index.ts";
import { CATALOGUE, HITBOXES, TILESETS } from "../testing/art.ts";
import { chunkThemePlan } from "../testing/chunkWalkCases.ts";
import { BIRD } from "./bird.ts";
import { CERTIFIED_LISTS } from "./certified/index.ts";
import { CHARACTERS } from "./characters.ts";
import { MODULE_RULES, MODULES, PAIR_GRADES } from "./modules/index.ts";
import { CROSSWALK_SECONDS } from "./obstacleBehaviours.ts";
import { REACH } from "./reach.ts";
import { TILE } from "./screen.ts";
import { ZONE_FRAMES } from "./zoneFrames.ts";

const ordinary = { ...BIRD, doubleJump: false };
delete ordinary.dash;
const idle = { jumpHeld: false, move: 0, useHeld: false } as const;
const CYCLE_SECONDS = Object.values(CROSSWALK_SECONDS).reduce((sum: number, s) => sum + s, 0);
const PAIR = "blue-city-planter--crosswalk";
// User-approved route-budget exception for the crosswalk over the ordinary 600 ticks: the route
// proof below measured this many ticks from chunk entry to the exit.
const CROSSWALK_ROUTE_TICKS = 731;

function fixture() {
  const { chunk, id, route } = composePair(
    { frame: ZONE_FRAMES.blue, grades: PAIR_GRADES, rules: MODULE_RULES, zone: "blue" },
    MODULES["city-planter"]!,
    MODULES.crosswalk!,
  );
  const plan = chunkThemePlan(
    { fills: { door: [], event: [] }, theme: "city-streets" },
    CHUNK_LIBRARY,
    chunk,
  );
  const layout = zoneLayout(TILE, BIRD_FRAME, CATALOGUE, HITBOXES, TILESETS, new Set(), plan);
  const area = layout.areas[layout.start.area]!;
  const strip = area.objects.findIndex(({ character }) => character === "crosswalk-strip");
  const signal = area.objects.findIndex(({ character }) => character === "crosswalk-signal");
  const object = area.objects[strip]!;
  return {
    area,
    chunk,
    id,
    layout,
    object,
    rect: timedHazardRect(object, object.origin),
    route,
    signal,
    strip,
  };
}

type Fixture = ReturnType<typeof fixture>;
const tagOf = (f: Fixture, zone: ZoneState) =>
  phaseFollowerTag(f.object, zone.behaviours[f.strip], f.area.objects[f.signal]!);
const overlapsStrip = ({ rect }: Fixture, zone: ZoneState) =>
  zone.bird.x < rect.x + rect.width &&
  zone.bird.x + ordinary.width > rect.x &&
  zone.bird.y + ordinary.height > rect.y;
const step = (f: Fixture, zone: ZoneState, input: ZoneInput) =>
  stepZone(preparedZone(f.layout), SKILL_PROFILES, ordinary, f.layout, STEP_SECONDS, input, zone);
// Toward goal, jumping where the terrain ahead rises above his feet.
function toward(f: Fixture, zone: ZoneState, goal: number, jump: { until: number }, tick: number) {
  const move: ZoneInput["move"] =
    Math.abs(goal - zone.bird.x) <= 2 ? 0 : goal > zone.bird.x ? 1 : -1;
  const feet = zone.bird.y + ordinary.height;
  const ahead = move > 0 ? zone.bird.x + ordinary.width + TILE : zone.bird.x - TILE;
  const rising = f.chunk.solids.some(
    ({ col, cols, row }) =>
      move !== 0 &&
      row * TILE < feet - 1e-6 &&
      (move > 0
        ? col * TILE > zone.bird.x && col * TILE <= ahead
        : (col + cols) * TILE < zone.bird.x + ordinary.width && (col + cols) * TILE >= ahead),
  );
  if (zone.bird.grounded && rising && tick >= jump.until) {
    jump.until = tick + 8;
  }
  return { ...idle, jumpHeld: tick < jump.until, move };
}

describe("crosswalk module", () => {
  const crosswalk = MODULES.crosswalk!;
  const strip = crosswalk.objects.find(({ character }) => character === "crosswalk-strip")!;
  const cols = strip.cols ?? CHARACTERS["crosswalk-strip"]!.cols;

  it("lays its strip on the road between flat kerbs, too wide to jump", () => {
    const road = crosswalk.solids.find(({ col, cols: width }) => col === 0 && width === 30)!;
    expect(road.row).toBe(strip.row + 1);
    expect(cols).toBeGreaterThan(REACH.gap);
    expect(Math.min(strip.col, MODULE_RULES.cols - strip.col - cols)).toBeGreaterThanOrEqual(4);
  });

  it("leaves time to cross in walk and to finish from the middle in warning", () => {
    const speed = BIRD.walkSpeed / TILE;
    expect(CROSSWALK_SECONDS.inactive).toBeGreaterThanOrEqual((cols + 2 + REACH.hop) / speed);
    expect(CROSSWALK_SECONDS.warning).toBeGreaterThanOrEqual((cols / 2 + 2) / speed);
  });

  it("follows only the planter, a half with nothing timed or moving", () => {
    expect(MODULES["city-planter"]!.objects).toEqual([]);
    const grades = Object.values(MODULES)
      .filter(({ sides, zones }) => sides.includes("left") && zones.includes("blue"))
      .map(({ id }) => [id, PAIR_GRADES[`${id}--crosswalk`]]);
    expect(grades.filter(([, grade]) => grade !== 5)).toEqual([["city-planter", undefined]]);
    const blue = CERTIFIED_LISTS.find(({ zone }) => zone === "blue")!;
    const pairs = blue.entries.filter(({ modules }) => modules?.includes("crosswalk"));
    expect(pairs.filter(({ id }) => id !== PAIR)).toEqual([]);
  });

  it("lands on the planter, waits on the near kerb for Walk and exits safely", () => {
    const f = fixture();
    expect(f.id).toBe(PAIR);
    const planter = { at: { col: 14, row: 77 } };
    expect(f.route.targets).toContainEqual(planter);
    const surfaces = zoneSurfaces(ordinary, f.layout);
    const target = surfaceAt(TILE, surfaces, f.layout.start.area, planter.at);
    expect(target).toBeDefined();
    const kerb = f.rect.x - ordinary.width - TILE;
    const exitGoal = f.chunk.cols * TILE;
    const jump = { until: 0 };
    let zone = startZone(ordinary, f.layout, 1);
    let stage: "approach" | "wait" | "cross" = "approach";
    let planterTick: number | undefined;
    let walkTick: number | undefined;
    let sawStop = false;
    let previous = tagOf(f, zone);
    let tick = 0;
    for (; tick < 2 * CROSSWALK_ROUTE_TICKS + Math.ceil(CYCLE_SECONDS / STEP_SECONDS); tick++) {
      const tag = tagOf(f, zone);
      if (stage === "approach" && zone.bird.grounded && Math.abs(zone.bird.x - kerb) <= 2) {
        stage = "wait";
      }
      sawStop ||= stage === "wait" && tag === "stop";
      // Commit only on the observed change to Walk.
      if (stage === "wait" && sawStop && previous === "stop" && tag === "walk") {
        stage = "cross";
        walkTick = tick;
      }
      previous = tag;
      zone = step(f, zone, toward(f, zone, stage === "cross" ? exitGoal : kerb, jump, tick));
      expect(zone.death, stage).toBeUndefined();
      if (
        planterTick === undefined &&
        requiredRouteTargetReached(
          target,
          undefined,
          requiredRouteObservation(ordinary, f.layout, surfaces, zone),
        )
      ) {
        planterTick = tick + 1;
      }
      if (overlapsStrip(f, zone)) {
        expect(effectiveHazardPhase(f.object, zone.behaviours[f.strip])).not.toBe("active");
      }
      if (zone.cleared) {
        break;
      }
    }
    console.info(`${PAIR} route ticks`, { clear: tick + 1, planter: planterTick, walk: walkTick });
    expect(planterTick).toBeDefined();
    expect(walkTick).toBeDefined();
    expect(planterTick!).toBeLessThan(walkTick!);
    expect(zone.cleared).toBe(true);
    expect(tick + 1).toBeLessThanOrEqual(CROSSWALK_ROUTE_TICKS);
  });
});
