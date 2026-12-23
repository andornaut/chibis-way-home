import {
  findTraversal,
  stepTraversal,
  type TraversalInput,
  type TraversalResult,
} from "@andornaut/game-kit/runtime/terrain/traversal";

import { EDGE } from "../../core/index.ts";
import { BEHAVIOUR_TRAVERSAL_SEARCH } from "../../data/behaviours.ts";
import type { ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import type { BehaviourWorld } from "./behaviourReach.ts";
import { type GroundMotion, observeTraversalWork, traversalContext } from "./behaviourTraversal.ts";
import { intersects, traversalGoal, type TraversalSupport } from "./behaviourTraversalGoals.ts";

export interface BehaviourRearmState {
  readonly searchedAt?: Point;
  readonly visible: boolean;
  readonly stateKey: string;
  readonly supports: readonly TraversalSupport[];
  readonly goal?: Rect;
  readonly geometry: string;
  readonly inputs: readonly TraversalInput[];
  readonly status: TraversalResult<TraversalSupport>["status"];
}

// Retry a jump-only reach proof on scene/graph/support events, never each patrol position. An
// exhausted proof is unknown, not unreachable. Pursuers with a movement map rearm from its path
// instead; this direct search serves fixtures and predictions without one.
export function probeRearm(
  world: BehaviourWorld,
  seconds: number,
  object: ObjectLayout,
  motion: GroundMotion,
  anchor: Point,
  stateKey: string,
  visible: boolean,
  previous: BehaviourRearmState | undefined,
  at: Point,
  target: Rect,
): { readonly rearm: BehaviourRearmState; readonly reachable?: boolean } {
  const context = traversalContext(world, seconds, object, motion);
  const frame = world.traversalFrame;
  const body = { ...at, height: object.height, width: object.width };
  const geometry = context?.sampleColliders(frame!.timeSeconds, seconds, body);
  const supports =
    geometry?.colliders
      .filter(
        ({ before }) =>
          Math.abs(before.y - at.y - object.height) <= EDGE &&
          before.x < at.x + object.width &&
          before.x + before.width > at.x,
      )
      .map(({ supportId }) => supportId) ?? [];
  const goal = traversalGoal(world, object, anchor, target);
  const local = goal
    ? {
        height: Math.max(at.y + object.height, goal.y + goal.height) - Math.min(at.y, goal.y),
        width: Math.max(at.x + object.width, goal.x + goal.width) - Math.min(at.x, goal.x),
        x: Math.min(at.x, goal.x),
        y: Math.min(at.y, goal.y),
      }
    : body;
  const key =
    (frame?.platforms ?? [])
      .filter(({ after, before }) => intersects(before, local) || intersects(after, local))
      .map(({ after, before }) => [before.x, before.y, after.x, after.y].join(":"))
      .join(";") + (frame?.crumbling?.key ?? "");
  const changed =
    !previous ||
    !previous.visible ||
    previous.stateKey !== stateKey ||
    previous.geometry !== key ||
    previous.supports.length !== supports.length ||
    supports.some((support, index) => support !== previous.supports[index]) ||
    !goal ||
    !previous.goal ||
    (["x", "y", "width", "height"] as const).some((axis) => goal[axis] !== previous.goal![axis]);
  let inputs = previous?.inputs ?? [];
  let status = previous?.status ?? "geometry-unavailable";
  let searchedAt = previous?.searchedAt;
  if (changed) {
    status = "geometry-unavailable";
    inputs = [];
  }
  if (visible && changed && context && frame && goal && geometry?.complete) {
    const start = { ...at, fallFromY: at.y + object.height, grounded: true, vy: 0 };
    const result = findTraversal(context, {
      ...BEHAVIOUR_TRAVERSAL_SEARCH.budget,
      goal,
      start,
      timeSeconds: frame.timeSeconds,
    });
    observeTraversalWork(world, result);
    inputs = result.status === "found" ? result.inputs : [];
    status = result.status;
    searchedAt = at;
  }
  let reachable: boolean | undefined;
  if (visible && status === "found" && context && frame && goal && geometry?.complete) {
    const first = inputs[0];
    // A cached witness is eligible only if its actual first movement still validates.
    const checked = stepTraversal(
      context,
      { jump: first?.jump ?? false, move: first?.move ?? 0, timeSeconds: frame.timeSeconds },
      { ...at, fallFromY: at.y + object.height, grounded: true, vy: 0 },
    );
    if (checked.status === "ok") {
      reachable = true;
    } else {
      status =
        checked.status === "geometry-unavailable" ? "geometry-unavailable" : "budget-exhausted";
    }
  } else if (visible && status === "unreachable" && goal && geometry?.complete) {
    reachable = false;
  }
  return {
    rearm: {
      geometry: key,
      ...(goal && { goal }),
      inputs,
      ...(searchedAt && { searchedAt }),
      stateKey,
      status,
      supports,
      visible,
    },
    ...(reachable !== undefined && { reachable }),
  };
}
