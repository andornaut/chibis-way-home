import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";

import type { BehaviourMotion, BehaviourPlan } from "../../data/types/index.ts";

type GroundPursuit = Extract<BehaviourMotion, { readonly mode: "ground" }>;
// A ground pursuit with its traversal physics.
export type GroundTraversalMotion = GroundPursuit & {
  readonly traversal: NonNullable<GroundPursuit["traversal"]>;
};

type FlyPursuit = Extract<BehaviourMotion, { readonly kind: "pursue"; readonly mode: "fly" }>;
// A motion whose own position can satisfy an arrived condition: a flight to its destination or
// support, or an overhead pursuit to its approach goal.
export type PositionArrivalMotion =
  | Extract<BehaviourMotion, { readonly kind: "fly" }>
  | (FlyPursuit & { readonly overhead: NonNullable<FlyPursuit["overhead"]> });

export function arrivesByPosition(motion: BehaviourMotion): motion is PositionArrivalMotion {
  return (
    motion.kind === "fly" ||
    (motion.kind === "pursue" && motion.mode === "fly" && motion.overhead !== undefined)
  );
}

// A motion that needs support under the body: a flight to support or a wait that requires it.
// Its arrived transitions take support contact as arrival.
export function needsSupport(motion: BehaviourMotion): boolean {
  return (
    (motion.kind === "fly" && motion.to === "support") ||
    (motion.kind === "wait" && motion.support === "required")
  );
}

// Whether an arrived condition can ever hold in a state with this motion.
export function canArrive(motion: BehaviourMotion): boolean {
  return arrivesByPosition(motion) || needsSupport(motion);
}

function hasTraversal(motion: GroundPursuit): motion is GroundTraversalMotion {
  return Boolean(motion.traversal);
}

export interface PursuitKinds {
  readonly flight: boolean;
  readonly flyGateway: string | undefined;
  readonly groundTraversal: boolean;
  // The first ground pursuit with a traversal profile and the first overhead flight, in state
  // order.
  readonly groundTraversalMotion: GroundTraversalMotion | undefined;
  readonly overhead: BehaviourMotion | undefined;
}

const pursuitKindsCache = new WeakMap<BehaviourPlan, PursuitKinds>();

export function pursuitKinds(plan: BehaviourPlan): PursuitKinds {
  return getOrInsertComputed(plan, computePursuitKinds, pursuitKindsCache);
}

function computePursuitKinds(plan: BehaviourPlan): PursuitKinds {
  let flight = false;
  let flyGateway: string | undefined;
  let groundTraversal = false;
  let groundTraversalMotion: GroundTraversalMotion | undefined;
  let overhead: BehaviourMotion | undefined;
  for (const [key, { motion }] of Object.entries(plan.states)) {
    if (motion.kind === "pursue") {
      flight ||= motion.mode === "fly";
      if (motion.mode === "fly") {
        flyGateway ??= key;
        if (motion.overhead) {
          overhead ??= motion;
        }
      }
      groundTraversal ||= motion.mode === "ground" && Boolean(motion.traversal);
      if (motion.mode === "ground" && hasTraversal(motion)) {
        groundTraversalMotion ??= motion;
      }
    }
  }
  return { flight, flyGateway, groundTraversal, groundTraversalMotion, overhead };
}
