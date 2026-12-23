import type { BehaviourPlan } from "../data/types/index.ts";

// Whether any state of the plan flies.
export const flies = (plan: BehaviourPlan) =>
  Object.values(plan.states).some(
    ({ motion }) => motion.kind === "fly" || (motion.kind === "pursue" && motion.mode === "fly"),
  );

// Whether the state holds a ground boss to support. A flyer's states do not, and neither does
// an attack's tell that waits on a vertical track: the boss holds it where its climb ended.
export function keepsFooting(plan: BehaviourPlan, state: string): boolean {
  const node = plan.states[state]!;
  const verticalTell =
    node.attack?.phase === "tell" &&
    node.motion.kind === "wait" &&
    (node.track ?? plan).axis === "y";
  return !flies(plan) && !verticalTell;
}
