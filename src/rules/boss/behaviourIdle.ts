import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { insideWithin } from "@andornaut/game-kit/runtime/rect";
import {
  findTraversal,
  type TraversalRequest,
  type TraversalResult,
  type TraversalSafety,
} from "@andornaut/game-kit/runtime/terrain/traversal";

import { EDGE } from "../../core/index.ts";
import { BEHAVIOUR_TRAVERSAL_SEARCH } from "../../data/behaviours.ts";
import type {
  BehaviourIdleWatchdog,
  BehaviourMotion,
  ObjectLayout,
  Point,
  Rect,
} from "../../data/types/index.ts";
import { supportedDestinations } from "./behaviourDestinations.ts";
import { mapRecoveryGoal } from "./behaviourMapPursuit.ts";
import { type BehaviourWorld, fixedObject } from "./behaviourReach.ts";
import {
  advanceTraversalTo,
  type BehaviourTraversalState,
  traversalContext,
} from "./behaviourTraversal.ts";
import type { TraversalSupport } from "./behaviourTraversalGoals.ts";
import {
  flyLandingPath,
  flyLandingRoute,
  liftedLandingPath,
  supportContact,
  supportedLanding,
} from "./flyLanding.ts";
import { supports } from "./landingContact.ts";
import { avoidsLanding, type LandingAvoid } from "./landingKeepAway.ts";

type PursuitMotion = Extract<BehaviourMotion, { kind: "pursue" }>;
type IdleStatus = TraversalResult<TraversalSupport>["status"] | "invalidated";
type Recovery =
  | {
      readonly kind: "ground";
      readonly traversal: BehaviourTraversalState;
    }
  | {
      // The lift height of a recovery that starts on support.
      readonly cruise?: number;
      readonly kind: "fly";
      readonly origin: Point;
      readonly target: Point;
    };
export interface BehaviourIdleState {
  readonly anchor: Point;
  readonly decision?: number;
  readonly seconds: number;
  readonly attemptedAt?: number;
  readonly status?: IdleStatus;
  readonly recovery?: Recovery;
}
interface IdleSegment {
  readonly start: number;
  readonly end: number;
  readonly from: Point;
  readonly to: Point;
}

export function observeIdle(
  config: BehaviourIdleWatchdog,
  seconds: number,
  segments: readonly IdleSegment[],
  prior: BehaviourIdleState,
): BehaviourIdleState {
  let state = prior,
    accounted = 0;
  for (const segment of segments) {
    const duration = Math.max(0, segment.end - segment.start);
    accounted += duration;
    if (Math.abs(segment.to.x - state.anchor.x) >= config.minMovement) {
      state = {
        anchor: segment.to,
        ...(state.decision !== undefined && { decision: state.decision }),
        seconds: 0,
        ...(state.recovery && { recovery: state.recovery, status: "found" as const }),
      };
    } else {
      state = { ...state, seconds: state.seconds + duration };
    }
  }
  return { ...state, seconds: state.seconds + Math.max(0, seconds - accounted) };
}

function groundGoal(
  config: Pick<BehaviourIdleWatchdog, "distance" | "minMovement">,
  stepDistance: number,
  object: ObjectLayout,
  world: BehaviourWorld,
  at: Point,
  target: Point,
): Rect {
  const dy = target.y - at.y;
  const radius = Math.sqrt(Math.max(0, config.distance ** 2 - dy ** 2));
  const minimum = config.minMovement;
  const support = supports(object, world).find(
    (rect) =>
      Math.abs(rect.y - target.y - object.height) <= EDGE &&
      rect.x <= target.x + EDGE &&
      rect.x + rect.width >= target.x + object.width - EDGE,
  )!;
  const bounds = world.traversalFrame!.bounds,
    leash = object.behaviour!.pursuit!.distance;
  let low = Math.max(support.x, bounds.x, object.origin.x - leash, at.x - radius);
  let high = Math.min(
    support.x + support.width - object.width,
    bounds.x + bounds.width - object.width,
    object.origin.x + leash,
    at.x + radius,
  );
  if (target.x < at.x) {
    low = Math.max(low, target.x);
    high = Math.min(high, at.x - minimum, target.x + stepDistance);
  } else if (target.x > at.x) {
    low = Math.max(low, at.x + minimum, target.x - stepDistance);
    high = Math.min(high, target.x);
  }
  return {
    height: object.height + 2 * EDGE,
    width: high - low + object.width + 2 * EDGE,
    x: low - EDGE,
    y: target.y - EDGE,
  };
}

// A mapped ground pursuer recovers towards the map position nearest Chibi (or a pace end
// there), a ground goal envelope tried once; other actors choose among seeded supported
// destinations. Native traversal validates and charges every tick before accepting the landing.
export function planIdleRecovery(
  world: BehaviourWorld,
  hers: Rect,
  object: ObjectLayout,
  motion: PursuitMotion,
  seconds: number,
  facing: -1 | 1,
  prior: BehaviourIdleState,
  at: Point,
  // A flyer's keep-away: no recovery lands inside it.
  avoid?: LandingAvoid,
): BehaviourIdleState {
  const config = object.behaviour!.idleWatchdog!;
  const pace = object.behaviour!.pursuit?.pace;
  const entry = motion.mode === "ground" && pace ? world.groundMap : undefined;
  const chosenGoal =
    entry &&
    mapRecoveryGoal(
      world,
      object,
      entry,
      { distance: pace!.distance, minMovement: config.minMovement },
      at,
      hers,
    );
  const attempted = { ...prior, attemptedAt: prior.seconds };
  if (!world.traversalFrame) {
    return { ...attempted, status: "geometry-unavailable" };
  }
  const decision = prior.decision ?? 0;
  const random = world.decisions?.(`${decision}`);
  const chosen = { ...attempted, decision: decision + 1 };
  const targets = chosenGoal
    ? [at]
    : supportedDestinations(
        (target) =>
          supportedLanding(object, world, target) &&
          !(avoid && avoidsLanding(avoid, object, target)),
        config,
        object,
        world,
        facing,
        motion.mode,
        random,
        at,
      );
  const uncertain =
    world.traversalFrame.platforms.length > 0 ||
    (world.hazards ?? []).some(({ owner }) => owner !== object && !fixedObject(owner));
  let status: IdleStatus =
    targets.length > config.maxAttempts
      ? "budget-exhausted"
      : uncertain
        ? "geometry-unavailable"
        : "unreachable";
  for (const target of targets.slice(0, config.maxAttempts)) {
    if (motion.mode === "fly") {
      // From support the flyer lifts by its own height before crossing.
      const cruise = supportContact(object, world, at)
        ? Math.min(at.y, target.y) - object.height
        : undefined;
      if (
        cruise === undefined
          ? flyLandingPath(object, world, at, target)
          : liftedLandingPath(object, world, cruise, at, target)
      ) {
        return {
          ...chosen,
          recovery: { ...(cruise !== undefined && { cruise }), kind: "fly", origin: at, target },
          status: "found",
        };
      }
      continue;
    }
    const context = traversalContext(world, seconds, object, motion);
    if (!context) {
      return { ...chosen, status: "geometry-unavailable" };
    }
    const start = { ...at, fallFromY: at.y + object.height, grounded: true, vy: 0 };
    const goal =
      chosenGoal ?? groundGoal(config, motion.speed * seconds, object, world, at, target);
    const request: TraversalRequest<TraversalSupport> = {
      ...BEHAVIOUR_TRAVERSAL_SEARCH.budget,
      goal,
      start,
      timeSeconds: world.traversalFrame.timeSeconds,
    };
    const result = findTraversal(context, request);
    if (result.status === "found") {
      return {
        ...chosen,
        recovery: {
          kind: "ground",
          traversal: {
            geometry: "",
            inputs: result.inputs,
            physical: start,
            status: "found",
            target: goal,
          },
        },
        status: "found",
      };
    }
    if (result.status !== "unreachable") {
      status = result.status;
    }
  }
  return { ...chosen, status };
}

export function advanceIdleRecovery(
  world: BehaviourWorld,
  object: ObjectLayout,
  motion: PursuitMotion,
  seconds: number,
  prior: BehaviourIdleState,
  at: Point,
  avoid?: LandingAvoid,
): {
  readonly at: Point;
  readonly idle: BehaviourIdleState;
  readonly segments: readonly IdleSegment[];
  readonly finished: boolean;
} {
  const config = object.behaviour!.idleWatchdog!;
  const recovery = prior.recovery!;
  const clear = (status: IdleStatus): BehaviourIdleState => {
    const rest = { ...prior, status };
    delete (rest as { recovery?: Recovery }).recovery;
    return rest;
  };
  if (recovery.kind === "fly") {
    let target = recovery.target;
    let path =
      recovery.cruise === undefined
        ? flyLandingPath(object, world, at, target)
        : liftedLandingPath(object, world, recovery.cruise, at, target);
    if (!path) {
      if (supportContact(object, world, at)) {
        return {
          at,
          finished: true,
          idle: clear("invalidated"),
          segments: [{ end: seconds, from: at, start: 0, to: at }],
        };
      }
      const fallback = flyLandingRoute(object, world, at, avoid)?.at(-1);
      path = fallback ? flyLandingPath(object, world, at, fallback) : undefined;
      if (fallback && path) {
        target = fallback;
      }
    }
    if (!path) {
      return {
        at,
        finished: false,
        idle: { ...prior, status: "geometry-unavailable" },
        segments: [{ end: seconds, from: at, start: 0, to: at }],
      };
    }
    const segments: IdleSegment[] = [];
    let current = at,
      time = 0;
    for (const target of path) {
      const distance = Math.hypot(target.x - current.x, target.y - current.y);
      const duration = Math.min(seconds - time, distance / motion.speed);
      const fraction = distance === 0 ? 1 : Math.min(1, (motion.speed * duration) / distance);
      const to = {
        x: lerp(current.x, target.x, fraction),
        y: lerp(current.y, target.y, fraction),
      };
      segments.push({ end: time + duration, from: current, start: time, to });
      current = to;
      time += duration;
      if (time >= seconds) {
        break;
      }
    }
    const finished =
      time < seconds ||
      (path.length > 0 &&
        Math.hypot(current.x - path.at(-1)!.x, current.y - path.at(-1)!.y) <= EDGE);
    if (time < seconds) {
      segments.push({ end: seconds, from: current, start: time, to: current });
    }
    return {
      at: current,
      finished: finished && supportContact(object, world, current),
      idle:
        finished && supportContact(object, world, current)
          ? clear(
              Math.abs(current.x - recovery.origin.x) >= config.minMovement
                ? "found"
                : "invalidated",
            )
          : { ...prior, recovery: { ...recovery, target } },
      segments,
    };
  }
  if (motion.mode !== "ground") {
    throw new Error("Ground recovery requires its authored pursuit profile");
  }
  const advanced = advanceTraversalTo(
    world,
    object,
    motion,
    seconds,
    recovery.traversal,
    recovery.traversal.target,
    at,
  );
  const traversal = advanced.traversal;
  if (!traversal || !world.traversalFrame) {
    return {
      at,
      finished: false,
      idle: { ...prior, status: "geometry-unavailable" },
      segments: [{ end: seconds, from: at, start: 0, to: at }],
    };
  }
  const timeSeconds = world.traversalFrame.timeSeconds;
  const physical = traversal.physical;
  const goal = recovery.traversal.target;
  const box = { ...physical, height: object.height, width: object.width };
  const reached = physical.grounded && insideWithin(EDGE, goal, box);
  const exhausted = traversal.inputs.length === 0 && physical.grounded && !traversal.preparation;
  const finished = (reached || exhausted) && supportContact(object, world, physical);
  const status = reached
    ? "found"
    : traversal.status === "found"
      ? "invalidated"
      : traversal.status;
  return {
    at: advanced.at,
    finished,
    idle: finished ? clear(status) : { ...prior, recovery: { ...recovery, traversal } },
    segments: advanced.segments?.map((leg: TraversalSafety) => ({
      end: leg.endSeconds - timeSeconds,
      from: leg.from,
      start: leg.startSeconds - timeSeconds,
      to: leg.to,
    })) ?? [{ end: seconds, from: at, start: 0, to: advanced.at }],
  };
}
