import { EDGE } from "../../core/index.ts";
import type { BirdTuning, ObjectLayout, Point } from "../../data/types/index.ts";
import { birdBox, type BirdState } from "../bird/index.ts";
import { attackReady } from "./behaviourAttack.ts";
import { type BehaviourWorld, overheadFlightRoute } from "./behaviourReach.ts";
import { insideScreen, screenBand } from "./behaviourScreen.ts";
import type { BehaviourState } from "./behaviourState.ts";
import { contactBox, nodeOf } from "./behaviourTrack.ts";
import { targetVisible } from "./perception.ts";

type PacePerception = {
  readonly target: BirdState;
  readonly tuning: BirdTuning;
  readonly world: BehaviourWorld;
};
export interface FlightPace {
  // The body left x the pace turns about, kept by a pace that has no goal of its own.
  readonly centre?: number;
  readonly direction: -1 | 1;
}

// One slice of a pace about `centre` at its height: the plan's pace distance at the pace speed.
// Each end lies inside Chibi's screen on a direct overhead route, which holds the leash, the
// frame and the body's clearance; a side without such an end, or other than `only`, turns at
// the centre. Undefined when no side is open.
function paceAbout(
  perception: PacePerception,
  object: ObjectLayout,
  at: Point,
  centre: Point,
  state: BehaviourState,
  slice: number,
  only?: -1 | 1,
): { readonly direction: -1 | 1; readonly to: Point } | undefined {
  const pace = object.behaviour!.pursuit!.pace!;
  const band = screenBand(perception.tuning, perception.target, object);
  const end = (direction: -1 | 1) => {
    const x = centre.x + (direction * pace.distance) / 2;
    return (only ?? direction) === direction &&
      (!band || insideScreen(band, x)) &&
      overheadFlightRoute(perception.world, object, at, { x, y: centre.y })?.length === 2
      ? x
      : centre.x;
  };
  const first = state.flightPace?.direction ?? only ?? state.facing;
  for (const direction of [first, first === 1 ? -1 : 1] as const) {
    const remaining = (end(direction) - at.x) * direction;
    if (remaining > EDGE) {
      return {
        direction,
        to: { x: at.x + direction * Math.min(remaining, pace.speed * slice), y: centre.y },
      };
    }
  }
  return undefined;
}

// An engaged overhead flyer at its approach goal, outside its attack states, with its attack not
// yet ready or Chibi out of sight, paces about the goal. A pace starts at the goal and lasts
// while the body stays within the pace span of it. Undefined when it does not pace.
export function overheadPace(
  perception: PacePerception,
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
  return paceAbout(perception, object, at, goal, state, slice);
}

// A flyer with no landing outside its keep-away paces about where the wait began, at its
// height, so it stays in the air and keeps moving. After an ended chase it uses only the side
// away from Chibi, so it never comes closer to him than where the wait began. Undefined without
// a pace or an open side.
export function landingPace(
  perception: PacePerception,
  object: ObjectLayout,
  at: Point,
  state: BehaviourState,
  slice: number,
): { readonly pace: FlightPace; readonly to: Point } | undefined {
  if (!object.behaviour?.pursuit?.pace) {
    return undefined;
  }
  const centre = state.flightPace?.centre ?? at.x;
  const chibi = birdBox(perception.tuning, perception.target);
  const away =
    state.pursuit?.phase !== "escaped"
      ? undefined
      : centre + object.width / 2 < chibi.x + chibi.width / 2
        ? -1
        : 1;
  const paced = paceAbout(perception, object, at, { x: centre, y: at.y }, state, slice, away);
  return paced && { pace: { centre, direction: paced.direction }, to: paced.to };
}
