import { isNonnegative } from "@andornaut/game-kit/runtime/json";

import type {
  BehaviourAction,
  BehaviourCondition,
  BehaviourNode,
  BehaviourPlan,
  Point,
} from "../../data/types/index.ts";
import {
  validateArrival,
  validateAttack,
  validateMotion,
  validatePlan,
} from "./behaviourValidation.ts";

// Spatial scorer inputs scale to pixels with their curve ranges; seconds and sight do not.
const SPATIAL = new Set(["distance", "heightDelta", "heightGap", "horizontalGap", "targetSpeed"]);
function scaleConsideration<
  Consideration extends {
    readonly curve: { readonly from: number; readonly to: number };
    readonly input: string;
  },
>(tile: number, consideration: Consideration): Consideration {
  return SPATIAL.has(consideration.input)
    ? {
        ...consideration,
        curve: {
          ...consideration.curve,
          from: consideration.curve.from * tile,
          to: consideration.curve.to * tile,
        },
      }
    : consideration;
}

function layoutAction(tile: number, key: string, action: BehaviourAction): BehaviourAction {
  const finitePoint = (point: Point) => Number.isFinite(point.x) && Number.isFinite(point.y);
  if (action.kind === "spawn") {
    if (
      !action.character ||
      !finitePoint(action.offset) ||
      !finitePoint(action.velocity) ||
      !isNonnegative(action.gravity) ||
      !isNonnegative(action.armSeconds) ||
      (action.armingAnimation !== undefined && action.armingAnimation.length === 0) ||
      !isNonnegative(action.lifeSeconds) ||
      action.lifeSeconds === 0 ||
      !Number.isSafeInteger(action.maxAlive) ||
      action.maxAlive < 1
    ) {
      throw new Error(`Invalid spawn action in ${key}`);
    }
    return {
      ...action,
      gravity: action.gravity * tile,
      offset: { x: action.offset.x * tile, y: action.offset.y * tile },
      velocity: { x: action.velocity.x * tile, y: action.velocity.y * tile },
    };
  }
  if (
    (action.visual &&
      (!action.visual.art || !action.visual.animation || !finitePoint(action.visual.offset))) ||
    !isNonnegative(action.range) ||
    !isNonnegative(action.height) ||
    !isNonnegative(action.seconds) ||
    !finitePoint(action.velocity)
  ) {
    throw new Error(`Invalid force action in ${key}`);
  }
  return {
    ...action,
    ...(action.visual && {
      visual: {
        ...action.visual,
        offset: { x: action.visual.offset.x * tile, y: action.visual.offset.y * tile },
      },
    }),
    height: action.height * tile,
    range: action.range * tile,
    velocity: { x: action.velocity.x * tile, y: action.velocity.y * tile },
  };
}

function layoutCondition(
  tile: number,
  plan: BehaviourPlan,
  character: string | undefined,
  key: string,
  node: BehaviourNode,
  condition: BehaviourCondition,
): BehaviourCondition {
  if (condition.kind === "not") {
    return {
      ...condition,
      condition: layoutCondition(tile, plan, character, key, node, condition.condition),
    };
  }
  if (
    condition.kind === "attack-ready" ||
    condition.kind === "targeted-attack-allowed" ||
    condition.kind === "boundary" ||
    condition.kind === "visible" ||
    condition.kind === "line-of-sight" ||
    condition.kind === "alignment-blocked" ||
    condition.kind === "pursuit-ended" ||
    condition.kind === "target-above"
  ) {
    return condition;
  }
  if (condition.kind === "blocked" || condition.kind === "track-clear") {
    const motion = (condition.kind === "blocked" ? node : plan.states[condition.state])?.motion
      .kind;
    if (motion !== "move" && motion !== "hop") {
      throw new Error(`Invalid track condition in ${key}`);
    }
    return condition;
  }
  if (condition.kind === "track-moves") {
    if (plan.states[condition.state]?.motion.kind !== "move") {
      throw new Error(`Invalid track move condition in ${key}`);
    }
    return condition;
  }
  if (condition.kind === "flight-approach-direction") {
    if (![-1, 1].includes(condition.direction)) {
      throw new Error(`Invalid flight approach direction in ${key}`);
    }
    return condition;
  }
  if (condition.kind === "track-room") {
    if (
      (node.motion.kind !== "move" && node.motion.kind !== "hop") ||
      !isNonnegative(condition.distance)
    ) {
      throw new Error(`Invalid track room in ${key}`);
    }
    return { ...condition, distance: condition.distance * tile };
  }
  if (condition.kind === "horizontal-gap" || condition.kind === "height-gap") {
    if (
      !["at-least", "below"].includes(condition.comparison) ||
      !isNonnegative(condition.distance)
    ) {
      const axis = condition.kind === "horizontal-gap" ? "horizontal" : "height";
      throw new Error(`Invalid ${axis} gap in ${key}`);
    }
    return { ...condition, distance: condition.distance * tile };
  }
  if (condition.kind === "arrived") {
    validateArrival(character, key, node.motion);
    if (condition.target !== undefined && !["live", "intent"].includes(condition.target)) {
      throw new Error(`Invalid arrival target in ${key}`);
    }
    if (
      condition.target === "intent" &&
      (node.attack !== undefined ||
        node.motion.kind !== "pursue" ||
        node.motion.mode !== "fly" ||
        node.motion.overhead === undefined ||
        key !== plan.scorer?.engaged)
    ) {
      throw new Error(`Intent arrival requires scored overhead pursuit in ${key}`);
    }
  }
  const amount =
    condition.kind === "elapsed"
      ? condition.seconds
      : condition.kind === "nearby"
        ? condition.range
        : condition.tolerance;
  if (!isNonnegative(amount)) {
    throw new Error(`Invalid behaviour condition in ${key}`);
  }
  return condition.kind === "nearby"
    ? { ...condition, range: condition.range * tile }
    : condition.kind !== "elapsed"
      ? { ...condition, tolerance: condition.tolerance * tile }
      : condition;
}

function layoutMotion(tile: number, node: BehaviourNode) {
  return node.motion.kind === "wait"
    ? node.motion
    : {
        ...node.motion,
        speed: node.motion.speed * tile,
        ...(node.motion.kind === "pursue" &&
          node.motion.mode === "ground" &&
          node.motion.traversal && {
            traversal: {
              gravity: node.motion.traversal.gravity * tile,
              jumpSpeed: node.motion.traversal.jumpSpeed * tile,
              maxFallSpeed: node.motion.traversal.maxFallSpeed * tile,
              prepSeconds: node.motion.traversal.prepSeconds,
              ...(node.motion.traversal.prepIntervalSeconds !== undefined && {
                prepIntervalSeconds: node.motion.traversal.prepIntervalSeconds,
              }),
              speed: node.motion.traversal.speed * tile,
            },
          }),
        ...(node.motion.kind === "pursue" &&
          node.motion.mode === "fly" &&
          node.motion.overhead && {
            overhead: {
              ahead: node.motion.overhead.ahead * tile,
              clearance: node.motion.overhead.clearance * tile,
            },
          }),
        ...(node.motion.kind === "fly"
          ? node.motion.to === "support"
            ? node.motion.selection
              ? {
                  selection: {
                    ...node.motion.selection,
                    clearance: node.motion.selection.clearance * tile,
                    distance: node.motion.selection.distance * tile,
                    ...(node.motion.selection.home !== undefined && {
                      home: node.motion.selection.home * tile,
                    }),
                    ...(node.motion.selection.keepAway !== undefined && {
                      keepAway: node.motion.selection.keepAway * tile,
                    }),
                    minDistance: node.motion.selection.minDistance * tile,
                  },
                }
              : node.motion.keepAway !== undefined
                ? { keepAway: node.motion.keepAway * tile }
                : {}
            : typeof node.motion.to === "string"
              ? {
                  ...(node.motion.to === "target-x" && {
                    ...(node.motion.ahead !== undefined && {
                      ahead: node.motion.ahead * tile,
                    }),
                    maxLead: node.motion.maxLead * tile,
                  }),
                  bounds: {
                    height: node.motion.bounds.height * tile,
                    width: node.motion.bounds.width * tile,
                    x: node.motion.bounds.x * tile,
                    y: node.motion.bounds.y * tile,
                  },
                }
              : { to: { x: node.motion.to.x * tile, y: node.motion.to.y * tile } }
          : {}),
        ...(node.motion.kind === "hop" ? { hopHeight: node.motion.hopHeight * tile } : {}),
        ...((node.motion.kind === "move" || node.motion.kind === "hop") &&
        node.motion.distance !== undefined
          ? { distance: node.motion.distance * tile }
          : {}),
      };
}

// Resolve a complete graph once; malformed transitions fail before a stage starts. The
// character, when given, names the boss in errors that carry it.
export function layoutBehaviour(
  tile: number,
  plan: BehaviourPlan,
  character?: string,
): BehaviourPlan {
  validatePlan(plan);
  const { idleWatchdog: watchdog, scorer, wander } = plan;
  const states = Object.fromEntries(
    Object.entries(plan.states).map(([key, node]) => {
      if (
        node.transitions.some(({ score }) => score) &&
        (key !== scorer?.engaged ||
          !node.transitions.every(
            ({ score }) =>
              !score ||
              (isNonnegative(score.base) && (score.special === true || score.special === false)),
          ))
      ) {
        throw new Error(`Scored transitions require the scorer's engaged state in ${key}`);
      }
      validateAttack(plan, key, node);
      validateMotion(plan, key, node);
      const onEnter = node.onEnter?.map((action) => layoutAction(tile, key, action));
      const transitions = node.transitions.map((transition) => {
        if (!plan.states[transition.to] || transition.when.length === 0) {
          throw new Error(`Invalid behaviour transition in ${key}`);
        }
        return {
          ...transition,
          ...(transition.score && {
            score: {
              ...transition.score,
              considerations: transition.score.considerations.map((consideration) =>
                scaleConsideration(tile, consideration),
              ),
            },
          }),
          when: transition.when.map((condition) =>
            layoutCondition(tile, plan, character, key, node, condition),
          ),
        };
      });
      return [
        key,
        {
          ...node,
          ...(onEnter && { onEnter }),
          ...(node.track && { track: { ...node.track, distance: node.track.distance * tile } }),
          motion: layoutMotion(tile, node),
          transitions,
        },
      ];
    }),
  );
  return {
    ...plan,
    ...(scorer && {
      scorer: {
        ...scorer,
        moves: scorer.moves.map((entry) => ({
          ...entry,
          considerations: entry.considerations.map((consideration) =>
            scaleConsideration(tile, consideration),
          ),
          move:
            entry.move.kind === "chase"
              ? entry.move
              : entry.move.kind === "cut-off"
                ? { ...entry.move, maxLead: entry.move.maxLead * tile }
                : { ...entry.move, distance: entry.move.distance * tile },
        })),
      },
    }),
    ...(watchdog && {
      idleWatchdog: {
        ...watchdog,
        distance: watchdog.distance * tile,
        minMovement: watchdog.minMovement * tile,
      },
    }),
    ...(plan.pursuit && {
      pursuit: {
        ...plan.pursuit,
        distance: plan.pursuit.distance * tile,
        ...(plan.pursuit.escapeDistance !== undefined && {
          escapeDistance: plan.pursuit.escapeDistance * tile,
        }),
        ...(plan.pursuit.screen && {
          screen: {
            margin: plan.pursuit.screen.margin * tile,
            width: plan.pursuit.screen.width * tile,
          },
        }),
        ...(plan.pursuit.pace && {
          pace: {
            ...plan.pursuit.pace,
            distance: plan.pursuit.pace.distance * tile,
            speed: plan.pursuit.pace.speed * tile,
          },
        }),
      },
    }),
    ...(wander && {
      wander: {
        ...wander,
        range: wander.range * tile,
        ...(wander.walk && {
          walk: {
            distance: {
              max: wander.walk.distance.max * tile,
              min: wander.walk.distance.min * tile,
            },
            speed: wander.walk.speed * tile,
          },
        }),
      },
    }),
    distance: plan.distance * tile,
    states,
  };
}
