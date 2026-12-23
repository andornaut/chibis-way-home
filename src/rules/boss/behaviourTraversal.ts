import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";
import {
  findTraversal,
  stepTraversal,
  type TraversalCollider,
  type TraversalCommand,
  type TraversalContext,
  type TraversalInput,
  type TraversalRequest,
  type TraversalResult,
  type TraversalSafety,
  type TraversalState,
} from "@andornaut/game-kit/runtime/terrain/traversal";

import { collisionCandidates, EDGE, STEP_SECONDS } from "../../core/index.ts";
import { BEHAVIOUR_TRAVERSAL_SEARCH } from "../../data/behaviours.ts";
import type { BehaviourMotion, ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import { recordBehaviourWork } from "./behaviourObserver.ts";
import { type BehaviourPlatformFrame, type BehaviourWorld, fixedObject } from "./behaviourReach.ts";
import { hitboxBody } from "./behaviourTrack.ts";
import {
  ascentWaypoint,
  intersects,
  preferredAscentInputs,
  preferredDescentInputs,
  supportedWaypoint,
  traversalGoal,
  type TraversalSupport,
  waypointInputs,
} from "./behaviourTraversalGoals.ts";
import { timedHazardSafe } from "./timedHazard.ts";

export interface BehaviourTraversalState {
  readonly preparation?: {
    readonly startedAtSeconds: number;
    readonly remainingSeconds: number;
    readonly move: -1 | 0 | 1;
    readonly supportId?: TraversalSupport;
  };
  readonly searchedAt?: Point;
  readonly physical: TraversalState<TraversalSupport>;
  readonly inputs: readonly TraversalInput[];
  readonly target: Rect;
  readonly geometry: string;
  readonly status: TraversalResult<TraversalSupport>["status"];
}
export type GroundMotion = Extract<BehaviourMotion, { mode: "ground" }>;

export function observeTraversalWork(
  world: BehaviourWorld,
  result: TraversalResult<TraversalSupport>,
): void {
  const observation = world.observation;
  if (observation) {
    recordBehaviourWork(observation, "traversal_search_calls", 1);
    recordBehaviourWork(observation, "traversal_states", result.work.states);
    recordBehaviourWork(observation, "traversal_steps", result.work.steps);
  }
}

interface PlatformProjection {
  readonly bounds: Rect;
  readonly collider: TraversalCollider<TraversalSupport>;
  readonly points: readonly Rect[];
}

// The platform's collider, every chord endpoint and their bounding box.
function projectPlatform({
  after,
  before,
  collision,
  owner,
  segments,
}: BehaviourPlatformFrame): PlatformProjection {
  const points = [before, after];
  if (segments) {
    for (const { from, to } of segments) {
      points.push(from, to);
    }
  }
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const rect of points) {
    left = Math.min(left, rect.x);
    right = Math.max(right, rect.x + rect.width);
    top = Math.min(top, rect.y);
    bottom = Math.max(bottom, rect.y + rect.height);
  }
  return {
    bounds: { height: bottom - top, width: right - left, x: left, y: top },
    collider: { after, before, kind: collision, supportId: owner, ...(segments && { segments }) },
    points,
  };
}

export function traversalContext(
  world: BehaviourWorld,
  seconds: number,
  object: ObjectLayout,
  motion: GroundMotion,
): TraversalContext<TraversalSupport> | undefined {
  const frame = world.traversalFrame;
  if (!frame || !motion.traversal) {
    return undefined;
  }
  const project = (platforms: readonly BehaviourPlatformFrame[]) =>
    platforms.filter(({ owner }) => owner !== object).map(projectPlatform);
  // Sampled platform arrays are immutable snapshots; query filtering stays outside the memo.
  const projections = new WeakMap<readonly BehaviourPlatformFrame[], ReturnType<typeof project>>();
  // Wrappers retain the original rectangle references, including any in-place coordinate changes.
  const solids = new WeakMap<Rect, TraversalCollider<TraversalSupport>>();
  const distance = object.behaviour!.pursuit!.distance;
  const left = Math.max(frame.bounds.x, object.origin.x - distance);
  const right = Math.min(
    frame.bounds.x + frame.bounds.width,
    object.origin.x + distance + object.width,
  );
  return {
    body: hitboxBody(object),
    bounds: { ...frame.bounds, width: right - left, x: left },
    dtSeconds: seconds,
    epsilon: EDGE,
    maxCollisionSteps: BEHAVIOUR_TRAVERSAL_SEARCH.maxCollisionSteps,
    maxDrop: frame.bounds.height,
    profile: {
      gravity: motion.traversal.gravity,
      jumpSpeed: motion.traversal.jumpSpeed,
      maxFallSpeed: motion.traversal.maxFallSpeed,
      walkSpeed: motion.traversal.speed,
    },
    safe: (request) => {
      const { from, to } = request;
      const sweep = {
        height: from.height + Math.abs(to.y - from.y),
        width: from.width + Math.abs(to.x - from.x),
        x: Math.min(from.x, to.x),
        y: Math.min(from.y, to.y),
      };
      return !(world.hazards ?? []).some(
        ({ owner, rect, timedContacts }) =>
          owner !== object &&
          (timedContacts ? !timedHazardSafe(timedContacts, request) : rectsOverlap(sweep, rect)),
      );
    },
    sampleColliders: (time, dt, query) => {
      const current = time === frame.timeSeconds && dt === frame.dtSeconds;
      const platforms = frame.sample
        ? frame.sample(time, dt)
        : current
          ? frame.platforms
          : frame.platforms.length === 0
            ? []
            : undefined;
      const colliders: TraversalCollider<TraversalSupport>[] = [];
      for (const rect of collisionCandidates(world.solids, query)) {
        let collider = solids.get(rect);
        if (!collider) {
          collider = { after: rect, before: rect, kind: "solid", supportId: rect };
          solids.set(rect, collider);
        }
        colliders.push(collider);
      }
      let projected = platforms && projections.get(platforms);
      if (platforms && !projected) {
        projected = project(platforms);
        projections.set(platforms, projected);
      }
      if (projected) {
        for (const { bounds, collider, points } of projected) {
          if (intersects(bounds, query) || points.some((rect) => intersects(rect, query))) {
            colliders.push(collider);
          }
        }
      }
      const uncertainHazard = (world.hazards ?? []).some(
        ({ boundsAt, owner, timedContacts }) =>
          owner !== object &&
          (timedContacts
            ? timedContacts(time, time + dt) === undefined
            : time > frame.timeSeconds &&
              !fixedObject(owner) &&
              (() => {
                const bounds = boundsAt?.(time + dt);
                return (
                  !bounds ||
                  !Object.values(bounds).every(Number.isFinite) ||
                  bounds.width <= 0 ||
                  bounds.height <= 0 ||
                  intersects(
                    {
                      height: bounds.height + 2 * EDGE,
                      width: bounds.width + 2 * EDGE,
                      x: bounds.x - EDGE,
                      y: bounds.y - EDGE,
                    },
                    query,
                  )
                );
              })()),
      );
      const unknownSupport = frame.crumbling
        ?.unknown(time)
        .some((volume) => intersects(volume, query));
      return {
        colliders,
        complete: platforms !== undefined && !uncertainHazard && !unknownSupport,
      };
    },
  };
}

function originSegments(
  object: ObjectLayout,
  offset: Point,
  segments: readonly TraversalSafety[],
): readonly TraversalSafety[] {
  const originRect = (rect: Rect): Rect => ({
    height: object.height,
    width: object.width,
    x: rect.x - offset.x,
    y: rect.y - offset.y,
  });
  return segments.map((leg) => ({ ...leg, from: originRect(leg.from), to: originRect(leg.to) }));
}

// A ground body whose support has gone falls under its pursuit physics with no input. The fall
// is not a chosen move, so hazards do not veto it. Undefined while the body stands on support.
export function supportFall(
  world: BehaviourWorld,
  object: ObjectLayout,
  motion: GroundMotion,
  seconds: number,
  prior: BehaviourTraversalState | undefined,
  at: Point,
):
  | {
      readonly at: Point;
      readonly segments: readonly TraversalSafety[];
      readonly traversal: BehaviourTraversalState;
    }
  | undefined {
  const context = traversalContext(world, seconds, object, motion);
  const frame = world.traversalFrame;
  if (!context || !frame) {
    return undefined;
  }
  const physical =
    prior?.physical.x === at.x && prior.physical.y === at.y
      ? prior.physical
      : { fallFromY: at.y + object.height, grounded: true, vy: 0, ...at };
  const fell = stepTraversal(
    { ...context, safe: () => true },
    { jump: false, move: 0, timeSeconds: frame.timeSeconds },
    physical,
  );
  if (fell.status !== "ok" || (physical.grounded && fell.state.grounded)) {
    return undefined;
  }
  return {
    at: fell.state,
    segments: originSegments(object, context.body.offset, fell.segments),
    traversal: {
      geometry: "",
      inputs: [],
      physical: fell.state,
      status: "geometry-unavailable",
      target: { ...at, height: object.height, width: object.width },
    },
  };
}

// One step's advance. `failed` reports that this step's proof of a map leg (its search or its
// re-proof after takeoff preparation) found no route. `consumed` counts the witness commands the
// found takeoff covers when it lands before the witness ends, so the rest continues as the next
// leg.
export interface TraversalAdvance {
  readonly at: Point;
  readonly consumed?: number;
  readonly failed?: boolean;
  readonly segments?: readonly TraversalSafety[];
  readonly traversal?: BehaviourTraversalState;
}

export function advanceTraversal(
  world: BehaviourWorld,
  object: ObjectLayout,
  motion: GroundMotion,
  seconds: number,
  prior: BehaviourTraversalState | undefined,
  at: Point,
  target: Rect,
): TraversalAdvance {
  return advanceTraversalStep(
    world,
    object,
    motion,
    seconds,
    prior,
    () => traversalGoal(world, object, at, target),
    at,
    target,
  );
}

export function advanceTraversalTo(
  world: BehaviourWorld,
  object: ObjectLayout,
  motion: GroundMotion,
  seconds: number,
  prior: BehaviourTraversalState,
  goal: Rect,
  at: Point,
): TraversalAdvance {
  return advanceTraversalStep(world, object, motion, seconds, prior, () => goal, at, goal);
}

// A movement-map leg: walk to `launch` (hitbox-left x) when given, then reach `goal` (a hitbox
// envelope), proving the takeoff with the edge's witness `commands` first. Walk legs keep
// walking; other legs search from the launch point.
interface TraversalLeg {
  readonly commands: readonly TraversalCommand[];
  readonly goal: Rect;
  readonly launch?: number;
  readonly walk: boolean;
}

// The witness up to its first landing, within one search horizon, and that landing's tight
// envelope as the goal; the whole witness and the leg's goal when it lands only at its end.
function legPrefix(
  context: TraversalContext<TraversalSupport>,
  timeSeconds: number,
  start: TraversalState<TraversalSupport>,
  leg: TraversalLeg,
): {
  readonly commands: readonly TraversalCommand[];
  readonly consumed: number;
  readonly goal: Rect;
} {
  const { horizonSteps } = BEHAVIOUR_TRAVERSAL_SEARCH.budget;
  const { body, epsilon } = context;
  let state = start;
  let airborne = false;
  for (let index = 0; index < Math.min(horizonSteps, leg.commands.length); index++) {
    const result = stepTraversal(
      context,
      { ...leg.commands[index]!, timeSeconds: timeSeconds + index * context.dtSeconds },
      state,
    );
    if (result.status !== "ok") {
      break;
    }
    state = result.state;
    airborne ||= !state.grounded;
    if (airborne && state.grounded && index + 1 < leg.commands.length) {
      return {
        commands: leg.commands.slice(0, index + 1),
        consumed: index + 1,
        goal: {
          height: body.height + 2 * epsilon,
          width: body.width + 2 * epsilon,
          x: state.x + body.offset.x - epsilon,
          y: state.y + body.offset.y - epsilon,
        },
      };
    }
  }
  return {
    commands: leg.commands.slice(0, horizonSteps),
    consumed: leg.commands.length,
    goal: leg.goal,
  };
}

export function advanceTraversalLeg(
  world: BehaviourWorld,
  object: ObjectLayout,
  motion: GroundMotion,
  seconds: number,
  prior: BehaviourTraversalState | undefined,
  leg: TraversalLeg,
  at: Point,
): TraversalAdvance {
  return advanceTraversalStep(
    world,
    object,
    motion,
    seconds,
    prior,
    () => leg.goal,
    at,
    leg.goal,
    leg,
  );
}

// A takeoff preparation in progress: hold on the support until the wait ends, then prove the
// takeoff again and launch. A lost support or failed proof drops the prepared inputs.
function advancePreparation(
  world: BehaviourWorld,
  object: ObjectLayout,
  context: TraversalContext<TraversalSupport>,
  frame: NonNullable<BehaviourWorld["traversalFrame"]>,
  seconds: number,
  prior: BehaviourTraversalState,
  physical: BehaviourTraversalState["physical"],
  at: Point,
  leg: TraversalLeg | undefined,
): TraversalAdvance {
  const preparation = prior.preparation!;
  const previous = { ...prior };
  delete (previous as { preparation?: unknown }).preparation;
  const waited = stepTraversal(
    context,
    { jump: false, move: 0, timeSeconds: frame.timeSeconds },
    physical,
  );
  const hold = (state: BehaviourTraversalState) => ({
    at: waited.status === "ok" ? waited.state : at,
    ...(waited.status === "ok" && {
      segments: originSegments(object, context.body.offset, waited.segments),
    }),
    traversal: { ...state, physical: waited.status === "ok" ? waited.state : physical },
  });
  if (
    waited.status !== "ok" ||
    !waited.state.grounded ||
    waited.state.supportId !== preparation.supportId
  ) {
    return hold({
      ...previous,
      inputs: [],
      status: waited.status === "geometry-unavailable" ? "geometry-unavailable" : previous.status,
    });
  }
  if (preparation.remainingSeconds > EDGE) {
    return hold({
      ...previous,
      preparation: {
        ...preparation,
        remainingSeconds: Math.max(0, preparation.remainingSeconds - seconds),
      },
    });
  }
  // The tell's wait invalidates timed mover predictions; prove the prepared takeoff again now.
  const searchContext = { ...context, dtSeconds: STEP_SECONDS };
  const prefix = leg?.commands.length
    ? legPrefix(searchContext, frame.timeSeconds, physical, leg)
    : undefined;
  const request: TraversalRequest<TraversalSupport> = {
    ...BEHAVIOUR_TRAVERSAL_SEARCH.budget,
    goal: prior.target,
    start: physical,
    timeSeconds: frame.timeSeconds,
  };
  const preferredInputs = prefix
    ? prefix.commands
    : preferredAscentInputs(world, searchContext, request);
  const proof = findTraversal(searchContext, {
    ...request,
    ...(preferredInputs && { preferredInputs }),
  });
  observeTraversalWork(world, proof);
  const launch = proof.status === "found" ? proof.inputs[0] : undefined;
  if (!launch?.jump || launch.move !== preparation.move) {
    return {
      ...hold({
        ...previous,
        inputs: proof.status === "found" ? proof.inputs : [],
        status: proof.status,
      }),
      failed: true,
    };
  }
  const advanced = stepTraversal(context, { ...launch, timeSeconds: frame.timeSeconds }, physical);
  if (advanced.status !== "ok") {
    return hold({
      ...previous,
      inputs: [],
      status: advanced.status === "geometry-unavailable" ? "geometry-unavailable" : previous.status,
    });
  }
  return {
    at: advanced.state,
    ...(prefix && prefix.consumed < leg!.commands.length && { consumed: prefix.consumed }),
    segments: originSegments(object, context.body.offset, advanced.segments),
    traversal: {
      ...previous,
      inputs: proof.status === "found" ? proof.inputs.slice(1) : [],
      physical: advanced.state,
      status: "found" as const,
    },
  };
}

function advanceTraversalStep(
  world: BehaviourWorld,
  object: ObjectLayout,
  motion: GroundMotion,
  seconds: number,
  prior: BehaviourTraversalState | undefined,
  resolveGoal: () => Rect | undefined,
  at: Point,
  target: Rect,
  leg?: TraversalLeg,
): TraversalAdvance {
  const context = traversalContext(world, seconds, object, motion);
  const frame = world.traversalFrame;
  if (!context || !frame) {
    return { at };
  }
  const physical =
    prior?.physical.x === at.x && prior.physical.y === at.y
      ? prior.physical
      : {
          fallFromY: at.y + object.height,
          grounded: true,
          vy: 0,
          ...at,
        };
  if (prior?.preparation) {
    return advancePreparation(world, object, context, frame, seconds, prior, physical, at, leg);
  }
  let goal = prior?.inputs.length ? prior.target : resolveGoal();
  const key =
    frame.platforms
      .map(({ after, before }) => [before.x, before.y, after.x, after.y].join(":"))
      .join(";") + (frame.crumbling?.key ?? "");
  // A map leg heads for its launch point, then for its goal's centre.
  const left = physical.x + context.body.offset.x;
  const toLaunch = leg?.launch === undefined ? 0 : leg.launch - left;
  const launched = Math.abs(toLaunch) <= motion.speed * seconds + EDGE;
  const centre = leg
    ? leg.goal.x + leg.goal.width / 2 - left - context.body.width / 2
    : target.x + target.width / 2 - at.x - object.width / 2;
  const heading = leg && !launched ? toLaunch : centre;
  const move = heading === 0 ? 0 : heading < 0 ? -1 : 1;
  let searchedAt = prior?.searchedAt;
  let consumed: number | undefined;
  let failed = false;
  let inputs = prior?.inputs ?? [];
  let status = prior?.status ?? "geometry-unavailable";
  const input = { jump: false, move, timeSeconds: frame.timeSeconds } as const;
  // A grounded step without planned inputs walks at the pursuit speed; planned inputs and air
  // steps use the traversal speed their search proved.
  const walk = physical.grounded
    ? { ...context, profile: { ...context.profile, walkSpeed: motion.speed } }
    : context;
  const direct = stepTraversal(walk, input, physical);
  // Without planned inputs, a grounded body whose support has gone falls instead of holding
  // its place.
  if (
    !prior?.inputs.length &&
    physical.grounded &&
    direct.status === "ok" &&
    !direct.state.grounded
  ) {
    const fall = supportFall(world, object, motion, seconds, prior, at);
    if (fall) {
      return {
        ...fall,
        traversal: {
          ...fall.traversal,
          status: prior?.status ?? fall.traversal.status,
          target: goal ?? target,
        },
      };
    }
  }
  const progress = direct.status === "ok" && Math.abs(direct.state.x - physical.x) > EDGE;
  const waypoint =
    !leg && !inputs.length && goal && supportedWaypoint(world, context, direct, physical, goal);
  if (waypoint) {
    goal = waypoint.goal;
  }
  const resolved = goal;
  const sameGoal =
    resolved &&
    prior &&
    ["x", "y", "width", "height"].every(
      (axis) => resolved[axis as keyof Rect] === prior.target[axis as keyof Rect],
    );
  const takeoff = leg !== undefined && launched && !leg.walk && physical.grounded;
  if (
    !inputs.length &&
    !takeoff &&
    direct.status === "ok" &&
    (!physical.grounded || (direct.state.grounded && progress))
  ) {
    return {
      at: direct.state,
      segments: originSegments(object, context.body.offset, direct.segments),
      traversal: {
        geometry: key,
        ...(searchedAt && { searchedAt }),
        inputs: [],
        physical: direct.state,
        status: sameGoal ? (prior?.status ?? "geometry-unavailable") : "geometry-unavailable",
        target: goal ?? target,
      },
    };
  }
  // Start fixed-quantum witnesses on full steps; graph remainders only integrate motion.
  if (
    !inputs.length &&
    goal &&
    seconds + EDGE >= STEP_SECONDS &&
    (!searchedAt ||
      searchedAt.x !== at.x ||
      searchedAt.y !== at.y ||
      !sameGoal ||
      prior?.geometry !== key ||
      prior.status === "found")
  ) {
    const searchContext = { ...context, dtSeconds: STEP_SECONDS };
    const prefix =
      takeoff && leg.commands.length
        ? legPrefix(searchContext, frame.timeSeconds, physical, leg)
        : undefined;
    if (prefix) {
      goal = prefix.goal;
    }
    const request: TraversalRequest<TraversalSupport> = {
      ...BEHAVIOUR_TRAVERSAL_SEARCH.budget,
      goal,
      start: physical,
      timeSeconds: frame.timeSeconds,
    };
    const preferredInputs = prefix
      ? prefix.commands
      : waypoint
        ? waypointInputs(searchContext, request, move === -1 ? -1 : 1, waypoint.jump)
        : (preferredDescentInputs(world, searchContext, request, direct) ??
          (!progress ? preferredAscentInputs(world, searchContext, request) : undefined));
    let result = findTraversal(searchContext, {
      ...request,
      ...(preferredInputs?.length && { preferredInputs }),
    });
    observeTraversalWork(world, result);
    // An exhausted climb retries toward the blocking wall's top in this search event,
    // so the unchanged position, goal and geometry cannot leave it without a staged leg. Map
    // legs stage walls as their own edges.
    const ascent =
      !leg &&
      result.status === "budget-exhausted" &&
      !waypoint &&
      !progress &&
      ascentWaypoint(world, searchContext, physical, goal);
    if (ascent) {
      const staged = { ...request, goal: ascent };
      const climbInputs = preferredAscentInputs(world, searchContext, staged);
      const climb = findTraversal(searchContext, {
        ...staged,
        ...(climbInputs && { preferredInputs: climbInputs }),
      });
      observeTraversalWork(world, climb);
      if (climb.status === "found") {
        goal = ascent;
        result = climb;
      }
    }
    searchedAt = at;
    status = result.status;
    inputs = result.status === "found" ? result.inputs : [];
    failed = result.status !== "found";
    if (prefix && !failed && prefix.consumed < leg!.commands.length) {
      consumed = prefix.consumed;
    }
  } else if (takeoff && !inputs.length && seconds + EDGE >= STEP_SECONDS) {
    // The same takeoff already failed its search from here.
    failed = true;
  }
  const planned = inputs[0];
  if (planned?.jump && physical.grounded && motion.traversal!.prepSeconds > 0) {
    const waited = stepTraversal(
      context,
      { jump: false, move: 0, timeSeconds: frame.timeSeconds },
      physical,
    );
    return {
      at: waited.status === "ok" ? waited.state : at,
      ...(waited.status === "ok" && {
        segments: originSegments(object, context.body.offset, waited.segments),
      }),
      traversal: {
        geometry: key,
        inputs: [],
        physical: waited.status === "ok" ? waited.state : physical,
        ...(waited.status === "ok" &&
          waited.state.grounded && {
            preparation: {
              move: planned.move,
              remainingSeconds: Math.max(0, motion.traversal!.prepSeconds - seconds),
              startedAtSeconds: frame.timeSeconds,
              ...(waited.state.supportId !== undefined && { supportId: waited.state.supportId }),
            },
          }),
        status,
        target: goal ?? target,
      },
    };
  }

  let result = planned
    ? stepTraversal(context, { ...planned, timeSeconds: frame.timeSeconds }, physical)
    : direct;
  // An airborne body that cannot take a chosen step still falls; hazards do not veto gravity.
  if (result.status !== "ok" && !physical.grounded) {
    const falling = stepTraversal(
      { ...context, safe: () => true },
      { ...input, move: 0 },
      physical,
    );
    if (falling.status === "ok") {
      result = falling;
    }
  }
  const accepted =
    result.status === "ok" && (planned || !physical.grounded || result.state.grounded);
  return {
    at: accepted ? result.state : at,
    ...(consumed !== undefined && { consumed }),
    ...(failed && { failed }),
    ...(accepted && { segments: originSegments(object, context.body.offset, result.segments) }),
    traversal: {
      geometry: key,
      ...(searchedAt && { searchedAt }),
      inputs: accepted && planned ? inputs.slice(1) : [],
      physical: accepted ? result.state : physical,
      status: result.status === "geometry-unavailable" ? "geometry-unavailable" : status,
      target: goal ?? target,
    },
  };
}
