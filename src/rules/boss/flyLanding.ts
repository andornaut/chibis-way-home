import { clampFromMinimum, lerp } from "@andornaut/game-kit/runtime/numbers";
import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";

import { collisionCandidates, EDGE, sameRect } from "../../core/index.ts";
import type { ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import {
  type BehaviourPlatformFrame,
  type BehaviourWorld,
  fixedObject,
  flightAxis,
  sweptFrame,
} from "./behaviourReach.ts";
import {
  contacts,
  hazardReach,
  movingObstacles,
  obstacles,
  supportContact,
  supportedLanding,
  supports,
} from "./landingContact.ts";

export { supportContact, supportedLanding } from "./landingContact.ts";

// Candidates use complete body support and the original encounter's horizontal leash.
// What a chosen landing keeps away from: no landing with its centre within the distance of the
// centre and its support within the distance, in height, of the feet or of the support below
// them.
export interface LandingAvoid {
  // The top of the nearest support under the feet, if any.
  readonly below?: number;
  readonly centre: number;
  readonly distance: number;
  readonly feet: number;
}

// Whether a support top at `y` lies within the keep-away's height.
function avoidsHeight(avoid: LandingAvoid, y: number): boolean {
  return (
    Math.abs(y - avoid.feet) < avoid.distance ||
    (avoid.below !== undefined && Math.abs(y - avoid.below) < avoid.distance)
  );
}

export function avoidsLanding(avoid: LandingAvoid, object: ObjectLayout, at: Point): boolean {
  return (
    avoidsHeight(avoid, at.y + object.height) &&
    Math.abs(at.x + object.width / 2 - avoid.centre) < avoid.distance
  );
}

function landingRoute(
  preferred: Point | undefined,
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
  avoid?: LandingAvoid,
): readonly Point[] | undefined {
  const distance = object.behaviour!.pursuit!.distance;
  const routes: { readonly points: readonly Point[]; readonly length: number }[] = [];
  const moving = movingObstacles(object, world);
  const reach = hazardReach(object, world);
  for (const support of supports(object, world)) {
    const low = Math.max(support.x, object.origin.x - distance);
    const high = Math.min(support.x + support.width - object.width, object.origin.x + distance);
    if (high < low) {
      continue;
    }
    const y = support.y - object.height;
    const body = { height: object.height, width: high - low + object.width, x: low, y };
    let intervals: readonly (readonly [number, number])[] = [[low, high]];
    const remove = (from: number, to: number) => {
      intervals = intervals.flatMap(([left, right]) =>
        from >= right || to <= left
          ? [[left, right] as const]
          : [
              ...(from >= left ? [[left, from] as const] : []),
              ...(to <= right ? [[to, right] as const] : []),
            ],
      );
    };
    const cut = (rect: Rect) => {
      if (rect.y < support.y && rect.y + rect.height > y) {
        remove(rect.x - object.width, rect.x + rect.width);
      }
    };
    for (const rect of collisionCandidates(world.solids, body)) {
      cut(rect);
    }
    for (const rect of moving) {
      cut(rect);
    }
    if (avoid && avoidsHeight(avoid, support.y)) {
      // The body left x range whose centre lies within the distance of the avoided centre.
      const middle = avoid.centre - object.width / 2;
      remove(middle - avoid.distance, middle + avoid.distance);
    }
    for (const [left, right] of intervals) {
      if (
        preferred &&
        (Math.abs(preferred.y - y) > EDGE ||
          preferred.x < left - EDGE ||
          preferred.x > right + EDGE)
      ) {
        continue;
      }
      const target = preferred ?? { x: clampFromMinimum(left, right, at.x), y };
      if (!supportedLanding(object, world, target)) {
        continue;
      }
      for (const axis of ["x", "y"] as const) {
        const across = axis === "x" ? "y" : "x";
        const via = { ...at, [axis]: target[axis] };
        if (
          Math.abs(flightAxis(object, world, at, axis, via[axis]) - via[axis]) > EDGE ||
          Math.abs(flightAxis(object, world, via, across, target[across]) - target[across]) > EDGE
        ) {
          continue;
        }
        if (
          [sweptFrame(object, at, via), sweptFrame(object, via, target)].some((sweep) =>
            reach.some((rect) => rectsOverlap(sweep, rect)),
          )
        ) {
          continue;
        }
        const points = [via, target].filter((point, index, all) => {
          const previous = index === 0 ? at : all[index - 1]!;
          return Math.hypot(point.x - previous.x, point.y - previous.y) > EDGE;
        });
        routes.push({ length: Math.abs(at.x - target.x) + Math.abs(at.y - target.y), points });
      }
    }
  }
  routes.sort(
    (a, b) =>
      a.length - b.length ||
      (a.points.at(-1)?.x ?? at.x) - (b.points.at(-1)?.x ?? at.x) ||
      (a.points.at(-1)?.y ?? at.y) - (b.points.at(-1)?.y ?? at.y),
  );
  return routes[0]?.points;
}

export function flyLandingRoute(
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
  avoid?: LandingAvoid,
): readonly Point[] | undefined {
  return landingRoute(undefined, object, world, at, avoid);
}

// A selected refuge uses the same supported-perch and two-axis clipping proof.
export function flyLandingPath(
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
  target: Point,
): readonly Point[] | undefined {
  return landingRoute(target, object, world, at);
}

// A perched flyer lifts to a cruise height before crossing to a supported target and descending
// onto it, so it never slides along its support. Each leg is single-axis, clipped like flight and
// clear of hazards.
export function liftedLandingPath(
  object: ObjectLayout,
  world: BehaviourWorld,
  cruise: number,
  at: Point,
  target: Point,
): readonly Point[] | undefined {
  if (!supportedLanding(object, world, target)) {
    return undefined;
  }
  const crossing = Math.abs(at.x - target.x) > EDGE;
  const points = [
    ...(crossing && at.y > cruise + EDGE ? [{ x: at.x, y: cruise }] : []),
    ...(crossing ? [{ x: target.x, y: Math.min(at.y, cruise) }] : []),
    target,
  ];
  let from = at;
  for (const to of points) {
    const axis = Math.abs(to.x - from.x) > EDGE ? "x" : "y";
    const sweep = sweptFrame(object, from, to);
    if (
      Math.abs(flightAxis(object, world, from, axis, to[axis]) - to[axis]) > EDGE ||
      hazardReach(object, world).some((rect) => rectsOverlap(sweep, rect))
    ) {
      return undefined;
    }
    from = to;
  }
  return points;
}

interface PendingLandingProof {
  readonly at: Point;
  readonly avoid?: LandingAvoid;
  readonly hazards: NonNullable<BehaviourWorld["hazards"]>;
  readonly platforms: NonNullable<BehaviourWorld["platforms"]>;
  readonly solids: readonly Rect[];
}

export interface FlyLandingState {
  // What the nearest landing keeps away from, fixed once a landing is chosen.
  readonly avoid?: LandingAvoid;
  readonly pending?: PendingLandingProof;
  readonly status: "moving" | "pending" | "supported";
  readonly speed: number;
  readonly support?: {
    readonly owner?: ObjectLayout;
    readonly rect: Rect;
    readonly localX: number;
  };
}

// Failed proofs are reusable only while actual support and hazard geometry remains unchanged.
export function proveFlyLanding(
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
  state: FlyLandingState,
): { readonly points?: readonly Point[]; readonly state: FlyLandingState } {
  const kept = { ...(state.avoid && { avoid: state.avoid }), speed: state.speed };
  if (
    supportContact(object, world, at) &&
    !(state.avoid && avoidsLanding(state.avoid, object, at))
  ) {
    return { state: { ...kept, status: "supported" } };
  }
  const pending = state.pending;
  const platforms = world.platforms ?? [];
  const hazards = world.hazards ?? [];
  const dynamicHazards = hazards.some(({ owner }) => owner !== object && !fixedObject(owner));
  if (
    !dynamicHazards &&
    pending &&
    pending.at.x === at.x &&
    pending.at.y === at.y &&
    pending.avoid?.centre === state.avoid?.centre &&
    pending.avoid?.feet === state.avoid?.feet &&
    pending.avoid?.below === state.avoid?.below &&
    pending.solids === world.solids &&
    pending.platforms.length === platforms.length &&
    pending.hazards.length === hazards.length &&
    pending.platforms.every(
      (item, i) =>
        item.owner === platforms[i]!.owner &&
        item.collision === platforms[i]!.collision &&
        sameRect(item.rect, platforms[i]!.rect),
    ) &&
    pending.hazards.every(
      (item, i) => item.owner === hazards[i]!.owner && sameRect(item.rect, hazards[i]!.rect),
    )
  ) {
    return { state };
  }
  const points = flyLandingRoute(object, world, at, state.avoid);
  if (points) {
    return { points, state: { ...kept, status: "moving" } };
  }
  return {
    state: {
      pending: {
        at,
        ...(state.avoid && { avoid: state.avoid }),
        // Only the identity and rect are compared; occupancy samplers stay out of state.
        hazards: hazards.map(({ owner, rect }) => ({ owner, rect: { ...rect } })),
        platforms: platforms.map((item) => ({ ...item, rect: { ...item.rect } })),
        solids: world.solids,
      },
      ...kept,
      status: "pending",
    },
  };
}

function sampledPlatforms(
  world: BehaviourWorld,
  offset: number,
  seconds: number,
): readonly BehaviourPlatformFrame[] | undefined {
  const frame = world.traversalFrame;
  if (!frame) {
    return world.platforms?.map(({ collision, owner, rect }) => ({
      after: rect,
      before: rect,
      collision,
      owner,
    }));
  }
  const start = frame.timeSeconds + offset;
  if (frame.sample && seconds > 0) {
    return frame.crumbling?.unknown(start).length ? undefined : frame.sample(start, seconds);
  }
  // Zero-duration snapshots use resolved current-frame chords, not predictive intervals.
  if (seconds === 0 && (offset < -EDGE || offset > frame.dtSeconds + EDGE)) {
    return undefined;
  }
  if (offset < -EDGE || offset + seconds > frame.dtSeconds + EDGE) {
    return frame.platforms.length === 0 ? [] : undefined;
  }
  const at = (platform: BehaviourPlatformFrame, time: number): Rect => {
    const segments = platform.segments ?? [
      {
        endSeconds: frame.timeSeconds + frame.dtSeconds,
        from: platform.before,
        startSeconds: frame.timeSeconds,
        to: platform.after,
      },
    ];
    const leg = segments.find(({ endSeconds }) => endSeconds >= time) ?? segments.at(-1);
    if (!leg) {
      return platform.before;
    }
    const fraction = Math.max(
      0,
      Math.min(1, (time - leg.startSeconds) / (leg.endSeconds - leg.startSeconds || 1)),
    );
    return {
      ...leg.from,
      x: lerp(leg.from.x, leg.to.x, fraction),
      y: lerp(leg.from.y, leg.to.y, fraction),
    };
  };
  return frame.platforms.map((platform) => ({
    ...platform,
    after: at(platform, start + seconds),
    before: at(platform, start),
    ...(platform.segments && {
      segments: platform.segments
        .filter((leg) => leg.endSeconds > start && leg.startSeconds < start + seconds)
        .map((leg) => ({
          endSeconds: Math.min(start + seconds, leg.endSeconds),
          from: at(platform, Math.max(start, leg.startSeconds)),
          startSeconds: Math.max(start, leg.startSeconds),
          to: at(platform, Math.min(start + seconds, leg.endSeconds)),
        })),
    }),
  }));
}

// A missing dynamic sample is unknown geometry, never a stationary perch.
export function landingWorldAt(world: BehaviourWorld, offset: number): BehaviourWorld | undefined {
  const platforms = sampledPlatforms(world, offset, 0);
  if (world.traversalFrame && !platforms) {
    return undefined;
  }
  return {
    ...world,
    platforms: (platforms ?? []).map(({ before, collision, owner }) => ({
      collision,
      owner,
      rect: before,
    })),
  };
}

export function landingSupport(
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
): FlyLandingState["support"] {
  if (!supportContact(object, world, at)) {
    return undefined;
  }
  // The support under most of the hitbox carries the body; a platform wins a tie.
  let best: { owner?: ObjectLayout; rect: Rect } | undefined;
  let most = EDGE;
  for (const { owner, rect } of (world.platforms ?? []).filter(({ owner }) => owner !== object)) {
    const contact = contacts(object, at, rect);
    if (contact > most) {
      best = { owner, rect };
      most = contact;
    }
  }
  for (const rect of world.solids) {
    const contact = contacts(object, at, rect);
    if (contact > most) {
      best = { rect };
      most = contact;
    }
  }
  return best
    ? { ...(best.owner && { owner: best.owner }), localX: at.x - best.rect.x, rect: best.rect }
    : undefined;
}

// Carry follows the actual support chords and validates every swept body interval.
export function carryLandingSupport(
  object: ObjectLayout,
  world: BehaviourWorld,
  offset: number,
  seconds: number,
  at: Point,
  support: NonNullable<FlyLandingState["support"]>,
): {
  readonly at: Point;
  readonly supported: boolean;
  readonly points: readonly {
    readonly at: Point;
    readonly seconds: number;
  }[];
} {
  const platforms = sampledPlatforms(world, offset, seconds);
  const beforeWorld = landingWorldAt(world, offset);
  const failure = { at, points: [], supported: false } as const;
  if (!beforeWorld || !supportContact(object, beforeWorld, at)) {
    return failure;
  }
  if (!support.owner) {
    if (!world.solids.includes(support.rect)) {
      return failure;
    }
    return { at, points: [{ at, seconds }], supported: true };
  }
  const platform = platforms?.find(({ owner }) => owner === support.owner);
  if (
    !platform ||
    Math.abs(at.x - platform.before.x - support.localX) > EDGE ||
    Math.abs(at.y + object.height - platform.before.y) > EDGE
  ) {
    return failure;
  }
  const start = (world.traversalFrame?.timeSeconds ?? 0) + offset;
  const legs = platform.segments?.length
    ? platform.segments
    : [
        {
          endSeconds: start + seconds,
          from: platform.before,
          startSeconds: start,
          to: platform.after,
        },
      ];
  let current = at;
  const points: { at: Point; seconds: number }[] = [];
  for (const leg of legs) {
    const end = leg.endSeconds - (world.traversalFrame?.timeSeconds ?? 0);
    const snapshot = landingWorldAt(world, end);
    if (!snapshot) {
      return { at: current, points, supported: false };
    }
    const target = { x: leg.to.x + support.localX, y: leg.to.y - object.height };
    const sweep = sweptFrame(object, current, target);
    const withoutCarrier = {
      ...snapshot,
      platforms: (snapshot.platforms ?? []).filter(({ owner }) => owner !== support.owner),
    };
    if (
      obstacles(object, withoutCarrier, sweep).some((rect) => rectsOverlap(sweep, rect)) ||
      !supportContact(object, snapshot, target)
    ) {
      return { at: current, points, supported: false };
    }
    current = target;
    points.push({ at: current, seconds: end - offset });
  }
  return { at: current, points, supported: true };
}
