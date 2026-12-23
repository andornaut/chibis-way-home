// The evade playtest's route progress: which physical goal a route heads for, and the hold at a
// completed goal.
import type { MapNode } from "@andornaut/game-kit/runtime/terrain/movementMap";

import { EDGE } from "../core/index.ts";
import { TILE } from "../data/screen.ts";
import type { BirdTuning, Point } from "../data/types/index.ts";
import { birdBox, type BirdState, stepBird } from "../rules/bird/index.ts";
import type { MapSupport, MapTerrain } from "../rules/boss/index.ts";
import type { ZoneInput } from "../rules/zone/index.ts";
import { type EvadeControllerFailure, STILL } from "./evadeFollow.ts";
import type { LaunchMove } from "./evadeLaunch.ts";

export interface RouteProgressGoal {
  readonly point: Readonly<Point>;
  readonly support: MapSupport;
}

export type RouteSelectionContext = "ordinary" | "reaction" | "threat";
type RouteProgressIntent = "exit" | "ordinary" | "reaction" | "shelter";

export function createRouteProgress(physicalGoals: readonly RouteProgressGoal[]) {
  const goals = physicalGoals.map(({ point, support }) => ({ point: { ...point }, support }));
  const completed = new Map<MapSupport, Set<string>>();
  let intent: RouteProgressIntent | undefined;
  const key = ({ point }: RouteProgressGoal) => `${point.x},${point.y}`;
  const visited = (goal: RouteProgressGoal) => completed.get(goal.support)?.has(key(goal)) === true;
  const arrived = (actual: RouteProgressGoal | undefined, goal: RouteProgressGoal) =>
    actual !== undefined &&
    actual.support === goal.support &&
    Math.abs(actual.point.x - goal.point.x) <= TILE / 2 &&
    Math.abs(actual.point.y - goal.point.y) <= EDGE;
  const reset = () => completed.clear();
  return {
    arrived,
    enter(next: RouteProgressIntent) {
      if (intent !== next) {
        reset();
        intent = next;
      }
    },
    observe(actual: RouteProgressGoal | undefined) {
      const reached = goals.filter((goal) => arrived(actual, goal));
      const mark = () => {
        for (const goal of reached) {
          const keys = completed.get(goal.support) ?? new Set<string>();
          keys.add(key(goal));
          completed.set(goal.support, keys);
        }
      };
      mark();
      if (goals.length > 0 && goals.every(visited)) {
        reset();
        mark();
      }
    },
    reset,
    select<T>(
      context: RouteSelectionContext,
      ranked: readonly { readonly goal: RouteProgressGoal | undefined; readonly value: T }[],
    ) {
      return (
        context === "ordinary"
          ? (ranked.find(({ goal }) => goal !== undefined && !visited(goal)) ?? ranked[0])
          : ranked[0]
      )?.value;
    },
  };
}

export function dispatchRoute<T>(
  actions: {
    readonly exit: () => T;
    readonly follow: () => T;
    readonly hold: () => T;
    readonly shelter: () => T;
    readonly unknown: () => T;
  },
  context: {
    readonly arrived: boolean;
    readonly exiting: boolean;
    readonly onward: boolean;
    readonly sheltered: boolean;
    readonly threatened: boolean;
  },
): T {
  if (context.exiting) {
    return actions.exit();
  }
  if (context.sheltered) {
    return actions.shelter();
  }
  if (context.onward) {
    return actions.follow();
  }
  if (!context.threatened && context.arrived) {
    return actions.hold();
  }
  return actions.unknown();
}

export function completedGoalHold(
  tuning: BirdTuning,
  seconds: number,
  terrain: MapTerrain,
  safeStep: (from: number, to: number, move: LaunchMove) => boolean,
  context: {
    readonly bird: BirdState;
    readonly bounds: { readonly backX: number; readonly exitX: number };
    readonly goal: RouteProgressGoal;
    readonly maskValid: boolean;
    readonly node: MapNode<MapSupport>;
    readonly projectilesKnown: boolean;
  },
): { readonly input: ZoneInput; readonly kind: "hold" } | EvadeControllerFailure {
  const { bird, goal, maskValid, node, projectilesKnown } = context;
  if (!projectilesKnown) {
    return { kind: "unknown", problem: "completed-goal hold lacks a known projectile observation" };
  }
  const body = birdBox(tuning, bird);
  const supported = (actual: BirdState) => {
    const box = birdBox(tuning, actual);
    return (
      actual.grounded &&
      goal.support === node.supportId &&
      box.x >= node.left - EDGE &&
      box.x <= node.right + EDGE &&
      Math.abs(box.y + box.height - node.y) <= EDGE &&
      terrain.area.colliders.some(
        ({ after, before, supportId }) =>
          supportId === node.supportId &&
          before.x === after.x &&
          before.y === after.y &&
          before.width === after.width &&
          before.height === after.height &&
          Math.abs(box.y + box.height - before.y) <= EDGE &&
          box.x >= before.x - EDGE &&
          box.x + box.width <= before.x + before.width + EDGE,
      )
    );
  };
  if (
    !maskValid ||
    !supported(bird) ||
    Math.abs(body.x + body.width / 2 - goal.point.x) > TILE / 2 ||
    Math.abs(body.y + body.height - goal.point.y) > EDGE
  ) {
    return { kind: "unsafe", problem: "completed-goal hold no longer has valid arrived support" };
  }
  const predicted = stepBird(
    tuning,
    terrain.world.solids,
    terrain.area.colliders.filter(({ kind }) => kind === "ledge").map(({ before }) => before),
    seconds,
    STILL,
    bird,
  );
  const predictedBody = birdBox(tuning, predicted);
  if (
    predictedBody.x < context.bounds.backX ||
    predictedBody.x + predictedBody.width > context.bounds.exitX
  ) {
    return { kind: "unsafe", problem: "completed-goal braking step crosses the area boundary" };
  }
  if (!supported(predicted) || !safeStep(body.x, predictedBody.x, 0)) {
    return { kind: "unsafe", problem: "completed-goal braking step leaves safe support" };
  }
  return { input: STILL, kind: "hold" };
}
