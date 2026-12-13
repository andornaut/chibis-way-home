import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";

import { collisionCandidates, EDGE } from "../../core/index.ts";
import type { ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import type { BehaviourTrack, BehaviourWorld } from "./behaviourReach.ts";

type Span = readonly [number, number];
interface Corridor {
  readonly floors: readonly Span[];
  readonly cuts: readonly Span[];
  readonly allowed: readonly Span[];
}
const CACHE_LIMIT = 8;
const CACHE = new WeakMap<readonly Rect[], WeakMap<ObjectLayout, Map<string, Corridor>>>();
const createCorridors = (): Map<string, Corridor> => new Map();

function union(spans: readonly Span[]): Span[] {
  const result: [number, number][] = [];
  for (const [left, right] of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = result.at(-1);
    if (last && left <= last[1] + EDGE) {
      last[1] = Math.max(last[1], right);
    } else {
      result.push([left, right]);
    }
  }
  return result;
}
function allowedOrigins(floors: readonly Span[], cuts: readonly Span[], box: Rect): Span[] {
  let spans: Span[] = floors
    .map(([left, right]): Span => [left - box.x, right - box.x - box.width])
    .filter(([left, right]) => right >= left);
  for (const [from, to] of cuts) {
    const next: Span[] = [];
    for (const [left, right] of spans) {
      if (from >= right || to <= left) {
        next.push([left, right]);
      } else {
        if (from >= left) {
          next.push([left, from]);
        }
        if (to <= right) {
          next.push([to, right]);
        }
      }
    }
    spans = next;
  }
  return spans;
}
function blocksAtFloor(rect: Rect, box: Rect): boolean {
  return rect.y < box.y + box.height - EDGE && rect.y + rect.height > box.y + EDGE;
}
function staticCorridor(
  object: ObjectLayout,
  world: BehaviourWorld,
  floor: number,
  tolerance: number,
  track: BehaviourTrack,
  box: Rect,
): Corridor {
  let objects = CACHE.get(world.solids);
  if (!objects) {
    objects = new WeakMap();
    CACHE.set(world.solids, objects);
  }
  const entries = getOrInsertComputed(object, createCorridors, objects);
  const key = [
    floor,
    tolerance,
    track.origin?.x ?? object.origin.x,
    track.distance,
    box.x,
    box.y,
    box.width,
    box.height,
  ].join(":");
  const cached = entries.get(key);
  if (cached) {
    return cached;
  }
  const origin = track.origin ?? object.origin;
  const low = Math.min(origin.x, origin.x + track.distance);
  const high = Math.max(origin.x, origin.x + track.distance);
  const top = Math.min(box.y, floor - tolerance - EDGE);
  const bottom = Math.max(box.y + box.height, floor + tolerance + EDGE);
  const solids = collisionCandidates(world.solids, {
    height: bottom - top,
    width: high - low + box.width + 2 * EDGE,
    x: low + box.x - EDGE,
    y: top,
  });
  const floors = union(
    solids
      .filter((rect) => Math.abs(rect.y - floor) <= tolerance + EDGE)
      .map((rect): Span => [rect.x, rect.x + rect.width]),
  );
  const cuts = solids
    .filter((rect) => blocksAtFloor(rect, box))
    .map((rect): Span => [rect.x - box.x - box.width, rect.x + rect.width - box.x]);
  const result = { allowed: allowedOrigins(floors, cuts, box), cuts, floors };
  if (entries.size >= CACHE_LIMIT) {
    const first = entries.keys().next().value;
    if (first !== undefined) {
      entries.delete(first);
    }
  }
  entries.set(key, result);
  return result;
}

export function groundSpans(
  object: ObjectLayout,
  world: BehaviourWorld,
  floor: number,
  tolerance: number,
  track: BehaviourTrack,
  baselineBox: Rect,
  walls: boolean,
): readonly Span[] {
  const cached = staticCorridor(object, world, floor, tolerance, track, baselineBox);
  const floors: Span[] = [];
  const cuts: Span[] = [];
  for (const platform of world.platforms ?? []) {
    if (platform.owner === object) {
      continue;
    }
    const rect = platform.rect;
    if (Math.abs(rect.y - floor) <= tolerance + EDGE) {
      floors.push([rect.x, rect.x + rect.width]);
    }
    if (walls && platform.collision === "solid" && blocksAtFloor(rect, baselineBox)) {
      cuts.push([rect.x - baselineBox.x - baselineBox.width, rect.x + rect.width - baselineBox.x]);
    }
  }
  if (!walls) {
    return allowedOrigins(union([...cached.floors, ...floors]), [], baselineBox);
  }
  return floors.length === 0 && cuts.length === 0
    ? cached.allowed
    : allowedOrigins(union([...cached.floors, ...floors]), [...cached.cuts, ...cuts], baselineBox);
}

export function spanEnd(
  object: ObjectLayout,
  spans: readonly Span[],
  track: BehaviourTrack,
  at: Point,
  desired: number,
): number {
  const origin = track.origin ?? object.origin;
  const low = Math.min(origin.x, origin.x + track.distance);
  const high = Math.max(origin.x, origin.x + track.distance);
  for (const [left, right] of spans) {
    const from = Math.max(low, left);
    const to = Math.min(high, right);
    if (at.x >= from - EDGE && at.x <= to + EDGE) {
      return clampFromMinimum(from, to, desired);
    }
  }
  return at.x;
}
