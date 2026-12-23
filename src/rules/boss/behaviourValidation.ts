import { isNonEmptyString, isNonnegative, isPositive } from "@andornaut/game-kit/runtime/json";

import type {
  BehaviourMotion,
  BehaviourNode,
  BehaviourPlan,
  SecondsRange,
} from "../../data/types/index.ts";
import { canArrive } from "./behaviourProfile.ts";

const validRange = ({ max, min }: SecondsRange) =>
  isNonnegative(min) && isNonnegative(max) && min <= max;

// Plan-wide checks: extent, pursuit, wander, attack cooldown, tell pause, watchdog and scorer.
export function validatePlan(plan: BehaviourPlan): void {
  if (!Number.isFinite(plan.distance) || !plan.states[plan.initial]) {
    throw new Error("Invalid behaviour extent or initial state");
  }
  if (plan.facing !== undefined && plan.facing !== -1 && plan.facing !== 1) {
    throw new Error("Invalid behaviour facing");
  }
  if (
    plan.pursuit &&
    (!isNonnegative(plan.pursuit.distance) ||
      plan.pursuit.distance === 0 ||
      (plan.pursuit.unreachableGraceSeconds !== null &&
        !isNonnegative(plan.pursuit.unreachableGraceSeconds)) ||
      (plan.pursuit.escapeDistance !== undefined && !isNonnegative(plan.pursuit.escapeDistance)) ||
      (plan.pursuit.pace &&
        (![plan.pursuit.pace.distance, plan.pursuit.pace.speed].every(isPositive) ||
          !validRange(plan.pursuit.pace.pauseSeconds))) ||
      (plan.pursuit.rearmSeconds !== undefined && !isNonnegative(plan.pursuit.rearmSeconds)) ||
      (plan.pursuit.screen &&
        (!isNonnegative(plan.pursuit.screen.margin) ||
          !(plan.pursuit.screen.width > 2 * plan.pursuit.screen.margin))) ||
      (plan.pursuit.relief &&
        (!plan.scorer ||
          !validRange(plan.pursuit.relief.pause.afterSeconds) ||
          !validRange(plan.pursuit.relief.pause.seconds) ||
          !isNonnegative(plan.pursuit.relief.pause.tellClearanceSeconds) ||
          !validRange(plan.pursuit.relief.giveUp.seconds))) ||
      !plan.pursuit.escaped.line ||
      !plan.pursuit.escaped.speaker)
  ) {
    throw new Error("Invalid pursuit configuration");
  }
  const wander = plan.wander;
  if (
    wander &&
    (!validRange(wander.everySeconds) ||
      !validRange(wander.holdSeconds) ||
      !(wander.range > 0) ||
      (wander.walk === undefined) === (wander.hop === undefined) ||
      (wander.walk &&
        (!plan.pursuit ||
          !validRange(wander.walk.distance) ||
          !(wander.walk.distance.min > 0) ||
          !(wander.walk.speed > 0))) ||
      (wander.hop !== undefined &&
        (plan.states[wander.hop]?.motion.kind !== "fly" ||
          !plan.states[wander.hop]!.transitions.some(
            ({ to }) => plan.states[to]?.motion.kind === "wait",
          ))))
  ) {
    throw new Error("Invalid wander");
  }
  if (plan.attackCooldownSeconds !== undefined && !isNonnegative(plan.attackCooldownSeconds)) {
    throw new Error("Invalid attack cooldown");
  }
  const tellPause = plan.tellCancelPause;
  if (
    tellPause &&
    (plan.attackCooldownSeconds === undefined ||
      !Number.isSafeInteger(tellPause.cancels) ||
      tellPause.cancels <= 0 ||
      !isNonnegative(tellPause.seconds))
  ) {
    throw new Error("Invalid tell cancel pause");
  }
  const watchdog = plan.idleWatchdog;
  if (
    watchdog &&
    (!plan.pursuit ||
      ![watchdog.seconds, watchdog.minMovement, watchdog.distance].every(isPositive) ||
      !Number.isInteger(watchdog.maxAttempts) ||
      watchdog.maxAttempts <= 0 ||
      plan.states[watchdog.resume]?.motion.kind !== "pursue" ||
      (plan.states[watchdog.resume]?.onEnter?.length ?? 0) > 0)
  ) {
    throw new Error("Invalid idle watchdog configuration");
  }
  validateScorer(plan);
}

function validateScorer(plan: BehaviourPlan): void {
  const scorer = plan.scorer;
  if (scorer) {
    const engaged = plan.states[scorer.engaged];
    const ids = scorer.moves.map(({ id }) => id);
    const curves = [
      ...scorer.moves.flatMap(({ considerations }) => considerations),
      ...Object.values(plan.states).flatMap(({ transitions }) =>
        transitions.flatMap(({ score }) => score?.considerations ?? []),
      ),
    ];
    if (
      !plan.pursuit ||
      engaged?.motion.kind !== "pursue" ||
      engaged.attack ||
      engaged.onEnter?.length ||
      scorer.moves.length === 0 ||
      new Set(ids).size !== ids.length ||
      !(
        scorer.decisionSeconds.min > 0 && scorer.decisionSeconds.min <= scorer.decisionSeconds.max
      ) ||
      !(scorer.due.anySeconds > 0 && scorer.due.specialSeconds > 0) ||
      !isNonnegative(scorer.due.openingSpecialSeconds) ||
      ![
        scorer.due.weight,
        scorer.hysteresis.bonus,
        scorer.hysteresis.epsilon,
        scorer.hysteresis.minHoldSeconds,
        scorer.pressure.graceSeconds,
        scorer.pressure.rampSeconds,
        scorer.pressure.weight,
        ...scorer.moves.map(({ base }) => base),
      ].every(isNonnegative) ||
      !curves.every(({ curve }) => Number.isFinite(curve.from) && Number.isFinite(curve.to)) ||
      !scorer.moves.every(
        ({ move }) =>
          move.kind === "chase" ||
          (move.kind === "cut-off"
            ? isNonnegative(move.leadSeconds) && isNonnegative(move.maxLead)
            : isNonnegative(move.distance)),
      )
    ) {
      throw new Error("Invalid boss scorer");
    }
  }
}

// One state's attack phase and the attack boundaries its transitions cross.
export function validateAttack(plan: BehaviourPlan, key: string, node: BehaviourNode): void {
  if (
    node.attack &&
    (plan.attackCooldownSeconds === undefined ||
      !node.attack.id ||
      !["tell", "committed", "completed"].includes(node.attack.phase) ||
      (node.attack.continues && node.attack.phase !== "tell"))
  ) {
    throw new Error(`Invalid attack phase in ${key}`);
  }
  for (const transition of node.transitions) {
    const target = plan.states[transition.to]?.attack;
    const sameAttack = target !== undefined && target.id === node.attack?.id;
    if (
      node.attack?.phase === "committed" &&
      (!sameAttack || (target.phase === "tell" && !target.continues))
    ) {
      throw new Error(`Committed attack requires a completed boundary in ${key}`);
    }
    // No feints: a tell commits its own attack or cancels.
    if (
      node.attack?.phase === "tell" &&
      !node.attack.continues &&
      target &&
      (!sameAttack || target.phase === "completed" || target.continues)
    ) {
      throw new Error(`Tell must commit its attack or cancel in ${key}`);
    }
    if (node.attack?.continues && (!sameAttack || (target.phase === "tell" && !target.continues))) {
      throw new Error(`Continuing tell requires its committed attack or completion in ${key}`);
    }
    if (
      target?.continues &&
      (!sameAttack ||
        node.attack!.phase === "completed" ||
        (node.attack!.phase === "tell" && !node.attack!.continues))
    ) {
      throw new Error(`Continuing tell requires its committed attack in ${key}`);
    }
    if (
      target?.phase === "committed" &&
      (!node.attack || node.attack.id !== target.id || node.attack.phase === "completed")
    ) {
      throw new Error(`Committed attack requires a tell in ${key}`);
    }
  }
}

// One state's track, animation and motion.
export function validateMotion(plan: BehaviourPlan, key: string, node: BehaviourNode): void {
  const track = node.track ?? plan;
  if (!["x", "y"].includes(track.axis) || !Number.isFinite(track.distance)) {
    throw new Error(`Invalid behaviour track in ${key}`);
  }
  if (
    (node.animation !== null && !isNonEmptyString(node.animation)) ||
    (node.motion.kind !== "wait" &&
      node.motion.kind !== "fly" &&
      node.motion.kind !== "pursue" &&
      (!isNonnegative(node.motion.speed) ||
        ![-1, 1, "facing", "target"].includes(node.motion.direction))) ||
    (node.motion.kind === "move" && (node.motion.speed === 0 || track.distance === 0)) ||
    ((node.motion.kind === "move" || node.motion.kind === "hop") &&
      node.motion.distance !== undefined &&
      (!isNonnegative(node.motion.distance) || node.motion.distance === 0)) ||
    (node.motion.kind === "hop" &&
      (track.axis !== "x" ||
        !isNonnegative(node.motion.hopHeight) ||
        node.motion.hopHeight === 0 ||
        !isNonnegative(node.motion.hopSeconds) ||
        node.motion.hopSeconds === 0 ||
        (node.motion.speed > 0 && track.distance === 0)))
  ) {
    throw new Error(`Invalid behaviour motion or animation in ${key}`);
  }
  if (
    node.motion.kind === "pursue" &&
    (!plan.pursuit ||
      !["ground", "fly"].includes(node.motion.mode) ||
      !isNonnegative(node.motion.speed) ||
      node.motion.speed === 0)
  ) {
    throw new Error(`Invalid pursuit motion in ${key}`);
  }
  if (
    node.motion.kind === "pursue" &&
    node.motion.mode === "fly" &&
    node.motion.overhead &&
    (!Number.isFinite(node.motion.overhead.ahead) ||
      node.motion.overhead.ahead <= 0 ||
      !isNonnegative(node.motion.overhead.clearance))
  ) {
    throw new Error(`Invalid overhead pursuit in ${key}`);
  }
  if (
    node.motion.kind === "fly" &&
    (!isNonnegative(node.motion.speed) ||
      node.motion.speed === 0 ||
      (node.motion.to === "support"
        ? !plan.pursuit
        : typeof node.motion.to === "string"
          ? ![
              node.motion.bounds.x,
              node.motion.bounds.y,
              node.motion.bounds.width,
              node.motion.bounds.height,
            ].every(Number.isFinite) ||
            node.motion.bounds.width <= 0 ||
            node.motion.bounds.height <= 0
          : !Number.isFinite(node.motion.to.x) || !Number.isFinite(node.motion.to.y)))
  ) {
    throw new Error(`Invalid flight in ${key}`);
  }
  if (
    node.motion.kind === "fly" &&
    node.motion.to === "support" &&
    node.motion.keepAway !== undefined &&
    (node.motion.selection || !isPositive(node.motion.keepAway))
  ) {
    throw new Error(`Invalid supported flight keep-away in ${key}`);
  }
  if (node.motion.kind === "fly" && node.motion.to === "support" && node.motion.selection) {
    const selection = node.motion.selection;
    if (
      selection.kind !== "varied" ||
      ![selection.distance, selection.minDistance, selection.clearance].every(isPositive) ||
      selection.minDistance > selection.distance ||
      (selection.keepAway !== undefined && !isPositive(selection.keepAway)) ||
      !Number.isSafeInteger(selection.maxAttempts) ||
      selection.maxAttempts <= 0
    ) {
      throw new Error(`Invalid supported flight selection in ${key}`);
    }
  }
  if (
    node.motion.kind === "pursue" &&
    node.motion.mode === "ground" &&
    node.motion.traversal &&
    (![
      node.motion.traversal.gravity,
      node.motion.traversal.jumpSpeed,
      node.motion.traversal.maxFallSpeed,
      node.motion.traversal.speed,
    ].every(isPositive) ||
      !Number.isFinite(node.motion.traversal.prepSeconds) ||
      node.motion.traversal.prepSeconds < 0 ||
      (node.motion.traversal.prepIntervalSeconds !== undefined &&
        !(
          node.motion.traversal.prepIntervalSeconds >= 0 &&
          Number.isFinite(node.motion.traversal.prepIntervalSeconds)
        )))
  ) {
    throw new Error(`Invalid ground traversal in ${key}`);
  }
  if (
    node.motion.kind === "fly" &&
    node.motion.to === "target-x" &&
    (!isNonnegative(node.motion.leadSeconds) ||
      !isNonnegative(node.motion.maxLead) ||
      (node.motion.ahead !== undefined && !isNonnegative(node.motion.ahead)))
  ) {
    throw new Error(`Invalid horizontal target lead in ${key}`);
  }
}

function motionName(motion: BehaviourMotion): string {
  if (motion.kind === "pursue") {
    return `pursue ${motion.mode}`;
  }
  if (motion.kind === "fly") {
    return `fly ${typeof motion.to === "string" ? motion.to : "point"}`;
  }
  return motion.kind;
}

// An arrived condition belongs only on a motion that can arrive; elsewhere it never holds.
export function validateArrival(
  character: string | undefined,
  key: string,
  motion: BehaviourMotion,
): void {
  if (!canArrive(motion)) {
    throw new Error(
      `An arrived condition never holds on the ${motionName(motion)} motion of ${character ?? "a boss"} state ${key}`,
    );
  }
}
