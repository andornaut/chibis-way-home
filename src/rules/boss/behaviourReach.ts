import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";

import type { RandomStreams } from "../../ai/index.ts";
import { collisionCandidates, EDGE } from "../../core/index.ts";
import type {
  AreaLayout,
  BirdTuning,
  ObjectLayout,
  Point,
  Rect,
  TargetedAttackWindow,
} from "../../data/types/index.ts";
import { birdBox, type BirdState } from "../bird/index.ts";
import type { BehaviourObservationContext } from "./behaviourObserver.ts";
import { groundSpans, spanEnd } from "./groundSpans.ts";
import type { PursuitGroundMap } from "./movementMaps.ts";
import type { TimedHazardSampler } from "./timedHazard.ts";

interface BehaviourPlatform {
  readonly collision: "ledge" | "solid";
  readonly owner: ObjectLayout;
  readonly rect: Rect;
}
export interface BehaviourPlatformFrame {
  readonly after: Rect;
  readonly before: Rect;
  readonly collision: "ledge" | "solid";
  readonly owner: ObjectLayout;
  readonly segments?: readonly {
    readonly endSeconds: number;
    readonly from: Rect;
    readonly startSeconds: number;
    readonly to: Rect;
  }[];
}

// Crumbling collider presence for predictions: a phase key for plan caches, and the support
// volumes whose presence is unknown for a tick starting at timeSeconds.
export interface CrumblingPrediction {
  readonly key: string;
  readonly unknown: (timeSeconds: number) => readonly Rect[];
}

// The moving supports' frames over a later interval of the tick's horizon, each clipped to the
// interval; undefined where their future is unknown. Equal arguments return equal frames.
export type SupportSampler = (
  timeSeconds: number,
  dtSeconds: number,
) => readonly BehaviourPlatformFrame[] | undefined;

export interface BehaviourTraversalFrame {
  readonly crumbling?: CrumblingPrediction;
  readonly sample?: SupportSampler;
  readonly bounds: Rect;
  readonly dtSeconds: number;
  readonly platforms: readonly BehaviourPlatformFrame[];
  readonly timeSeconds: number;
}

export interface BehaviourWorld {
  readonly observation?: BehaviourObservationContext;
  readonly targetedAttackWindow?: TargetedAttackWindow;
  // Object-local decision streams; equal keys replay equal draws. Without them a scored
  // decision, a chase relief draw and a pace pause throw, wander is skipped, a varied flight
  // selection stays pending, and idle recovery tries only its fixed destinations, sorted.
  readonly decisions?: RandomStreams;
  readonly chunks?: AreaLayout["chunks"];
  readonly traversalFrame?: BehaviourTraversalFrame;
  readonly hazards?: readonly {
    readonly owner: ObjectLayout;
    readonly rect: Rect;
    readonly timedContacts?: TimedHazardSampler;
    // Certified occupancy through this absolute time; undefined keeps future geometry unknown.
    readonly boundsAt?: (endSeconds: number) => Rect | undefined;
  }[];
  readonly view?: Rect;
  readonly platforms?: readonly BehaviourPlatform[];
  readonly solids: readonly Rect[];
  // The object's ground pursuit map over the area's static terrain, when one is built.
  readonly groundMap?: PursuitGroundMap | undefined;
}
export type BehaviourGeometry = readonly Rect[] | BehaviourWorld;
export function behaviourWorld(geometry: BehaviourGeometry): BehaviourWorld {
  return "solids" in geometry ? geometry : { solids: geometry };
}

// An object that never moves or changes: static, with no behaviour, orbit or reaction.
export function fixedObject(object: ObjectLayout): boolean {
  return (
    object.motion.algorithm === "static" &&
    !object.behaviour &&
    !object.orbit &&
    object.reaction.kind === "none"
  );
}

// The box the object's whole frame sweeps on a straight leg between two points.
export function sweptFrame(object: ObjectLayout, from: Point, to: Point): Rect {
  return {
    height: object.height + Math.abs(to.y - from.y),
    width: object.width + Math.abs(to.x - from.x),
    x: Math.min(from.x, to.x),
    y: Math.min(from.y, to.y),
  };
}

export interface BehaviourTrack {
  readonly axis: "x" | "y";
  readonly distance: number;
  readonly origin?: Point;
}

function supportY(
  world: BehaviourWorld,
  owner: ObjectLayout,
  body: Rect,
  tolerance: number,
): number | undefined {
  let top = Infinity;
  const feet = body.y + body.height;
  const consider = (rect: Rect) => {
    if (
      rect.y >= feet - tolerance - EDGE &&
      rect.x < body.x + body.width &&
      body.x < rect.x + rect.width
    ) {
      top = Math.min(top, rect.y);
    }
  };
  for (const rect of collisionCandidates(world.solids, {
    height: Infinity,
    width: body.width,
    x: body.x,
    y: feet - tolerance - EDGE,
  })) {
    consider(rect);
  }
  for (const platform of world.platforms ?? []) {
    if (platform.owner !== owner) {
      consider(platform.rect);
    }
  }
  return top === Infinity ? undefined : top;
}

// This is a direct support/clearance query, not a path search. Spatial tolerance is data-owned.
export function targetReachable(
  tuning: BirdTuning,
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
  box: Rect,
  groundY: number,
  tolerance: number,
  track: BehaviourTrack | undefined,
  bird: BirdState,
): boolean {
  const plan = track;
  if (!plan) {
    return false;
  }
  const hers = birdBox(tuning, bird);
  const origin = plan.origin ?? object.origin;
  const low = Math.min(origin[plan.axis], origin[plan.axis] + plan.distance);
  const high = Math.max(origin[plan.axis], origin[plan.axis] + plan.distance);
  const offset = box[plan.axis] - at[plan.axis];
  const length = plan.axis === "x" ? box.width : box.height;
  if (
    hers[plan.axis] >= high + offset + length ||
    hers[plan.axis] + (plan.axis === "x" ? hers.width : hers.height) <= low + offset
  ) {
    return false;
  }
  if (plan.axis === "y") {
    if (hers.x >= box.x + box.width + tolerance || hers.x + hers.width <= box.x - tolerance) {
      return false;
    }
    const nearest = Math.max(
      low,
      Math.min(
        high,
        Math.max(
          hers.y - offset - length + EDGE,
          Math.min(at.y, hers.y + hers.height - offset - EDGE),
        ),
      ),
    );
    const sweep = {
      ...box,
      height: box.height + Math.abs(nearest - at.y),
      y: Math.min(box.y, box.y + nearest - at.y),
    };
    return (
      !collisionCandidates(world.solids, sweep).some((solid) => rectsOverlap(sweep, solid)) &&
      !(world.platforms ?? []).some(
        (platform) =>
          platform.owner !== object &&
          platform.collision === "solid" &&
          rectsOverlap(sweep, platform.rect),
      )
    );
  }
  const floor = groundY + object.height;
  const support = supportY(world, object, hers, tolerance);
  if (
    support === undefined ||
    Math.abs(support - floor) > tolerance + EDGE ||
    (bird.grounded && Math.abs(support - hers.y - hers.height) > tolerance + EDGE)
  ) {
    return false;
  }
  const baselineBox = { ...box, x: box.x - at.x, y: box.y - at.y + groundY };
  const spans = groundSpans(object, world, floor, tolerance, plan, baselineBox, true);
  for (const [left, right] of spans) {
    const from = Math.max(low, left);
    const to = Math.min(high, right);
    if (
      at.x >= from - EDGE &&
      at.x <= to + EDGE &&
      hers.x < to + baselineBox.x + box.width &&
      hers.x + hers.width > from + baselineBox.x
    ) {
      return true;
    }
  }
  return false;
}

// Stop at the edge of connected support; pursuit never adds jumping or falling physics.
export function groundPursuitEnd(
  object: ObjectLayout,
  world: BehaviourWorld,
  track: BehaviourTrack,
  at: Point,
  box: Rect,
  desired: number,
): number {
  const baseline = { ...box, x: box.x - at.x };
  return spanEnd(
    object,
    groundSpans(object, world, at.y + object.height, EDGE, track, baseline, true),
    track,
    at,
    desired,
  );
}

// Stop where the box would leave connected support, ignoring walls; without support under the
// box it does not travel.
export function groundSupportEnd(
  object: ObjectLayout,
  world: BehaviourWorld,
  track: BehaviourTrack,
  at: Point,
  box: Rect,
  desired: number,
): number {
  const baseline = { ...box, x: box.x - at.x };
  return spanEnd(
    object,
    groundSpans(object, world, at.y + object.height, EDGE, track, baseline, false),
    track,
    at,
    desired,
  );
}

// Axis-separated swept clipping prevents flight from crossing solid cover.
// A clipped physical approach can make contact before the two body centres coincide.
export function flightContactApproach(
  world: BehaviourWorld,
  object: ObjectLayout,
  at: Point,
  contact: Rect,
  target: Rect,
): Point | undefined {
  const x = target.x + target.width / 2 - contact.width / 2 - (contact.x - at.x);
  const y = target.y + target.height / 2 - contact.height / 2 - (contact.y - at.y);
  const across = { x: flightAxis(object, world, at, "x", x), y: at.y };
  const end = { x: across.x, y: flightAxis(object, world, across, "y", y) };
  const body = { ...end, height: object.height, width: object.width };
  const solids = [
    ...collisionCandidates(world.solids, body),
    ...(world.platforms ?? [])
      .filter(({ collision, owner }) => collision === "solid" && owner !== object)
      .map(({ rect }) => rect),
  ];
  if (solids.some((rect) => rectsOverlap(body, rect))) {
    return undefined;
  }
  const points = [at, across, end];
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1]!,
      to = points[index]!;
    const sweep = sweptFrame(object, from, to);
    if (
      (world.hazards ?? []).some(({ owner, rect }) => owner !== object && rectsOverlap(sweep, rect))
    ) {
      return undefined;
    }
  }
  return rectsOverlap(
    { ...contact, x: contact.x + end.x - at.x, y: contact.y + end.y - at.y },
    target,
  )
    ? end
    : undefined;
}

export function flightAxis(
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
  axis: "x" | "y",
  desired: number,
): number {
  let to = desired;
  const across = axis === "x" ? "y" : "x";
  const depth = axis === "x" ? "height" : "width";
  const length = axis === "x" ? "width" : "height";
  const start = Math.min(at[axis], desired) - EDGE;
  const extent = object[length] + Math.abs(desired - at[axis]) + 2 * EDGE;
  const sweep =
    axis === "x"
      ? { height: object.height, width: extent, x: start, y: at.y }
      : { height: extent, width: object.width, x: at.x, y: start };
  const clip = (solid: Rect) => {
    // Contact within EDGE across the travel is beside the solid, not over it.
    if (
      at[across] >= solid[across] + solid[depth] - EDGE ||
      at[across] + object[depth] <= solid[across] + EDGE
    ) {
      return;
    }
    if (desired > at[axis] && at[axis] + object[length] <= solid[axis] + EDGE) {
      to = Math.min(to, solid[axis] - object[length]);
    }
    if (desired < at[axis] && at[axis] >= solid[axis] + solid[length] - EDGE) {
      to = Math.max(to, solid[axis] + solid[length]);
    }
  };
  for (const solid of collisionCandidates(world.solids, sweep)) {
    clip(solid);
  }
  for (const platform of world.platforms ?? []) {
    if (platform.owner !== object && platform.collision === "solid") {
      clip(platform.rect);
    }
  }
  return to;
}

export function overheadFlightGoal(
  tuning: BirdTuning,
  overhead: { readonly ahead: number; readonly clearance: number },
  direction: -1 | 1,
  bird: BirdState,
  object: ObjectLayout,
): Point {
  return overheadFlightGoalForRect(overhead, direction, birdBox(tuning, bird), object);
}

export function overheadFlightGoalForRect(
  overhead: { readonly ahead: number; readonly clearance: number },
  direction: -1 | 1,
  target: Rect,
  object: ObjectLayout,
): Point {
  return {
    x: target.x + target.width / 2 + direction * overhead.ahead - object.width / 2,
    y: target.y - overhead.clearance - object.height,
  };
}

// Prove ascent before lateral travel with the same full-body swept clipping used by flight.
// The cruise is at the goal's height or, when terrain between blocks it, at the lowest higher
// altitude that clears that terrain, before descending onto the goal.
export function overheadFlightRoute(
  world: BehaviourWorld,
  object: ObjectLayout,
  at: Point,
  target: Point,
): readonly Point[] | undefined {
  const bounds = world.traversalFrame?.bounds;
  const distance = object.behaviour?.pursuit?.distance;
  if (
    !bounds ||
    distance === undefined ||
    target.x < Math.max(bounds.x, object.origin.x - distance) - EDGE ||
    target.x >
      Math.min(bounds.x + bounds.width - object.width, object.origin.x + distance) + EDGE ||
    target.y < bounds.y - EDGE ||
    target.y + object.height > bounds.y + bounds.height + EDGE
  ) {
    return undefined;
  }
  const clear = (points: readonly Point[]) =>
    points.every((to, index) => {
      if (index === 0) {
        return true;
      }
      const from = points[index - 1]!;
      const axis = from.x === to.x ? "y" : "x";
      const sweep = sweptFrame(object, from, to);
      return (
        Math.abs(flightAxis(object, world, from, axis, to[axis]) - to[axis]) <= EDGE &&
        !(world.hazards ?? []).some(
          ({ owner, rect }) => owner !== object && rectsOverlap(sweep, rect),
        )
      );
    });
  const above = { x: at.x, y: target.y };
  if (clear([at, above, target])) {
    return [above, target];
  }
  const left = Math.min(at.x, target.x);
  const span = {
    height: target.y + object.height - bounds.y,
    width: Math.abs(target.x - at.x) + object.width,
    x: left,
    y: bounds.y,
  };
  const tops = [
    ...collisionCandidates(world.solids, span),
    ...(world.platforms ?? [])
      .filter(({ collision, owner }) => collision === "solid" && owner !== object)
      .map(({ rect }) => rect),
  ]
    .filter((rect) => rectsOverlap(span, rect))
    .map((rect) => rect.y - object.height);
  const altitudes = [...new Set([at.y, ...tops])]
    .filter((y) => y < target.y - EDGE && y >= bounds.y - EDGE)
    .sort((a, b) => b - a);
  for (const y of altitudes) {
    const route = [{ x: at.x, y }, { x: target.x, y }, target];
    if (clear([at, ...route])) {
      return route;
    }
  }
  return undefined;
}
