// Where a ground traversal heads and the inputs its search tries first: connected support spans,
// the goal envelope on Chibi's support, staged waypoints and preferred commands.
import type {
  TraversalCommand,
  TraversalContext,
  TraversalRequest,
  TraversalState,
  TraversalStepResult,
} from "@andornaut/game-kit/runtime/terrain/traversal";

import { collisionCandidates, EDGE } from "../../core/index.ts";
import type { ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import { type BehaviourWorld, fixedObject } from "./behaviourReach.ts";

export type TraversalSupport = ObjectLayout | Rect;

export function intersects(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width && a.x + a.width >= b.x && a.y <= b.y + b.height && a.y + a.height >= b.y
  );
}

interface SupportSpan {
  readonly left: number;
  readonly right: number;
}
// Static terrain shares collisionCandidates' immutable array and rectangle contract.
const SUPPORT_SPANS = new WeakMap<readonly Rect[], Map<number, ReadonlyMap<Rect, SupportSpan>>>();

function staticSupportSpan(solids: readonly Rect[], support: Rect): SupportSpan {
  let heights = SUPPORT_SPANS.get(solids);
  if (!heights) {
    heights = new Map();
    SUPPORT_SPANS.set(solids, heights);
  }
  const cached = heights.get(support.y);
  if (cached) {
    return cached.get(support) ?? { left: support.x, right: support.x + support.width };
  }
  const spans = new Map<Rect, SupportSpan>();
  let span: { left: number; right: number } | undefined;
  for (const rect of solids
    .filter((rect) => Math.abs(rect.y - support.y) <= EDGE)
    .sort((a, b) => a.x - b.x)) {
    if (!span || rect.x > span.right + EDGE) {
      span = { left: rect.x, right: rect.x + rect.width };
    } else {
      span.right = Math.max(span.right, rect.x + rect.width);
    }
    spans.set(rect, span);
  }
  heights.set(support.y, spans);
  return spans.get(support) ?? { left: support.x, right: support.x + support.width };
}

function stationaryPlatforms(world: BehaviourWorld): readonly Rect[] {
  return (world.platforms ?? []).filter(({ owner }) => fixedObject(owner)).map(({ rect }) => rect);
}

function stationarySupport(
  world: BehaviourWorld,
  supportId: TraversalSupport | undefined,
): Rect | undefined {
  return (
    world.solids.find((rect) => rect === supportId) ??
    (world.platforms ?? []).find(
      ({ owner, rect }) => owner === supportId && stationaryPlatforms(world).includes(rect),
    )?.rect
  );
}

function supportedSpan(world: BehaviourWorld, support: Rect): SupportSpan {
  let span = world.solids.includes(support)
    ? staticSupportSpan(world.solids, support)
    : { left: support.x, right: support.x + support.width };
  const stationary = stationaryPlatforms(world);
  if (
    (!world.solids.includes(support) && !stationary.includes(support)) ||
    !stationary.some(
      (rect) =>
        Math.abs(rect.y - support.y) <= EDGE &&
        rect.x <= span.right + EDGE &&
        rect.x + rect.width >= span.left - EDGE,
    )
  ) {
    return span;
  }
  const surfaces = [...world.solids, ...stationary].filter(
    (rect) => Math.abs(rect.y - support.y) <= EDGE,
  );
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const rect of surfaces) {
      if (rect.x <= span.right + EDGE && rect.x + rect.width >= span.left - EDGE) {
        const left = Math.min(span.left, rect.x);
        const right = Math.max(span.right, rect.x + rect.width);
        expanded ||= left !== span.left || right !== span.right;
        span = { left, right };
      }
    }
  }
  return span;
}

// The target envelope contains the native collision body on actual support.
export function traversalGoal(
  world: BehaviourWorld,
  object: ObjectLayout,
  at: Point,
  target: Rect,
): Rect | undefined {
  const floor = target.y + target.height;
  const supports = [
    ...collisionCandidates(world.solids, { ...target, height: Infinity }),
    ...(world.platforms ?? []).filter(({ owner }) => owner !== object).map(({ rect }) => rect),
  ]
    .filter(
      (rect) =>
        rect.y >= floor - EDGE &&
        rect.x <= target.x + target.width &&
        rect.x + rect.width >= target.x,
    )
    .sort((a, b) => a.y - b.y);
  const support = supports[0];
  if (!support) {
    return undefined;
  }
  const span = supportedSpan(world, support);
  const width = object.hitbox?.width ?? object.width;
  const height = object.hitbox?.height ?? object.height;
  const left = at.x + (object.hitbox?.x ?? 0);
  const rightward = target.x + target.width / 2 >= left + width / 2;
  const x = rightward ? Math.max(span.left, left + width) : span.left;
  const right = rightward ? span.right : Math.min(span.right, left);
  return right - x < width
    ? undefined
    : {
        height: height + 2 * EDGE,
        width: right - x,
        x,
        y: support.y - height - EDGE,
      };
}

export function preferredDescentInputs(
  world: BehaviourWorld,
  context: TraversalContext<TraversalSupport>,
  request: TraversalRequest<TraversalSupport>,
  direct: TraversalStepResult<TraversalSupport>,
): readonly TraversalCommand[] | undefined {
  const { goal, start } = request;
  if (!start.grounded || direct.status !== "ok" || direct.state.grounded) {
    return undefined;
  }
  const support = stationarySupport(world, start.supportId);
  if (!support) {
    return undefined;
  }
  const { body, epsilon } = context;
  const departure = supportedSpan(world, support);
  const left = start.x + body.offset.x;
  const right = left + body.width;
  const foot = start.y + body.offset.y + body.height;
  if (
    Math.abs(foot - support.y) > epsilon ||
    left < departure.left - epsilon ||
    right > departure.right + epsilon
  ) {
    return undefined;
  }
  const move = Math.sign(direct.state.x - start.x);
  if (
    (move !== -1 && move !== 1) ||
    (move === 1 ? goal.x < right - epsilon : goal.x + goal.width > left + epsilon)
  ) {
    return undefined;
  }
  const landing = world.solids.find(
    (rect) =>
      rect.y > foot + epsilon &&
      Math.abs(rect.y - (goal.y + goal.height - epsilon)) <= epsilon &&
      Math.abs(move === 1 ? rect.x - departure.right : rect.x + rect.width - departure.left) <=
        epsilon,
  );
  const span = landing && staticSupportSpan(world.solids, landing);
  return span &&
    goal.x >= span.left - epsilon &&
    goal.x + goal.width <= span.right + epsilon &&
    Math.abs(move === 1 ? span.left - departure.right : span.right - departure.left) <= epsilon
    ? waypointInputs(context, request, move)
    : undefined;
}

// The highest face of the nearest wall ahead that one jump can clear: touching the body, or
// beyond a fixed hazard strip along its floor within one jump's horizontal reach.
function wallAhead(
  world: BehaviourWorld,
  context: TraversalContext<TraversalSupport>,
  start: TraversalState<TraversalSupport>,
  move: -1 | 1,
): Rect | undefined {
  const { body, epsilon, profile } = context;
  const left = start.x + body.offset.x;
  const right = left + body.width;
  const top = start.y + body.offset.y;
  const foot = top + body.height;
  const maximumRise = (profile.jumpSpeed * profile.jumpSpeed) / (2 * profile.gravity);
  const reach = (profile.walkSpeed * 2 * profile.jumpSpeed) / profile.gravity;
  const gap = (rect: Rect) => (move === 1 ? rect.x - right : left - rect.x - rect.width);
  // Whether a fixed hazard lies on the floor between the body and the face.
  const hazardStrip = (rect: Rect) => {
    const strip = {
      height: 2 * epsilon,
      width: gap(rect),
      x: move === 1 ? right : rect.x + rect.width,
      y: foot - epsilon,
    };
    return (world.hazards ?? []).some(
      ({ owner, rect: hazard, timedContacts }) =>
        !timedContacts && fixedObject(owner) && intersects(hazard, strip),
    );
  };
  const faces = world.solids.filter(
    (rect) =>
      gap(rect) >= -epsilon &&
      (gap(rect) <= epsilon || (gap(rect) <= reach && hazardStrip(rect))) &&
      rect.y < foot - epsilon &&
      rect.y + rect.height > top + epsilon,
  );
  const nearest = Math.min(...faces.map(gap));
  const wall = faces.filter((rect) => gap(rect) <= nearest + epsilon).sort((a, b) => a.y - b.y)[0];
  return wall && foot - wall.y <= maximumRise ? wall : undefined;
}

// A touching wall can require an ascent before the final landing corridor gets nearer.
// These commands are suggestions; the native search charges and validates every step.
export function preferredAscentInputs(
  world: BehaviourWorld,
  context: TraversalContext<TraversalSupport>,
  request: TraversalRequest<TraversalSupport>,
): readonly TraversalCommand[] | undefined {
  const { goal, start } = request;
  if (!start.grounded) {
    return undefined;
  }
  const { body, epsilon, profile } = context;
  const left = start.x + body.offset.x;
  const right = left + body.width;
  const top = start.y + body.offset.y;
  const foot = top + body.height;
  const move = goal.x >= right - epsilon ? 1 : goal.x + goal.width <= left + epsilon ? -1 : 0;
  if (move === 0) {
    return undefined;
  }
  const maximumRise = (profile.jumpSpeed * profile.jumpSpeed) / (2 * profile.gravity);
  // An upper landing can intercept the straight jump before its lower goal corridor.
  // Leave that route to the independent search without charging an unsuitable preference.
  const intercepted = [...world.solids, ...(world.platforms ?? []).map(({ rect }) => rect)].some(
    (rect) =>
      rect.x < goal.x + goal.width &&
      rect.x + rect.width > goal.x &&
      rect.y >= foot - maximumRise - epsilon &&
      rect.y < goal.y + body.height - epsilon,
  );
  if (intercepted) {
    return undefined;
  }
  if (wallAhead(world, context, request.start, move)) {
    return Array.from({ length: request.horizonSteps }, (_, index) => ({
      jump: index === 0,
      move,
    }));
  }
  const support = stationarySupport(world, start.supportId);
  if (!support || Math.abs(foot - support.y) > epsilon) {
    return undefined;
  }
  const departure = supportedSpan(world, support);
  if (left < departure.left - epsilon || right > departure.right + epsilon) {
    return undefined;
  }
  const landingFloor = goal.y + goal.height - epsilon;
  const bridge = stationaryPlatforms(world).find((rect) => {
    const rise = foot - rect.y;
    if (
      rise <= epsilon ||
      rise > maximumRise ||
      Math.abs(rect.y - landingFloor) > epsilon ||
      Math.abs(move === 1 ? rect.x - departure.right : rect.x + rect.width - departure.left) >
        epsilon
    ) {
      return false;
    }
    const span = supportedSpan(world, rect);
    return goal.x >= span.left - epsilon && goal.x + goal.width <= span.right + epsilon;
  });
  return bridge ? waypointInputs(context, request, move, true) : undefined;
}

// Routes can require several supported landings within separate native horizons.
export function supportedWaypoint(
  world: BehaviourWorld,
  context: TraversalContext<TraversalSupport>,
  direct: TraversalStepResult<TraversalSupport>,
  start: TraversalState<TraversalSupport>,
  goal: Rect,
): { readonly goal: Rect; readonly jump: boolean } | undefined {
  if (!start.grounded || direct.status !== "ok" || direct.state.grounded) {
    return undefined;
  }
  const support = stationarySupport(world, start.supportId);
  if (!support) {
    return undefined;
  }
  const { body, epsilon } = context;
  const departure = supportedSpan(world, support);
  const left = start.x + body.offset.x;
  const right = left + body.width;
  const foot = start.y + body.offset.y + body.height;
  const move = Math.sign(direct.state.x - start.x);
  if (
    (move !== -1 && move !== 1) ||
    Math.abs(foot - support.y) > epsilon ||
    left < departure.left - epsilon ||
    right > departure.right + epsilon ||
    (move === 1 ? goal.x < right - epsilon : goal.x + goal.width > left + epsilon)
  ) {
    return undefined;
  }
  const landing = world.solids
    .filter(
      (rect) =>
        rect.y > foot + epsilon &&
        rect.y <= goal.y + goal.height + epsilon &&
        Math.abs(move === 1 ? rect.x - departure.right : rect.x + rect.width - departure.left) <=
          epsilon,
    )
    .sort((a, b) => a.y - b.y)[0];
  const maximumRise =
    (context.profile.jumpSpeed * context.profile.jumpSpeed) / (2 * context.profile.gravity);
  const upper =
    !landing &&
    stationaryPlatforms(world)
      .filter((rect) => {
        const rise = foot - rect.y;
        return (
          rise > epsilon &&
          rise <= maximumRise &&
          Math.abs(move === 1 ? rect.x - departure.right : rect.x + rect.width - departure.left) <=
            epsilon
        );
      })
      .sort((a, b) => b.y - a.y)[0];
  const next = landing ?? upper;
  if (!next) {
    return undefined;
  }
  const span = supportedSpan(world, next);
  const sameLanding = goal.x >= span.left - epsilon && goal.x + goal.width <= span.right + epsilon;
  if (span.right - span.left < body.width || (!upper && sameLanding)) {
    return undefined;
  }
  return {
    goal:
      upper && sameLanding
        ? goal
        : {
            height: body.height + 2 * epsilon,
            width: span.right - span.left,
            x: span.left,
            y: next.y - body.height - epsilon,
          },
    jump: Boolean(upper),
  };
}

// A clearable wall's top surface stages a climb whose whole route exceeds one native horizon.
export function ascentWaypoint(
  world: BehaviourWorld,
  context: TraversalContext<TraversalSupport>,
  start: TraversalState<TraversalSupport>,
  goal: Rect,
): Rect | undefined {
  if (!start.grounded) {
    return undefined;
  }
  const { body, epsilon } = context;
  const left = start.x + body.offset.x;
  const right = left + body.width;
  const move = goal.x >= right - epsilon ? 1 : goal.x + goal.width <= left + epsilon ? -1 : 0;
  if (move === 0) {
    return undefined;
  }
  const wall = wallAhead(world, context, start, move);
  if (!wall) {
    return undefined;
  }
  const span = supportedSpan(world, wall);
  const sameLanding = goal.x >= span.left - epsilon && goal.x + goal.width <= span.right + epsilon;
  return span.right - span.left < body.width || sameLanding
    ? undefined
    : {
        height: body.height + 2 * epsilon,
        width: span.right - span.left,
        x: span.left,
        y: wall.y - body.height - epsilon,
      };
}

export function waypointInputs(
  context: TraversalContext<TraversalSupport>,
  request: TraversalRequest<TraversalSupport>,
  move: -1 | 1,
  jump = false,
): readonly TraversalCommand[] {
  const { body, dtSeconds, epsilon, profile } = context;
  const left = request.start.x + body.offset.x;
  const distance =
    move === 1 ? request.goal.x + request.goal.width - left - body.width : left - request.goal.x;
  const steps = Math.max(0, Math.floor((distance + epsilon) / (profile.walkSpeed * dtSeconds)));
  return Array.from({ length: request.horizonSteps }, (_, index) => ({
    jump: jump && index === 0,
    move: index < steps ? move : 0,
  }));
}
