import { EDGE } from "../../core/index.ts";
import type { BirdTuning, ObjectLayout, Point } from "../../data/types/index.ts";
import type { BirdState } from "../bird/index.ts";
import type { BehaviourWorld } from "./behaviourReach.ts";
import { nodeOf } from "./behaviourTrack.ts";
import { supports } from "./landingContact.ts";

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
export function avoidsHeight(avoid: LandingAvoid, y: number): boolean {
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

// The keep-away of the plan for a landing chosen now in the state `key`, measured from Chibi's
// position and the support under him. A committed attack's landings have none.
export function landingAvoid(
  {
    target,
    tuning,
    world,
  }: { readonly target: BirdState; readonly tuning: BirdTuning; readonly world: BehaviourWorld },
  object: ObjectLayout,
  key: string,
): LandingAvoid | undefined {
  const distance = object.behaviour?.landingKeepAway;
  if (distance === undefined || nodeOf(object, key).attack?.phase === "committed") {
    return undefined;
  }
  const feet = target.y + tuning.height;
  const tops = supports(object, world)
    .filter(
      (rect) =>
        rect.y >= feet - EDGE && rect.x < target.x + tuning.width && rect.x + rect.width > target.x,
    )
    .map((rect) => rect.y);
  return {
    ...(tops.length > 0 && { below: Math.min(...tops) }),
    centre: target.x + tuning.width / 2,
    distance,
    feet,
  };
}
