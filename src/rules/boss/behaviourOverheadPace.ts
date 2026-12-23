import { EDGE } from "../../core/index.ts";
import type { BirdTuning, ObjectLayout, Point } from "../../data/types/index.ts";
import { birdBox, type BirdState } from "../bird/index.ts";
import { attackReady } from "./behaviourAttack.ts";
import { type BehaviourWorld, overheadFlightRoute } from "./behaviourReach.ts";
import { insideScreen, screenBand } from "./behaviourScreen.ts";
import type { BehaviourState } from "./behaviourState.ts";
import { contactBox, nodeOf } from "./behaviourTrack.ts";
import { targetVisible } from "./perception.ts";

// An engaged overhead flyer at its approach goal, outside its attack states, with its attack not
// yet ready or Chibi out of sight, paces the plan's pace distance about the goal at the pace
// speed and the goal's height. A pace starts at the goal and lasts while the body stays within
// the pace span of it. Each end lies inside Chibi's screen on a direct overhead route, which
// holds the leash, the frame and the body's clearance; a side without such an end turns at the
// goal. Undefined when it does not pace.
export function overheadPace(
  perception: {
    readonly target: BirdState;
    readonly tuning: BirdTuning;
    readonly world: BehaviourWorld;
  },
  object: ObjectLayout,
  at: Point,
  goal: Point,
  state: BehaviourState,
  slice: number,
): { readonly direction: -1 | 1; readonly to: Point } | undefined {
  const pace = object.behaviour?.pursuit?.pace;
  const offset = at.x - goal.x;
  if (
    !pace ||
    state.pursuit?.phase !== "engaged" ||
    (attackReady(state) &&
      targetVisible(
        perception.world,
        object,
        contactBox(object, at, state.facing, state.axis),
        birdBox(perception.tuning, perception.target),
      )) ||
    nodeOf(object, state.stateKey).attack ||
    Math.abs(at.y - goal.y) > EDGE ||
    Math.abs(offset) > (state.flightPace === undefined ? EDGE : pace.distance / 2 + EDGE)
  ) {
    return undefined;
  }
  const band = screenBand(perception.tuning, perception.target, object);
  // A side whose end is not allowed turns at the goal.
  const end = (direction: -1 | 1) => {
    const x = goal.x + (direction * pace.distance) / 2;
    return (!band || insideScreen(band, x)) &&
      overheadFlightRoute(perception.world, object, at, { x, y: goal.y })?.length === 2
      ? x
      : goal.x;
  };
  const first = state.flightPace ?? state.facing;
  for (const direction of [first, first === 1 ? -1 : 1] as const) {
    const remaining = (end(direction) - at.x) * direction;
    if (remaining > EDGE) {
      return {
        direction,
        to: { x: at.x + direction * Math.min(remaining, pace.speed * slice), y: goal.y },
      };
    }
  }
  return undefined;
}
