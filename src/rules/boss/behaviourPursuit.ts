// The pursuit update of one step: awareness, reachability, acquisition, escape and giving up.
import { EDGE } from "../../core/index.ts";
import type { ObjectLayout, Point } from "../../data/types/index.ts";
import { birdBox } from "../bird/index.ts";
import { giveUpDraw } from "./behaviourInterludes.ts";
import { mapCovers, mapReachable } from "./behaviourMapPursuit.ts";
import type { BehaviourPerception } from "./behaviourPerception.ts";
import { pursuitKinds } from "./behaviourProfile.ts";
import {
  flightContactApproach,
  overheadFlightGoal,
  overheadFlightRoute,
  targetReachable,
} from "./behaviourReach.ts";
import { probeRearm } from "./behaviourRearm.ts";
import type { BehaviourState } from "./behaviourState.ts";
import { contactBox, nodeOf, pursuitTrack } from "./behaviourTrack.ts";
import { targetNoticed } from "./perception.ts";

export function pursuitReachable(
  perception: BehaviourPerception,
  object: ObjectLayout,
  at: Point,
  state: BehaviourState,
): boolean | undefined {
  const { target: bird, tuning, world } = perception;
  const kinds = pursuitKinds(object.behaviour!);
  if (kinds.groundTraversal) {
    if (state.traversal?.status === "found" && !state.traversal.physical.grounded) {
      return true;
    }
    const connected = targetReachable(
      tuning,
      object,
      world,
      at,
      { ...at, height: object.height, width: object.width },
      at.y,
      EDGE,
      pursuitTrack(object),
      bird,
    );
    if (connected) {
      return true;
    }
    if (state.pursuit?.phase === "escaped") {
      return undefined;
    }
    // Engaged on the map, the route pursuit chose last says whether a path reaches Chibi.
    const entry = world.groundMap;
    const route = state.mapPursuit?.route;
    if (entry && mapCovers(world, object, entry, at, birdBox(tuning, bird))) {
      return route
        ? route.reachable
        : mapReachable(world, object, entry, at, birdBox(tuning, bird));
    }
    const previous = state.traversal;
    const hers = birdBox(tuning, bird);
    const sameTarget =
      previous &&
      hers.x + hers.width / 2 >= previous.target.x &&
      hers.x + hers.width / 2 <= previous.target.x + previous.target.width &&
      Math.abs(hers.y + hers.height - previous.target.y - previous.target.height) <= 2 * EDGE;
    return sameTarget && previous.status === "unreachable"
      ? false
      : sameTarget && previous.status === "found"
        ? true
        : undefined;
  }
  if (kinds.flight) {
    const current = nodeOf(object, state.stateKey).motion;
    const overhead =
      current.kind === "pursue" && current.mode === "fly" && current.overhead
        ? current
        : kinds.overhead;
    if (overhead?.kind === "pursue" && overhead.mode === "fly" && overhead.overhead) {
      if (!world.traversalFrame) {
        return undefined;
      }
      const direction =
        state.flightApproachDirection ?? (bird.vx === 0 ? bird.facing : bird.vx < 0 ? -1 : 1);
      const target = overheadFlightGoal(tuning, overhead.overhead, direction, bird, object);
      return overheadFlightRoute(world, object, at, target) !== undefined;
    }
    return (
      flightContactApproach(
        world,
        object,
        at,
        contactBox(object, at, state.facing, state.axis),
        birdBox(tuning, bird),
      ) !== undefined
    );
  }
  return targetReachable(
    tuning,
    object,
    world,
    at,
    contactBox(object, at, state.facing, "x"),
    state.hop?.groundY ?? state.anchor?.y ?? at.y,
    EDGE,
    pursuitTrack(object),
    bird,
  );
}

function observePursuit(
  perception: BehaviourPerception,
  reachable: boolean | undefined,
  evaluated: boolean,
  before: BehaviourState,
  at: Point,
  after: BehaviourState,
): void {
  const observation = perception.world.observation;
  if (!observation) {
    return;
  }
  observation.observer.record({
    at,
    from: before.stateKey,
    grace: after.pursuit
      ? {
          status: "captured",
          value: {
            reachable: !evaluated
              ? { status: "not_evaluated" }
              : reachable === undefined
                ? { status: "unknown" }
                : { status: "captured", value: reachable },
            unreachableSeconds: after.pursuit.unreachableSeconds,
          },
        }
      : { status: "not_evaluated" },
    kind: "pursuit",
    ...(observation.metadata && { metadata: observation.metadata }),
    scorer: after.scorer
      ? {
          status: "captured",
          value: {
            chaseSeconds: after.scorer.chaseSeconds,
            heldSeconds: after.scorer.heldSeconds,
            ...(after.scorer.move !== undefined && { move: after.scorer.move }),
            pressureSeconds: after.scorer.pressureSeconds,
            ...(after.scorer.sinceAttackSeconds !== undefined && {
              sinceAttackSeconds: after.scorer.sinceAttackSeconds,
            }),
            ...(after.scorer.sincePauseSeconds !== undefined && {
              sincePauseSeconds: after.scorer.sincePauseSeconds,
            }),
            specialDueSeconds: after.scorer.specialDueSeconds,
            threatSeconds: after.scorer.threatSeconds,
          },
        }
      : { status: "not_evaluated" },
    target: after.intent
      ? { status: "captured", value: after.intent.target }
      : { status: "not_evaluated" },
    to: after.stateKey,
    traversal: after.traversal
      ? {
          status: "captured",
          value: {
            preparing: after.traversal.preparation !== undefined,
            status: after.traversal.status,
            target: after.traversal.target,
          },
        }
      : { status: "not_evaluated" },
  });
}

export function updatePursuit(
  perception: BehaviourPerception,
  object: ObjectLayout,
  seconds: number,
  at: Point,
  state: BehaviourState,
): { readonly reachable: boolean | undefined; readonly state: BehaviourState } {
  const { target: bird, tuning, world } = perception;
  let currentState = state;
  const config = object.behaviour!.pursuit;
  const observer = { ...at, height: object.height, width: object.width };
  const target = birdBox(tuning, bird);
  const aware = targetNoticed(world, observer, target);
  // Before the first chase, an unaware boss never uses the verdict, so it does not search for one.
  if (!config || (!state.pursuit && !aware)) {
    observePursuit(perception, undefined, false, state, at, currentState);
    return { reachable: undefined, state: currentState };
  }
  const inside =
    Math.abs(bird.x + tuning.width / 2 - object.origin.x - object.width / 2) <= config.distance;
  const outsideEscape =
    config.escapeDistance === undefined
      ? !inside
      : Math.hypot(
          bird.x + tuning.width / 2 - at.x - object.width / 2,
          bird.y + tuning.height / 2 - at.y - object.height / 2,
        ) > config.escapeDistance;
  const timedOut = (unreachableSeconds: number) =>
    config.unreachableGraceSeconds !== null && unreachableSeconds >= config.unreachableGraceSeconds;
  let reachable = pursuitReachable(perception, object, at, currentState);
  let reachableEvaluated = true;
  const ended = currentState.pursuit;
  // An ended chase counts toward its rearm cooldown, during which awareness never engages.
  const prior =
    ended?.phase === "escaped"
      ? { ...ended, endedSeconds: (ended.endedSeconds ?? 0) + seconds }
      : ended;
  if (prior && prior !== ended) {
    currentState = { ...currentState, pursuit: prior };
  }
  const cooled =
    prior?.phase !== "escaped" || prior.endedSeconds! >= (config.rearmSeconds ?? 0) - EDGE;
  const entry = pursuitKinds(object.behaviour!).groundTraversal ? world.groundMap : undefined;
  if (
    prior?.phase === "escaped" &&
    prior.settled &&
    cooled &&
    inside &&
    reachable !== true &&
    entry
  ) {
    // The map path that pursuit would follow is the rearm verdict.
    reachableEvaluated = aware;
    reachable = aware ? mapReachable(world, object, entry, at, target) : undefined;
  } else if (
    prior?.phase === "escaped" &&
    prior.settled &&
    cooled &&
    inside &&
    reachable !== true
  ) {
    const motion = pursuitKinds(object.behaviour!).groundTraversalMotion;
    if (motion?.kind === "pursue" && motion.mode === "ground") {
      reachableEvaluated = aware;
      const probed = probeRearm(
        world,
        seconds,
        object,
        motion,
        currentState.anchor ?? at,
        currentState.stateKey,
        aware,
        currentState.rearm,
        at,
        birdBox(tuning, bird),
      );
      currentState = {
        ...currentState,
        rearm: probed.rearm,
        ...(probed.reachable === true &&
          probed.rearm.goal && {
            traversal: {
              geometry: probed.rearm.geometry,
              inputs: probed.rearm.inputs,
              physical: { ...at, fallFromY: at.y + object.height, grounded: true, vy: 0 },
              searchedAt: at,
              status: "found" as const,
              target: probed.rearm.goal,
            },
          }),
      };
      reachable = probed.reachable;
    }
  }
  const canAcquire =
    !prior || (prior.phase === "escaped" && prior.settled && cooled && inside && reachable);
  if (canAcquire && aware) {
    const unreachableSeconds = reachable === false ? seconds : 0;
    const engagements = (prior?.engagements ?? 0) + 1;
    const acquired: BehaviourState = {
      ...currentState,
      pursuit: {
        engagedSeconds: 0,
        engagements,
        ...(config.relief && {
          giveUpSeconds: giveUpDraw(world, config.relief, engagements),
        }),
        phase:
          outsideEscape || (reachable === false && timedOut(unreachableSeconds))
            ? "escaped"
            : "engaged",
        settled: false,
        unreachableSeconds,
      },
      ...(currentState.scorer && { scorer: { ...currentState.scorer, chaseSeconds: 0 } }),
      // A wander resumes after the chase with a fresh move.
      ...(currentState.wander && {
        wander: { holdSeconds: 0, moves: currentState.wander.moves },
      }),
    };
    delete (acquired as { chasePause?: unknown }).chasePause;
    observePursuit(perception, reachable, reachableEvaluated, state, at, acquired);
    return { reachable, state: acquired };
  }
  if (prior?.phase !== "engaged") {
    observePursuit(perception, reachable, reachableEvaluated, state, at, currentState);
    return { reachable, state: currentState };
  }
  const unreachableSeconds =
    reachable === true
      ? 0
      : reachable === false
        ? prior.unreachableSeconds + seconds
        : prior.unreachableSeconds;
  const engagedSeconds = (prior.engagedSeconds ?? 0) + seconds;
  // Giving up: no movement path for the grace, or a chase pause at or past the give-up time.
  const gaveUp =
    (reachable === false && timedOut(unreachableSeconds)) ||
    prior.giveUp === true ||
    (currentState.chasePause !== undefined &&
      prior.giveUpSeconds !== undefined &&
      engagedSeconds >= prior.giveUpSeconds - EDGE);
  const escaped = outsideEscape || gaveUp;
  const next: BehaviourState = {
    ...currentState,
    pursuit: {
      ...(prior.engagements !== undefined && { engagements: prior.engagements }),
      ...(prior.giveUpSeconds !== undefined && { giveUpSeconds: prior.giveUpSeconds }),
      engagedSeconds,
      phase: escaped ? "escaped" : "engaged",
      settled: false,
      unreachableSeconds,
      ...(escaped && { home: true as const }),
      ...(gaveUp && !outsideEscape && { giveUp: true as const }),
    },
  };
  if (escaped) {
    delete (next as { chasePause?: unknown }).chasePause;
  }
  observePursuit(perception, reachable, reachableEvaluated, state, at, next);
  return { reachable, state: next };
}
