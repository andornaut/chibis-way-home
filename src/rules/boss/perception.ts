import { containsPoint } from "@andornaut/game-kit/runtime/rect";

import { cameraScroll } from "../../camera/index.ts";
import { CAMERA } from "../../data/camera.ts";
import { SCREEN } from "../../data/screen.ts";
import type { AreaLayout, BirdTuning, ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import type { BirdState } from "../bird/index.ts";
import type { BehaviourWorld } from "./behaviourReach.ts";

export function currentScreen(tuning: BirdTuning, area: AreaLayout, bird: BirdState): Rect {
  return {
    ...SCREEN,
    ...cameraScroll(CAMERA, SCREEN, area, {
      x: bird.x + tuning.width / 2,
      y: bird.y + tuning.height,
    }),
  };
}

export function targetInSameChunk(world: BehaviourWorld, observer: Rect, target: Rect): boolean {
  const observerX = observer.x + observer.width / 2;
  const targetX = target.x + target.width / 2;
  return (world.chunks ?? []).some(
    ({ width, x }) =>
      observerX >= x && observerX < x + width && targetX >= x && targetX < x + width,
  );
}

function insideView(view: Rect | undefined, point: Point): boolean {
  return view !== undefined && containsPoint(view, point.x, point.y);
}

export function targetInCurrentView(world: BehaviourWorld, observer: Rect, target: Rect): boolean {
  return [observer, target].every((rect) =>
    insideView(world.view, { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }),
  );
}

// Whether the observer notices the target: they share a chunk, or both are on screen.
export function targetNoticed(world: BehaviourWorld, observer: Rect, target: Rect): boolean {
  return targetInSameChunk(world, observer, target) || targetInCurrentView(world, observer, target);
}

function crosses(rect: Rect, from: Point, to: Point): boolean {
  let near = 0;
  let far = 1;
  for (const [axis, size] of [
    ["x", "width"],
    ["y", "height"],
  ] as const) {
    const delta = to[axis] - from[axis];
    if (delta === 0) {
      if (from[axis] < rect[axis] || from[axis] > rect[axis] + rect[size]) {
        return false;
      }
      continue;
    }
    const first = (rect[axis] - from[axis]) / delta;
    const last = (rect[axis] + rect[size] - from[axis]) / delta;
    near = Math.max(near, Math.min(first, last));
    far = Math.min(far, Math.max(first, last));
    if (near > far) {
      return false;
    }
  }
  return far > 0 && near < 1;
}

// Ledges do not occlude sight. The observer's own solid body never blocks its view.
export function targetVisible(
  world: BehaviourWorld,
  owner: ObjectLayout | undefined,
  observer: Rect,
  target: Rect,
): boolean {
  const centre = (rect: Rect): Point => ({
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
  });
  const from = centre(observer);
  const to = centre(target);
  return (
    insideView(world.view, from) &&
    insideView(world.view, to) &&
    !world.solids.some((rect) => crosses(rect, from, to)) &&
    !(world.platforms ?? []).some(
      (platform) =>
        platform.collision === "solid" &&
        platform.owner !== owner &&
        crosses(platform.rect, from, to),
    )
  );
}
