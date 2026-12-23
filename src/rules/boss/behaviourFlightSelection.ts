import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";

import { EDGE, sameRect } from "../../core/index.ts";
import type { BehaviourMotion, ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import { supportedDestinations } from "./behaviourDestinations.ts";
import { type BehaviourWorld, flightAxis, sweptFrame } from "./behaviourReach.ts";
import type { ScreenBand } from "./behaviourScreen.ts";
import { supportedLanding } from "./flyLanding.ts";
import { avoidsLanding, type LandingAvoid } from "./landingKeepAway.ts";

type Motion = Extract<BehaviourMotion, { to: "support" }>;
interface Geometry {
  readonly bounds?: Rect;
  readonly hazards: NonNullable<BehaviourWorld["hazards"]>;
  readonly platforms: NonNullable<BehaviourWorld["platforms"]>;
  readonly solids: readonly Rect[];
}
export interface FlightSelectionState {
  readonly entry: Point;
  readonly status: "moving" | "pending" | "supported";
  readonly target?: Point;
  readonly pending?: Geometry;
}
function geometry(world: BehaviourWorld): Geometry {
  return {
    ...(world.traversalFrame && { bounds: { ...world.traversalFrame.bounds } }),
    hazards: (world.hazards ?? []).map((item) => ({ ...item, rect: { ...item.rect } })),
    platforms: (world.platforms ?? []).map((item) => ({ ...item, rect: { ...item.rect } })),
    solids: world.solids,
  };
}
function sameOptionalRect(a: Rect | undefined, b: Rect | undefined): boolean {
  return a === b || (a !== undefined && b !== undefined && sameRect(a, b));
}
function sameGeometry(a: Geometry, world: BehaviourWorld): boolean {
  const platforms = world.platforms ?? [],
    hazards = world.hazards ?? [];
  return (
    a.solids === world.solids &&
    sameOptionalRect(a.bounds, world.traversalFrame?.bounds) &&
    a.platforms.length === platforms.length &&
    a.hazards.length === hazards.length &&
    a.platforms.every(
      (item, i) =>
        item.owner === platforms[i]!.owner &&
        item.collision === platforms[i]!.collision &&
        sameOptionalRect(item.rect, platforms[i]!.rect),
    ) &&
    a.hazards.every(
      (item, i) =>
        item.owner === hazards[i]!.owner && sameOptionalRect(item.rect, hazards[i]!.rect),
    )
  );
}

// The full frame ascends above both endpoints before crossing and descending onto support.
function selectedFlightRoute(
  world: BehaviourWorld,
  object: ObjectLayout,
  clearance: number,
  entry: Point,
  target: Point,
  at: Point,
): readonly Point[] | undefined {
  const bounds = world.traversalFrame?.bounds,
    leash = object.behaviour!.pursuit!.distance;
  if (!bounds || !supportedLanding(object, world, target)) {
    return undefined;
  }
  const cruiseY = Math.min(entry.y, target.y) - clearance;
  const aligned = Math.abs(at.x - target.x) <= EDGE;
  const points = aligned
    ? [target]
    : [{ x: at.x, y: cruiseY }, { x: target.x, y: cruiseY }, target];
  let from = at;
  const route: Point[] = [];
  for (const to of points) {
    if (
      to.x < Math.max(bounds.x, object.origin.x - leash) - EDGE ||
      to.x + object.width >
        Math.min(bounds.x + bounds.width, object.origin.x + leash + object.width) + EDGE ||
      to.y < bounds.y - EDGE ||
      to.y + object.height > bounds.y + bounds.height + EDGE
    ) {
      return undefined;
    }
    const axis = Math.abs(to.x - from.x) > EDGE ? "x" : "y";
    if (Math.abs(flightAxis(object, world, from, axis, to[axis]) - to[axis]) > EDGE) {
      return undefined;
    }
    const sweep = sweptFrame(object, from, to);
    if (
      (world.hazards ?? []).some(({ owner, rect }) => owner !== object && rectsOverlap(sweep, rect))
    ) {
      return undefined;
    }
    if (Math.hypot(to.x - from.x, to.y - from.y) > EDGE) {
      route.push(to);
    }
    from = to;
  }
  return route;
}

// A fresh selection lands within `screen`, the body left x range Chibi's screen allows at
// decision time; the chosen target is kept for the leg.
export function selectSupportedFlight(
  world: BehaviourWorld,
  screen: ScreenBand | undefined,
  object: ObjectLayout,
  motion: Motion,
  facing: -1 | 1,
  decision: number,
  at: Point,
  prior?: FlightSelectionState,
  avoid?: LandingAvoid,
): {
  readonly decision: number;
  readonly state: FlightSelectionState;
  readonly points?: readonly Point[];
} {
  const policy = motion.selection!;
  const entry = prior?.entry ?? at;
  const pending = (): FlightSelectionState => ({
    entry,
    pending: geometry(world),
    status: "pending",
  });
  if (prior?.pending && sameGeometry(prior.pending, world)) {
    return { decision, state: prior };
  }
  if (prior?.target) {
    const points = selectedFlightRoute(world, object, policy.clearance, entry, prior.target, at);
    if (points) {
      return {
        decision,
        points,
        state: { entry, status: points.length ? "moving" : "supported", target: prior.target },
      };
    }
    return { decision, state: pending() };
  }
  if (!world.decisions || !world.traversalFrame) {
    return { decision, state: pending() };
  }
  const random = world.decisions(`supported-flight:${decision}`);
  const targets = supportedDestinations(
    (point) => supportedLanding(object, world, point),
    {
      distance: policy.distance,
      ...(policy.home !== undefined && { home: policy.home }),
      minMovement: policy.minDistance,
      ...(screen && { screen }),
    },
    object,
    world,
    facing,
    "fly",
    random,
    entry,
  );
  // Dropped after the seeded order is drawn, so the kept landings keep their order.
  const clear = avoid ? targets.filter((point) => !avoidsLanding(avoid, object, point)) : targets;
  for (const target of clear.slice(0, policy.maxAttempts)) {
    const points = selectedFlightRoute(world, object, policy.clearance, entry, target, at);
    if (points) {
      return { decision: decision + 1, points, state: { entry, status: "moving", target } };
    }
  }
  return { decision: decision + 1, state: pending() };
}
