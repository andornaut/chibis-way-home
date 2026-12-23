// The evade playtest: a skill-free Chibi controller that gets through an arena past its boss by
// its routes and refuges, and walks out once the boss is behind him or the chase ends. It moves
// with run, jump and flutter only (no Dash or double jump), decides every DECIDE_SECONDS from
// what Chibi sees, and sees the boss BOSS_FAIRNESS's reaction delay late: its body, facing,
// pursuit and visible tell, never its scorer, plan, timers or seed. The boss's distance to a spot
// is its own movement map's path distance there, unbounded where its body does not fit or its
// map has no path. Policy, first match wins:
// 0. The boss behind him (its body centre left of his feet by a tile) and beyond THREAT_TILES,
//    with a path to the exit on his map clear of the boss: head for the exit.
// 1. At a countering refuge the engaged boss cannot reach: hold.
// 2. A visible tell: one of the attack's named dodges (BOSS_FAIRNESS). A retreat, beyond
//    THREAT_TILES where the attack names one and the loop leads away from the boss, follows the
//    loop on his map; otherwise its first named dodge other than retreat, by the shared scripts.
// 3. The engaged boss within THREAT_TILES of Chibi, or closing faster than his walk: head for the
//    waypoint, on any route or refuge, that maximizes the boss's distance minus his.
// 4. Otherwise: keep moving round the loop away from the boss, or toward a countering refuge, by
//    the same score over the loop's and refuges' next waypoints. A refuge the boss can reach is a
//    waypoint, never a place to wait.
// A route's open end is a target only where the boss cannot reach it, and an unreached target is
// kept while the boss is farther from it than he is. Ties go to the nearer waypoint, then the
// route id. Once the chase ends he walks to the exit on his movement map, waiting while anything
// thrown is in flight or the boss ahead threatens him as in rule 3.
// A run needs a switch: a move to another route or refuge, or a change of level on the loop (he
// lands at one loop waypoint row after standing at another while following the loop).
// He aims for a waypoint where he can stand nearest it on its row, and scores the boss there by
// its least distance to that point and the points either side where its body would touch his.
// He moves only by his map (evadeFollow.ts): a jump leg holds its actual full-jump profile, then
// replans from physical support if a landing interrupts its witness. A walk without an edge stays
// on its span.
import { clampIndex } from "@andornaut/game-kit/runtime/arrays";
import { modulo } from "@andornaut/game-kit/runtime/numbers";
import { type Rect, rectsOverlap } from "@andornaut/game-kit/runtime/rect";
import { type AirNodeId, airPath, locateAir } from "@andornaut/game-kit/runtime/terrain/airMap";
import {
  locate,
  type MapMask,
  type MovementMap,
  type NodeRef,
  pathTo,
} from "@andornaut/game-kit/runtime/terrain/movementMap";

import { type AgentSample, centre, traceRecorder } from "../ai/index.ts";
import { EDGE, STEP_SECONDS } from "../core/index.ts";
import { ARENA_COUNTERS } from "../data/arenas/index.ts";
import { BOSS_FAIRNESS } from "../data/bossFairness.ts";
import { TILE } from "../data/screen.ts";
import type {
  AntagonistKind,
  ArenaRoute,
  BirdTuning,
  Point,
  TilePoint,
  ZoneLayout,
} from "../data/types/index.ts";
import { SKILL_PROFILES } from "../progress/index.ts";
import { birdBox, startBird } from "../rules/bird/index.ts";
import { type BehaviourObserver, currentScreen, type MapSupport } from "../rules/boss/index.ts";
import {
  preparedZone,
  startZone,
  stepZone,
  stepZoneObserved,
  type ZoneInput,
  type ZoneState,
} from "../rules/zone/index.ts";
import {
  activateAll,
  bossSample,
  type BossTick,
  hitboxAt,
  standingAt,
  supportWorld,
  zoneTraceLine,
} from "../sim/index.ts";
import { type ArenaCase, type ArenaMaps, isLoop, pixelOf } from "./arenas.ts";
import { DODGES, type DodgeView } from "./dodges.ts";
import { ORDINARY } from "./encounterLayouts.ts";
import { bossMaps } from "./evadeBossMaps.ts";
import {
  bottomCentre,
  boundaryInput,
  createRouteFollower,
  type EvadeControllerFailure,
  landing,
  launchStepSafe,
  mapDistance,
  standingPoint,
  STILL,
  touchesBoss,
} from "./evadeFollow.ts";
import {
  completedGoalHold,
  createRouteProgress,
  dispatchRoute,
  type RouteProgressGoal,
  type RouteSelectionContext,
} from "./evadeProgress.ts";
import { createProjectileAvoidance, type ProjectileFrame } from "./evadeProjectileAvoidance.ts";
import {
  observeProjectiles,
  type ProjectileGravityByEmitter,
  projectileGravityModels,
} from "./evadeProjectiles.ts";

export const EVADE_SEEDS: readonly number[] = [0, 1, 2, 3];
// entry: the boss acquires Chibi as he enters; mid: as he stands mid-arena on the loop, at its
// waypoint nearest the middle column beyond the threat distance of the boss's spawn.
export type EvadeStart = "entry" | "mid";
export const EVADE_STARTS: readonly EvadeStart[] = ["entry", "mid"];

export function observeProjectileFrame(
  tuning: BirdTuning,
  layout: ZoneLayout,
  gravityByEmitter: ProjectileGravityByEmitter,
  zone: ZoneState,
): ProjectileFrame {
  const area = layout.areas[zone.area]!;
  return {
    observation: observeProjectiles(
      {
        gravityByEmitter,
        observer: birdBox(tuning, zone.bird),
        world: { ...supportWorld(layout, zone), view: currentScreen(tuning, area, zone.bird) },
      },
      zone.transients,
    ),
    tick: zone.steps,
  };
}
// From the boss first acquiring him, he reaches the exit alive within this long.
export const EVADE_LIMIT_SECONDS = 60;
// In at least `runs` of an arena's runs, the exit comes `seconds` or more later than the
// boss-free walk: the same controller from the same start and seed with the boss removed.
export const EVADE_SLOWED = { runs: 6, seconds: 2 } as const;
const DECIDE_SECONDS = 0.1;
const THREAT_TILES = 6;
// A dodge that has not seen its attack end stops after this long.
const DODGE_LIMIT_SECONDS = 6;
const KEEP_TILES = 3;
const AVOID_TILES = 1;

const ticksOf = (seconds: number) => Math.round(seconds / STEP_SECONDS);

export interface EvadeRun {
  readonly controllerFailure?: EvadeControllerFailure;
  // Seconds from the start to the boss first acquiring him, and from then to the exit.
  readonly acquired?: number;
  readonly death?: string;
  readonly ended?: { readonly cause: string; readonly seconds: number };
  readonly exit?: number;
  // The boss-free walk's seconds from the start to the exit.
  readonly free?: number;
  // Changes of level while following the loop.
  readonly levels: number;
  readonly problems: readonly string[];
  readonly seed: number;
  readonly start: EvadeStart;
  readonly switches: number;
  readonly trace: string;
  readonly work: number;
}

interface Target {
  readonly index: number;
  readonly route: ArenaRoute;
}

// A dodge: a shared script, or a retreat that follows the loop on his map.
interface Dodge {
  readonly attack: string;
  readonly boss: string;
  ended?: number;
  readonly retreat?: true;
  readonly script?: (view: DodgeView) => ZoneInput;
  readonly started: number;
}

export interface EvadeContext {
  readonly found: ArenaCase;
  readonly layout: ZoneLayout;
  readonly maps: ArenaMaps;
  readonly observers?: {
    readonly boss?: BehaviourObserver;
    readonly free?: BehaviourObserver;
  };
}

export function stepEvade(
  observer: BehaviourObserver | undefined,
  layout: ZoneLayout,
  input: ZoneInput,
  zone: ZoneState,
): ZoneState {
  const maps = preparedZone(layout);
  if (!observer) {
    return stepZone(maps, SKILL_PROFILES, ORDINARY, layout, STEP_SECONDS, input, zone);
  }
  const step = stepZoneObserved(maps, SKILL_PROFILES, ORDINARY, layout, STEP_SECONDS, input, zone);
  step.observations.forEach((observation) => observer.record(observation));
  return step.zone;
}

// The layout with every boss removed, for the boss-free walk.
function bossFree(context: EvadeContext): ZoneLayout {
  const { layout, maps } = context;
  const bosses = new Set(maps.encounter.bosses);
  const area = layout.areas[layout.start.area]!;
  return {
    ...layout,
    areas: {
      ...layout.areas,
      [layout.start.area]: {
        ...area,
        objects: area.objects.filter((object) => !bosses.has(object)),
      },
    },
  };
}

// One evade run of the arena from a start and zone seed, with its boss-free walk.
export function evadeRun(context: EvadeContext, start: EvadeStart, seed: number): EvadeRun {
  const free = evadeWalk(context.observers?.free, context, bossFree(context), start, seed);
  const run = evadeWalk(context.observers?.boss, context, context.layout, start, seed);
  return {
    ...run,
    ...(free.cleared !== undefined && { free: free.cleared }),
    problems: [...run.problems, ...free.problems.map((problem) => `boss-free walk: ${problem}`)],
    work: run.work + free.work,
  };
}

function evadeWalk(
  observer: BehaviourObserver | undefined,
  context: EvadeContext,
  layout: ZoneLayout,
  start: EvadeStart,
  seed: number,
): EvadeRun & { readonly cleared?: number } {
  const { found, maps } = context;
  const { arena } = found;
  const chibi: MovementMap<MapSupport> = maps.chibi;
  const area = layout.areas[layout.start.area]!;
  const fairness = BOSS_FAIRNESS[arena.boss]!;
  const counters = ARENA_COUNTERS[arena.boss as AntagonistKind] ?? [];
  const delay = ticksOf(fairness.reactionDelaySeconds);
  const decide = ticksOf(DECIDE_SECONDS);
  const bosses = bossMaps(maps);
  const loop = [...arena.routes].sort((a, b) => (a.id < b.id ? -1 : 1)).find(isLoop)!;
  const routes = [...arena.routes].sort((a, b) => (a.id < b.id ? -1 : 1));
  const recorder = traceRecorder({ retain: false });

  let zone = activateAll(startZone(ORDINARY, layout, seed));
  if (start === "mid") {
    // The loop waypoint nearest the arena's middle column that lies beyond the threat distance
    // of every boss's spawn, of the entry and outside every refuge, so he starts on the move in
    // the boss's reach rather than where the entry run would take him.
    const entry = area.entries[layout.start.entry]!;
    const clear = (point: Point) =>
      Math.hypot(point.x - entry.x, point.y - entry.y) > THREAT_TILES * TILE &&
      maps.encounter.bosses.every((object) => {
        const x = object.origin.x + object.width / 2;
        const y = object.origin.y + object.height / 2;
        return Math.hypot(point.x - x, point.y - y) > THREAT_TILES * TILE;
      });
    const sheltered = ({ col, row }: { col: number; row: number }) =>
      arena.refuges.some(
        ({ at, width }) => row === at.row && col >= at.col && col <= at.col + width,
      );
    const middle = [...loop.waypoints]
      .filter((point) => clear(pixelOf(point)) && !sheltered(point))
      .sort((a, b) => Math.abs(a.col - 30) - Math.abs(b.col - 30) || a.row - b.row)[0];
    if (!middle) {
      throw new Error(`Arena ${arena.id} has no loop waypoint clear of its boss`);
    }
    zone = { ...zone, bird: startBird(ORDINARY, pixelOf(middle)) };
  }

  const history: BossTick[] = [];
  const projectileHistory: ProjectileFrame[] = [];
  const gravityByEmitter = projectileGravityModels(area.objects);
  // Each countering refuge as a one-waypoint route at its middle; a move between routes or
  // refuges is a switch. He starts on the loop.
  const refuges: ArenaRoute[] = arena.refuges.flatMap(({ at, kind, width }, index) =>
    counters.includes(kind)
      ? [{ id: `refuge-${index}`, waypoints: [{ col: at.col + width / 2, row: at.row }] }]
      : [],
  );
  let switches = 0;
  let levels = 0;
  const loopRows = new Set(loop.waypoints.map(({ row }) => row));
  let level: number | undefined;
  let waiting = false;
  let target: Target = { index: 0, route: loop };
  const aim = (next: Target) => {
    if (next.route.id !== target.route.id) {
      switches++;
    }
    target = next;
  };
  let hold = false;
  let routeSelection: { readonly arrived: boolean; readonly threatened: boolean } | undefined;
  let exiting = false;
  let dodge: Dodge | undefined;
  let lastDodgeEnd = -1;
  const follower = createRouteFollower(ORDINARY, STEP_SECONDS, chibi, maps.encounter.terrain);
  let ended: { cause: string; tick: number } | undefined;
  const problems: string[] = [];
  let launchProblem: string | undefined;
  let controllerFailure: EvadeControllerFailure | undefined;
  let death: string | undefined;
  let acquired: number | undefined;
  let cleared: number | undefined;
  let work = 0;

  const box = () => birdBox(ORDINARY, zone.bird);
  // Chibi's map without the spans and legs from which his body could touch the boss's body as he
  // last saw it, padded by AVOID_TILES except through solid terrain, his own span aside.
  let avoiding: MapMask = maps.mask;
  let observedBody: Rect | undefined;
  const avoid = (boss: AgentSample | undefined) => {
    observedBody = boss && { height: boss.height, width: boss.width, ...boss.at };
    if (!boss) {
      avoiding = maps.mask;
      return;
    }
    const pad = AVOID_TILES * TILE;
    const body = { height: boss.height, width: boss.width, ...boss.at };
    const own = here()?.node;
    const width = chibi.profile.body.width;
    const height = chibi.profile.body.height;
    const terrain = maps.encounter.terrain.world.solids;
    avoiding = {
      edge: (id, seconds) =>
        !touchesBoss(terrain, pad, body, chibi.edges[id]!.sweep) && maps.mask.edge(id, seconds),
      key: `avoid:${Math.round(body.x / TILE)}:${Math.round(body.y / TILE)}:${own ?? -1}`,
      node: (id) => {
        const node = chibi.nodes[id]!;
        const span = {
          height,
          width: node.right - node.left + width,
          x: node.left,
          y: node.y - height,
        };
        return maps.mask.node(id) && (id === own || !touchesBoss(terrain, pad, body, span));
      },
    };
  };
  const here = () => locate(chibi, box());
  const chibiDistance = (point: Point): number => {
    const ref = here();
    return ref ? mapDistance(chibi, avoiding, ref, point) : Infinity;
  };
  const solids = maps.encounter.terrain.world.solids;
  const projectileAvoidance = createProjectileAvoidance(ORDINARY, STEP_SECONDS, decide, delay, {
    ledges: maps.encounter.terrain.area.colliders
      .filter(({ kind }) => kind === "ledge")
      .map(({ before }) => before),
    solids,
  });
  const preparationHazards = maps.encounter.terrain.hazards.map(({ rect }) => rect);
  const safePreparationStep = (from: number, to: number, move: -1 | 0 | 1) => {
    const body = { ...box(), x: from };
    const input = { jumpHeld: false, move, useHeld: false };
    return (
      boundaryInput(
        { backX: area.backX, canExit: Boolean(ended) || exiting, exitX: area.exitX },
        body,
        input,
      ).move === move &&
      launchStepSafe(solids, preparationHazards, AVOID_TILES * TILE, observedBody, body, from, to)
    );
  };
  const objectOf = (boss: AgentSample) => area.objects[Number(boss.id.split(":")[1])]!;
  // Where each boss was last located on its map, for while it is airborne off its nodes.
  const groundRefs = new Map<string, NodeRef>();
  const airNodes = new Map<string, AirNodeId>();
  // The boss's path distance to a feet point on its own map: unbounded where its body does not
  // fit, a ground boss cannot stand or its map has no path, and
  // zero before it has first been located.
  const bossDistance = (boss: AgentSample, point: Point): number => {
    const own = bosses.get(objectOf(boss))!;
    const body = {
      height: boss.height - 2 * EDGE,
      width: boss.width - 2 * EDGE,
      x: point.x - boss.width / 2 + EDGE,
      y: point.y - boss.height + EDGE,
    };
    if (solids.some((solid) => rectsOverlap(solid, body))) {
      return Infinity;
    }
    if (own.kind === "ground") {
      if (!standingAt(own.map, point)) {
        return Infinity;
      }
      const hitbox = hitboxAt(own.map, boss.at.x, boss.at.y);
      const found = locate(own.map, hitbox) ?? landing(own.map, hitbox);
      if (found) {
        groundRefs.set(boss.id, found);
      }
      const ref = groundRefs.get(boss.id);
      return ref ? mapDistance(own.map, own.mask, ref, point) : 0;
    }
    const found = locateAir(own.map, { height: boss.height, width: boss.width, ...boss.at });
    if (found !== undefined) {
      airNodes.set(boss.id, found);
    }
    const from = airNodes.get(boss.id);
    if (from === undefined) {
      return 0;
    }
    // Air goals measure from the body's centre.
    const goal = { point: { x: point.x, y: point.y - boss.height / 2 }, radius: TILE };
    const path = airPath(own.map, own.mask, from, goal);
    return path ? path.seconds * own.speed : Infinity;
  };
  const stands = new Map<string, Point>();
  const standOf = (point: TilePoint): Point => {
    const key = `${point.col},${point.row}`;
    const found = stands.get(key) ?? standingPoint(chibi, pixelOf(point));
    stands.set(key, found);
    return found;
  };
  const waypointPixel = ({ index, route }: Target) => standOf(route.waypoints[index]!);
  // The boss's distance to touching him at a feet point: the least of its distances to that point
  // and to the points either side where its body would just overlap his, so a post beside him
  // does not hide him from a boss standing on his side of it.
  const bossReach = (boss: AgentSample, point: Point): number => {
    const half = (boss.width + ORDINARY.width) / 2 - EDGE;
    return Math.min(
      ...[-half, 0, half].map((dx) => bossDistance(boss, { x: point.x + dx, y: point.y })),
    );
  };
  // Waypoints of a loop, its closing repeat left out.
  const loopLength = (route: ArenaRoute) => route.waypoints.length - (isLoop(route) ? 1 : 0);
  const step = (route: ArenaRoute, index: number, by: 1 | -1) => {
    const count = loopLength(route);
    if (isLoop(route)) {
      return modulo(count, index + by);
    }
    return clampIndex(count, index + by);
  };

  // Moves along Chibi's map toward a feet point: an edge's witness commands once he stands in
  // its launch range, otherwise a walk toward the range that never leaves his span except by an
  // edge, whose proof keeps clear of static hazards.
  const follow = (goal: Point | undefined): ZoneInput => {
    if (controllerFailure) {
      return STILL;
    }
    const result = follower.step(safePreparationStep, {
      areaWidth: area.width,
      bird: zone.bird,
      goal,
      mask: avoiding,
    });
    launchProblem = result.problem;
    if (result.kind === "unknown" || result.kind === "unsafe" || result.kind === "unsupported") {
      controllerFailure = { kind: result.kind, problem: result.problem };
    }
    return result.input;
  };

  const progressGoal = (point: Point): RouteProgressGoal | undefined => {
    const half = chibi.profile.body.width / 2;
    const node = chibi.nodes.find(
      (node) =>
        point.x - half >= node.left - EDGE &&
        point.x - half <= node.right + EDGE &&
        Math.abs(point.y - node.y) <= EDGE,
    );
    return node && { point, support: node.supportId };
  };
  const goalsByRoute = new Map(
    [...routes, ...refuges].map((route) => [
      route,
      route.waypoints.map((point) => progressGoal(standOf(point))),
    ]),
  );
  const progress = createRouteProgress(
    [...goalsByRoute.values()].flatMap((goals) => goals.flatMap((goal) => (goal ? [goal] : []))),
  );
  const waypointGoal = ({ index, route }: Target) => goalsByRoute.get(route)?.[index];
  const actualProgress = (ref: NodeRef | undefined): RouteProgressGoal | undefined => {
    const body = box();
    const node = ref && chibi.nodes[ref.node];
    const fullSupport =
      node &&
      zone.bird.grounded &&
      maps.encounter.terrain.area.colliders.some(
        ({ after, before, supportId }) =>
          before.x === after.x &&
          before.y === after.y &&
          before.width === after.width &&
          before.height === after.height &&
          supportId === node.supportId &&
          Math.abs(body.y + body.height - before.y) <= EDGE &&
          body.x >= before.x - EDGE &&
          body.x + body.width <= before.x + before.width + EDGE,
      );
    return fullSupport ? { point: bottomCentre(body), support: node.supportId } : undefined;
  };

  // Each route's next waypoints: those either side of its waypoint nearest Chibi on his map, and
  // that one unless he stands at it. The one maximizing the boss's distance minus his wins, ties
  // by his distance then route id; a waypoint he stands at counts only when the boss cannot reach
  // it. Under threat the best wins outright: he neither keeps an unreached target nor passes over
  // a waypoint already visited, so he can turn back; the kept margin alone holds his target.
  const escapeTarget = (
    context: RouteSelectionContext,
    origin: NodeRef | undefined,
    among: readonly ArenaRoute[],
    boss: AgentSample,
  ): Target | undefined => {
    const actual = context === "reaction" ? undefined : actualProgress(origin);
    if (context !== "reaction") {
      progress.observe(actual);
    }
    // He keeps an unreached target while the boss stays farther from it than he is, so a leg
    // that starts by walking away from it, such as to a jump's launch, is not abandoned.
    if (context !== "threat" && among.includes(target.route)) {
      const goal = waypointPixel(target);
      const mine = chibiDistance(goal);
      if (context === "reaction") {
        if (mine >= 2 * TILE && mine < bossReach(boss, goal)) {
          return target;
        }
      } else {
        const physical = waypointGoal(target);
        if (mine < Infinity && physical !== undefined && !progress.arrived(actual, physical)) {
          if (mine < bossReach(boss, goal)) {
            return target;
          }
          progress.reset();
        }
      }
    }
    const candidates: { chibi: number; score: number; target: Target }[] = [];
    for (const route of among) {
      const count = loopLength(route);
      const mine = Array.from({ length: count }, (_, index) =>
        chibiDistance(standOf(route.waypoints[index]!)),
      );
      const nearest = mine.indexOf(Math.min(...mine));
      if (mine[nearest] === Infinity) {
        continue;
      }
      for (const index of new Set([nearest, step(route, nearest, 1), step(route, nearest, -1)])) {
        const theirs = bossReach(boss, standOf(route.waypoints[index]!));
        // A route's open end leads nowhere but back past the boss, so it is a target only
        // where the boss cannot reach it.
        const end = !isLoop(route) && (index === 0 || index === count - 1);
        if (
          mine[index] === Infinity ||
          (theirs !== Infinity && (mine[index]! < 2 * TILE || (end && route.waypoints.length > 1)))
        ) {
          continue;
        }
        // The current target keeps a margin, so near-equal scores do not flip him back and forth.
        const kept = target.route === route && target.index === index ? KEEP_TILES * TILE : 0;
        const score = theirs - mine[index]! + kept;
        candidates.push({ chibi: mine[index]!, score, target: { index, route } });
      }
    }
    candidates.sort((a, b) => (a.score > b.score ? -1 : a.score < b.score ? 1 : a.chibi - b.chibi));
    return context !== "ordinary"
      ? candidates[0]?.target
      : progress.select(
          context,
          candidates.map(({ target }) => ({
            goal: waypointGoal(target),
            value: target,
          })),
        );
  };

  // The countering refuge he stands in, if the boss cannot reach him there.
  const shelter = (boss: AgentSample): ArenaRoute | undefined => {
    const feet = bottomCentre(box());
    if (!zone.bird.grounded) {
      return undefined;
    }
    const index = arena.refuges.findIndex(
      ({ at, kind, width }) =>
        counters.includes(kind) &&
        feet.x >= at.col * TILE - EDGE &&
        feet.x <= (at.col + width) * TILE + EDGE &&
        Math.abs(feet.y - at.row * TILE) <= TILE / 2 &&
        unreachable(boss, feet),
    );
    return refuges.find(({ id }) => id === `refuge-${index}`);
  };
  // No feet point on his row from which the boss's body would overlap his reaches its map.
  const unreachable = (boss: AgentSample, feet: Point) => {
    const half = (boss.width + ORDINARY.width) / 2 - EDGE;
    for (let dx = -half; dx <= half; dx += TILE / 4) {
      if (bossDistance(boss, { x: feet.x + dx, y: feet.y }) !== Infinity) {
        return false;
      }
    }
    return true;
  };

  // The boss's closing speed on Chibi over the decision interval, both bodies as he saw them.
  const closingSpeed = (boss: AgentSample, observed: BossTick, before: BossTick | undefined) => {
    const prior = before?.agents.find(({ id }) => id === boss.id);
    if (!prior || before!.tick >= observed.tick) {
      return 0;
    }
    const apart = (agent: AgentSample, sample: BossTick) => {
      const a = centre(agent);
      const b = centre(sample.target);
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    return (
      (apart(prior, before!) - apart(boss, observed)) /
      ((observed.tick - before!.tick) * STEP_SECONDS)
    );
  };

  // 0. The boss behind him beyond THREAT_TILES and a path to the exit seam on his map clear of it.
  const exitSeam: Point = { x: area.width - 2 * TILE, y: arena.exit.row * TILE };
  const exitPoint: Point = { x: area.width + 4 * TILE, y: arena.exit.row * TILE };
  const exitClear = (boss: AgentSample | undefined) => {
    const feet = bottomCentre(box());
    const seen = boss && centre(boss);
    if (
      seen &&
      (seen.x > feet.x - TILE ||
        Math.hypot(seen.x - feet.x, seen.y - (feet.y - ORDINARY.height / 2)) <= THREAT_TILES * TILE)
    ) {
      return false;
    }
    const ref = here();
    // Airborne, off his map's spans, he keeps the last verdict.
    if (!ref) {
      return exiting;
    }
    return pathTo(chibi, avoiding, ref, { point: exitSeam, radius: TILE }) !== undefined;
  };
  // He follows his map to the exit seam, then walks out past it.
  const toExit = () => follow(bottomCentre(box()).x >= exitSeam.x - TILE ? exitPoint : exitSeam);

  const choose = (tick: number) => {
    routeSelection = undefined;
    const observed = history[Math.max(0, history.length - 1 - delay)];
    const before = history[Math.max(0, history.length - 1 - delay - decide)];
    const boss = observed?.agents[0];
    avoid(boss);
    exiting = exitClear(boss);
    if (exiting || !boss) {
      progress.enter("exit");
      hold = false;
      return;
    }
    const engaged = boss.pursuit === "engaged";
    // 1. Sheltered from the engaged boss.
    const refuge = engaged ? shelter(boss) : undefined;
    if (refuge) {
      progress.enter("shelter");
      aim({ index: 0, route: refuge });
      hold = true;
      return;
    }
    hold = false;
    const feet = bottomCentre(box());
    const now = centre(boss);
    const gap = Math.hypot(now.x - feet.x, now.y - (feet.y - ORDINARY.height / 2));
    // 2. A visible tell, first seen after any dodge ended: beyond the threat distance, a retreat
    // round the loop where the attack names one and the loop's best next waypoint lies farther
    // from the boss than from him, otherwise its first named dodge other than retreat.
    const attack = boss.attack;
    const dodges = attack?.phase === "tell" ? fairness.dodges[attack.id] : undefined;
    if (dodges && dodges.length > 0 && observed!.tick > lastDodgeEnd) {
      progress.enter("reaction");
      const away = escapeTarget("reaction", undefined, [loop], boss);
      const leads =
        away !== undefined &&
        bossReach(boss, waypointPixel(away)) > chibiDistance(waypointPixel(away));
      const scripted = dodges.find((name) => name !== "retreat");
      if (dodges.includes("retreat") && (!scripted || (gap > THREAT_TILES * TILE && leads))) {
        if (away) {
          aim(away);
        }
        dodge = { attack: attack!.id, boss: boss.id, retreat: true, started: tick };
      } else {
        dodge = { attack: attack!.id, boss: boss.id, script: DODGES[scripted!](), started: tick };
        follower.reset();
      }
      return;
    }
    // Ordinary target selection is not evaluated in flight or without a map origin.
    // The follower still executes its witness or recovers actual partial contact.
    const origin = zone.bird.grounded ? here() : undefined;
    if (!origin) {
      return;
    }
    const closing = closingSpeed(boss, observed!, before);
    // 3. Threatened: the best waypoint anywhere.
    const threatened = engaged && (gap <= THREAT_TILES * TILE || closing > ORDINARY.walkSpeed);
    progress.enter("ordinary");
    if (threatened) {
      const next = escapeTarget("threat", origin, [...routes, ...refuges], boss);
      if (next) {
        aim(next);
        return;
      }
    }
    // 4. Keep moving round the loop away from the boss, or toward a countering refuge: the next
    // waypoint by the same score.
    const next = escapeTarget("ordinary", origin, [loop, ...refuges], boss);
    if (next) {
      aim(next);
    } else {
      const physical = waypointGoal(target);
      routeSelection = {
        arrived: physical !== undefined && progress.arrived(actualProgress(origin), physical),
        threatened,
      };
    }
  };

  // A retreat follows the loop's best next waypoint on his map, re-aimed each decision.
  const retreat = () => {
    const observed = history[Math.max(0, history.length - 1 - delay)];
    const boss = observed?.agents.find(({ id }) => id === dodge!.boss);
    if (boss) {
      avoid(boss);
      const away = escapeTarget("reaction", undefined, [loop], boss);
      if (away) {
        aim(away);
      }
    }
  };

  const holdInput = (projectilesKnown: boolean): ZoneInput => {
    const ref = here();
    const goal = waypointGoal(target);
    const node = ref && chibi.nodes[ref.node];
    const goalNode =
      goal &&
      chibi.nodes.find(
        (node) =>
          node.supportId === goal.support &&
          Math.abs(node.y - goal.point.y) <= EDGE &&
          goal.point.x - ORDINARY.width / 2 >= node.left - EDGE &&
          goal.point.x - ORDINARY.width / 2 <= node.right + EDGE,
      );
    const result =
      node && goal
        ? completedGoalHold(ORDINARY, STEP_SECONDS, maps.encounter.terrain, safePreparationStep, {
            bird: zone.bird,
            bounds: { backX: area.backX, exitX: area.exitX },
            goal,
            maskValid: goalNode !== undefined && avoiding.node(goalNode.id),
            node,
            projectilesKnown,
          })
        : { kind: "unsafe" as const, problem: "completed-goal hold lost its actual support" };
    if (result.kind === "hold") {
      return result.input;
    }
    controllerFailure = result;
    launchProblem = result.problem;
    return STILL;
  };

  const limit = ticksOf(EVADE_LIMIT_SECONDS);
  const free = maps.encounter.bosses.every((object) => !area.objects.includes(object));
  for (let tick = 0; ; tick++) {
    if (zone.death) {
      death = `${zone.death.reason} at ${(tick * STEP_SECONDS).toFixed(2)} s`;
      problems.push(`death: ${death}`);
      break;
    }
    if (zone.cleared) {
      cleared = tick * STEP_SECONDS;
      if (!free && acquired === undefined) {
        problems.push("left the arena before the boss acquired him");
      }
      break;
    }
    if (zone.turnedBack) {
      problems.push("turned back out of the entry");
      break;
    }
    if (tick - (acquired ?? 0) >= limit) {
      problems.push(
        free || acquired !== undefined
          ? `no exit within ${EVADE_LIMIT_SECONDS} s`
          : `the boss never acquired him in ${EVADE_LIMIT_SECONDS} s`,
      );
      break;
    }
    const projectileFrame = projectileAvoidance.observe(
      zone.steps,
      projectileHistory[Math.max(0, projectileHistory.length - 1 - delay)],
    );
    const observedProjectiles = projectileFrame?.observation;
    const observedProjectilePresence =
      observedProjectiles !== undefined &&
      (observedProjectiles.kind === "unknown" || observedProjectiles.projectiles.length > 0);
    let input: ZoneInput;
    if (ended) {
      dodge = undefined;
      // He sets out once his delayed visible-projectile observation is clear.
      // He waits while the boss, as he saw it, lies ahead within THREAT_TILES or closes faster
      // than his walk.
      const observed = history[Math.max(0, history.length - 1 - delay)];
      const seen = observed?.agents[0];
      if (tick % decide === 0) {
        avoid(seen);
        const feet = bottomCentre(box());
        const ahead = seen && centre(seen);
        waiting =
          ahead !== undefined &&
          ahead.x > feet.x - TILE &&
          (Math.hypot(ahead.x - feet.x, ahead.y - feet.y) <= THREAT_TILES * TILE ||
            closingSpeed(
              seen!,
              observed!,
              history[Math.max(0, history.length - 1 - delay - decide)],
            ) > ORDINARY.walkSpeed);
      }
      input = waiting || observedProjectilePresence ? follow(undefined) : toExit();
    } else {
      if (!dodge && tick % decide === 0) {
        choose(tick);
      } else if (dodge?.retreat && tick % decide === 0) {
        retreat();
      }
      if (dodge?.retreat) {
        input = follow(waypointPixel(target));
      } else if (dodge?.script) {
        follower.reset();
        const latest = history.at(-1)?.agents.find(({ id }) => id === dodge!.boss);
        input = latest
          ? dodge.script!({
              boss: latest,
              seconds: (tick - dodge.started) * STEP_SECONDS,
              target: history.at(-1)!.target,
            })
          : STILL;
      } else {
        input = dispatchRoute(
          {
            exit: () => {
              routeSelection = undefined;
              return toExit();
            },
            follow: () => follow(waypointPixel(target)),
            hold: () => holdInput(observedProjectiles?.kind === "known"),
            shelter: () => follow(undefined),
            unknown: () => {
              controllerFailure = {
                kind: "unknown",
                problem: "no eligible observed escape target",
              };
              launchProblem = controllerFailure.problem;
              return STILL;
            },
          },
          {
            arrived: routeSelection?.arrived ?? false,
            exiting,
            onward: routeSelection === undefined,
            sheltered: hold,
            threatened: routeSelection?.threatened ?? false,
          },
        );
      }
    }
    const projectileInput = projectileAvoidance(
      safePreparationStep,
      {
        bird: zone.bird,
        frame: projectileFrame,
        guard: (body, requested) =>
          boundaryInput(
            { backX: area.backX, canExit: Boolean(ended) || exiting, exitX: area.exitX },
            body,
            requested,
          ),
        support: () => {
          const ref = here();
          const node = ref && chibi.nodes[ref.node];
          return node?.kind === "static" && node.deps.length === 0 ? node : undefined;
        },
        tick: zone.steps,
      },
      input,
    );
    if (observedProjectiles?.kind === "unknown") {
      controllerFailure = observedProjectiles;
      launchProblem = observedProjectiles.problem;
    }
    if (projectileInput.problem) {
      controllerFailure = projectileInput.controllerFailure;
      launchProblem = projectileInput.problem;
    }
    if (projectileInput.override) {
      routeSelection = undefined;
      progress.reset();
      follower.reset();
    }
    input = projectileInput.input;
    // He never turns back out of the entry, and leaves by the exit only on his way out.
    input = boundaryInput(
      { backX: area.backX, canExit: Boolean(ended) || exiting, exitX: area.exitX },
      box(),
      input,
    );
    if (launchProblem) {
      problems.push(launchProblem);
      break;
    }
    const before = zone;
    zone = stepEvade(observer, layout, input, before);
    recorder.record(zoneTraceLine(layout, STEP_SECONDS, before, zone));
    work++;
    const sample = bossSample(ORDINARY, layout, tick, zone);
    if (acquired === undefined && sample.agents.some(({ pursuit }) => pursuit === "engaged")) {
      acquired = tick;
    }
    history.push(sample);
    projectileHistory.push(observeProjectileFrame(ORDINARY, layout, gravityByEmitter, zone));
    if (history.length > 2 * (delay + decide) + 2) {
      history.shift();
      projectileHistory.shift();
    }
    if (dodge) {
      const latest = sample.agents.find(({ id }) => id === dodge!.boss);
      if (
        dodge.ended === undefined &&
        (latest?.attack?.id !== dodge.attack || latest.pursuit !== "engaged")
      ) {
        dodge.ended = tick;
      }
      if (dodge.ended !== undefined || tick - dodge.started >= ticksOf(DODGE_LIMIT_SECONDS)) {
        dodge = undefined;
        lastDodgeEnd = tick;
        follower.reset();
      }
    }
    // A change of level on the loop: grounded at a loop waypoint row other than the last one.
    if (!ended && !exiting && target.route === loop && zone.bird.grounded) {
      const row = Math.round(bottomCentre(box()).y / TILE);
      if (loopRows.has(row) && Math.abs(bottomCentre(box()).y - row * TILE) <= EDGE) {
        if (level !== undefined && row !== level) {
          levels++;
        }
        level = row;
      }
    }
    if (!ended && zone.escapes.length > 0) {
      const gaveUp = sample.agents.some(({ gaveUp }) => gaveUp);
      ended = { cause: gaveUp ? "give-up" : zone.escapes[0]!.cause, tick };
      follower.reset();
    }
  }
  if (!free && !death && switches === 0 && levels === 0) {
    problems.push("no route switch or loop level change");
  }
  return {
    ...(controllerFailure && { controllerFailure }),
    ...(acquired !== undefined && { acquired: acquired * STEP_SECONDS }),
    ...(cleared !== undefined && { cleared }),
    ...(death && { death }),
    ...(ended && { ended: { cause: ended.cause, seconds: ended.tick * STEP_SECONDS } }),
    ...(cleared !== undefined &&
      acquired !== undefined && { exit: cleared - acquired * STEP_SECONDS }),
    levels,
    problems,
    seed,
    start,
    switches,
    trace: recorder.hash(),
    work,
  };
}

// Every evade run of the arena: each start for each seed.
export function evadeRuns(context: EvadeContext): EvadeRun[] {
  return EVADE_STARTS.flatMap((start) => EVADE_SEEDS.map((seed) => evadeRun(context, start, seed)));
}
