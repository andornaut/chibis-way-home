import { rectAt } from "../../core/index.ts";
import type { BirdTuning, ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import { axisOf, birdBox, type BirdState, type Track } from "../bird/index.ts";

// Where an object is on its track at seconds.
export function pathAt(object: ObjectLayout, track: Track, seconds: number): Point {
  const offset = track.at(seconds);
  return { x: object.origin.x + offset.x, y: object.origin.y + offset.y };
}

export const centreOf = (rect: Rect): Point => ({
  x: rect.x + rect.width / 2,
  y: rect.y + rect.height / 2,
});

// Where an object goes this step. Without a reaction, it follows its track. Within its reaction's
// range of him it moves along its motion's axis, away from him or toward him; out of range it
// heads back to its track, at the reaction's speed either way.
export function objectStep(
  tuning: BirdTuning,
  object: ObjectLayout,
  seconds: number,
  path: Point,
  bird: BirdState,
  at: Point,
): Point {
  const { reaction } = object;
  if (reaction.kind === "none") {
    return path;
  }
  const reach = reaction.speed * seconds;
  const mine = centreOf(rectAt(object, at));
  const hers = centreOf(birdBox(tuning, bird));
  if (Math.hypot(hers.x - mine.x, hers.y - mine.y) <= reaction.range) {
    const axis = axisOf(object.motion.direction);
    const toward = (hers.x - mine.x) * axis.x + (hers.y - mine.y) * axis.y >= 0 ? 1 : -1;
    const sign = reaction.kind === "approach" ? toward : -toward;
    return { x: at.x + axis.x * sign * reach, y: at.y + axis.y * sign * reach };
  }
  const dx = path.x - at.x;
  const dy = path.y - at.y;
  const away = Math.hypot(dx, dy);
  return away <= reach ? path : { x: at.x + (dx / away) * reach, y: at.y + (dy / away) * reach };
}
