import { rectsOverlap, spanInsideWithin } from "@andornaut/game-kit/runtime/rect";

import { collisionCandidates, EDGE, xSpan } from "../../core/index.ts";
import type { ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import type { BehaviourWorld } from "./behaviourReach.ts";

export function supports(object: ObjectLayout, world: BehaviourWorld): readonly Rect[] {
  return [
    ...world.solids,
    ...(world.platforms ?? []).filter(({ owner }) => owner !== object).map(({ rect }) => rect),
  ];
}
// Other objects' hazards as a flight or landing plan must avoid them: a moving hazard by all it
// can reach before the idle watchdog would move the flyer on, when that is certified, so a perch
// or route never lies in its lane.
export function hazardReach(object: ObjectLayout, world: BehaviourWorld): readonly Rect[] {
  const frame = world.traversalFrame;
  const horizon = object.behaviour?.idleWatchdog?.seconds ?? 0;
  return (world.hazards ?? []).flatMap(({ boundsAt, owner, rect }) => {
    if (owner === object) {
      return [];
    }
    const reach = frame && horizon > 0 ? boundsAt?.(frame.timeSeconds + horizon) : undefined;
    return reach ? [rect, reach] : [rect];
  });
}
// Other objects' solid platforms and hazards, in obstacle order after the terrain candidates.
export function movingObstacles(object: ObjectLayout, world: BehaviourWorld): readonly Rect[] {
  return [
    ...(world.platforms ?? [])
      .filter(({ collision, owner }) => collision === "solid" && owner !== object)
      .map(({ rect }) => rect),
    ...hazardReach(object, world),
  ];
}
export function obstacles(
  object: ObjectLayout,
  world: BehaviourWorld,
  body: Rect,
): readonly Rect[] {
  return [...collisionCandidates(world.solids, body), ...movingObstacles(object, world)];
}

// The hitbox's horizontal span for either facing, relative to the frame origin.
function feet(object: ObjectLayout): readonly [number, number] {
  const box = object.hitbox;
  if (!box) {
    return [0, object.width];
  }
  return [
    Math.max(box.x, object.width - box.x - box.width),
    Math.min(box.x + box.width, object.width - box.x),
  ];
}

export function contacts(object: ObjectLayout, at: Point, rect: Rect): number {
  const [left, right] = feet(object);
  return Math.abs(at.y + object.height - rect.y) <= EDGE
    ? Math.min(at.x + right, rect.x + rect.width) - Math.max(at.x + left, rect.x)
    : 0;
}

// Whether the body overlaps terrain, another object's solid platform or a hazard.
function blocked(object: ObjectLayout, world: BehaviourWorld, body: Rect): boolean {
  for (const rect of collisionCandidates(world.solids, body)) {
    if (rectsOverlap(body, rect)) {
      return true;
    }
  }
  for (const { collision, owner, rect } of world.platforms ?? []) {
    if (collision === "solid" && owner !== object && rectsOverlap(body, rect)) {
      return true;
    }
  }
  for (const { owner, rect } of world.hazards ?? []) {
    if (owner !== object && rectsOverlap(body, rect)) {
      return true;
    }
  }
  return false;
}

// Ordinary support contact: a clear body whose feet rest on a support top under part of its
// hitbox. Destinations use supportedLanding, which needs the whole frame on one support.
export function supportContact(object: ObjectLayout, world: BehaviourWorld, at: Point): boolean {
  if (blocked(object, world, { ...at, height: object.height, width: object.width })) {
    return false;
  }
  for (const rect of world.solids) {
    if (contacts(object, at, rect) > EDGE) {
      return true;
    }
  }
  for (const { owner, rect } of world.platforms ?? []) {
    if (owner !== object && contacts(object, at, rect) > EDGE) {
      return true;
    }
  }
  return false;
}

function fitsOn(object: ObjectLayout, at: Point, rect: Rect): boolean {
  return (
    Math.abs(at.y + object.height - rect.y) <= EDGE &&
    spanInsideWithin(EDGE, xSpan(rect), { length: object.width, start: at.x })
  );
}

// The body is clear of terrain, other objects' solid platforms and hazards, and rests on
// terrain or another object's platform.
export function supportedLanding(object: ObjectLayout, world: BehaviourWorld, at: Point): boolean {
  if (blocked(object, world, { ...at, height: object.height, width: object.width })) {
    return false;
  }
  for (const rect of world.solids) {
    if (fitsOn(object, at, rect)) {
      return true;
    }
  }
  for (const { owner, rect } of world.platforms ?? []) {
    if (owner !== object && fitsOn(object, at, rect)) {
      return true;
    }
  }
  return false;
}
