// The evade playtest's map following: distances and landings on his movement map, and the
// follower that walks and jumps one map leg at a time.
import { isPositive } from "@andornaut/game-kit/runtime/json";
import { clamp } from "@andornaut/game-kit/runtime/numbers";
import { type Rect, rectsOverlap } from "@andornaut/game-kit/runtime/rect";
import {
  locate,
  type MapEdge,
  type MapMask,
  type MovementMap,
  type NodeRef,
  pathTo,
} from "@andornaut/game-kit/runtime/terrain/movementMap";

import { EDGE } from "../core/index.ts";
import { TILE } from "../data/screen.ts";
import type { BirdTuning, Point } from "../data/types/index.ts";
import {
  birdBox,
  type BirdState,
  ordinaryHorizontalVelocity,
  stepBird,
} from "../rules/bird/index.ts";
import type { MapSupport, MapTerrain } from "../rules/boss/index.ts";
import type { ZoneInput } from "../rules/zone/index.ts";
import {
  createLaunchPreparation,
  type LaunchMove,
  type LaunchSafety,
  prepareLaunch,
  runUpStep,
  startsJump,
} from "./evadeLaunch.ts";

export interface EvadeControllerFailure {
  readonly kind: "unknown" | "unsafe" | "unsupported";
  readonly problem: string;
}

export const STILL: ZoneInput = { jumpHeld: false, move: 0, useHeld: false };

// The map distance from a standing position to a feet point: the path's seconds at the profile's
// walk speed, plus the walks along the first and last spans the path's legs leave out, and never
// less than the horizontal distance.
export function mapDistance(
  map: MovementMap<MapSupport>,
  mask: MapMask,
  from: NodeRef,
  point: Point,
): number {
  const path = pathTo(map, mask, from, { point, radius: TILE });
  if (!path) {
    return Infinity;
  }
  const half = map.profile.body.width / 2;
  const gap = (x: number, range: { left: number; right: number }) =>
    Math.max(0, range.left - x, x - range.right);
  const first = path.edges[0] === undefined ? undefined : map.edges[path.edges[0]]!;
  const last = path.edges.at(-1) === undefined ? undefined : map.edges[path.edges.at(-1)!]!;
  const across = Math.abs(from.x + half - point.x);
  if (!first || !last) {
    return across;
  }
  // A landing range may hold the point, so the walk across never counts for less.
  return Math.max(
    across,
    path.seconds * map.profile.walkSpeed +
      gap(from.x, first.launch) +
      gap(point.x - half, last.land),
  );
}

// Where an airborne body comes down: the highest standing span under its feet that its x lies
// within.
export function landing(map: MovementMap<MapSupport>, hitbox: Rect): NodeRef | undefined {
  const feet = hitbox.y + hitbox.height;
  let best: NodeRef | undefined;
  for (const { id, left, right, y } of map.nodes) {
    if (y >= feet - EDGE && hitbox.x >= left && hitbox.x <= right) {
      if (!best || y < map.nodes[best.node]!.y) {
        best = { node: id, x: hitbox.x };
      }
    }
  }
  return best;
}

// Whether a jump edge's proof is a full jump rather than a hop. The map's jumps are fixed
// impulses and an edge does not name its script, so the proof's apex above the launch tells
// them apart: above the midpoint of a hop's and a full jump's heights. He reaches a full jump's
// height by holding Jump through the rise, and a hop's by a tap.
export function fullJump(
  hopHeight: number,
  map: MovementMap<MapSupport>,
  edge: MapEdge<MapSupport>,
) {
  const { body, gravity, jumpSpeed } = map.profile;
  const apex = map.nodes[edge.from]!.y - body.height - edge.sweep.y;
  return (
    edge.commands.some(({ jump }) => jump) &&
    apex > (hopHeight + jumpSpeed ** 2 / (2 * gravity)) / 2
  );
}

// Reject an impossible nonzero grounded predecessor on this span, never an exhausted search.
export function firstEdgeMask(
  tuning: BirdTuning,
  seconds: number,
  map: MovementMap<MapSupport>,
  base: MapMask,
  ref: NodeRef,
  bird: BirdState,
): { readonly blocked: readonly number[]; readonly mask: MapMask } {
  const span = map.nodes[ref.node];
  const blocked: number[] = [];
  if (
    !span ||
    span.kind !== "static" ||
    span.deps.length > 0 ||
    !bird.grounded ||
    bird.carryVx !== 0 ||
    ![seconds, tuning.walkSpeed].every(isPositive) ||
    !Number.isFinite(seconds * tuning.walkSpeed) ||
    ![span.left, span.right, span.y, bird.x, bird.y, bird.vx].every(Number.isFinite) ||
    bird.x < span.left - EDGE ||
    bird.x > span.right + EDGE ||
    Math.abs(birdBox(tuning, bird).y + tuning.height - span.y) > EDGE
  ) {
    return { blocked, mask: base };
  }
  for (const id of map.outgoing[ref.node] ?? []) {
    const edge = map.edges[id]!;
    if (!startsJump(edge) || edge.deps.length > 0) {
      continue;
    }
    const velocity = edge.commands[0]!.move * tuning.walkSpeed;
    if (
      bird.x >= edge.launch.left - EDGE &&
      bird.x <= edge.launch.right + EDGE &&
      Math.abs(bird.vx - velocity) <= EDGE
    ) {
      continue;
    }
    const left = Math.max(span.left - EDGE, edge.launch.left - EDGE);
    const right = Math.min(span.right + EDGE, edge.launch.right + EDGE);
    const previousLeft = left - (velocity + EDGE) * seconds;
    const previousRight = right - (velocity - EDGE) * seconds;
    if (left > right || previousRight < span.left - EDGE || previousLeft > span.right + EDGE) {
      blocked.push(id);
    }
  }
  if (blocked.length === 0) {
    return { blocked, mask: base };
  }
  blocked.sort((a, b) => a - b);
  const excluded = new Set(blocked);
  return {
    blocked,
    mask: {
      ...base,
      edge: (id, departSeconds) => base.edge(id, departSeconds) && !excluded.has(id),
      ...(base.key === undefined
        ? {}
        : {
            key: `${base.key}:launch:${ref.node}:${blocked.join(",")}`,
          }),
    },
  };
}

export function boundaryInput(
  bounds: { readonly backX: number; readonly canExit: boolean; readonly exitX: number },
  body: Rect,
  input: ZoneInput,
): ZoneInput {
  if (
    (input.move === -1 && body.x - body.width < bounds.backX) ||
    (input.move === 1 && !bounds.canExit && body.x + 2 * body.width > bounds.exitX)
  ) {
    return { ...input, move: 0 };
  }
  return input;
}

export function launchStepSafe(
  solids: readonly Rect[],
  hazards: readonly Rect[],
  pad: number,
  boss: Rect | undefined,
  body: Rect,
  from: number,
  to: number,
) {
  const sweep = { ...body, width: body.width + Math.abs(to - from), x: Math.min(from, to) };
  return (
    !solids.some((solid) => rectsOverlap(solid, sweep)) &&
    !hazards.some((hazard) => rectsOverlap(hazard, sweep)) &&
    (!boss || !touchesBoss(solids, pad, boss, sweep))
  );
}

export interface RouteFollowEvent {
  readonly cause?: string;
  readonly edge: number;
  readonly kind: "abandoned" | "completed";
}
type RouteFollowOutcome =
  | {
      readonly kind: "completed" | "following" | "idle";
      readonly problem?: never;
    }
  | EvadeControllerFailure;
type RouteFollowResult = RouteFollowOutcome & {
  readonly events: readonly RouteFollowEvent[];
  readonly input: ZoneInput;
};
interface RouteFollowContext {
  readonly areaWidth: number;
  readonly bird: BirdState;
  readonly goal?: Point | undefined;
  readonly mask: MapMask;
}

export function createRouteFollower(
  tuning: BirdTuning,
  seconds: number,
  map: MovementMap<MapSupport>,
  terrain: MapTerrain,
) {
  const preparation = createLaunchPreparation(tuning, seconds);
  const solids = terrain.world.solids;
  const staticColliders = terrain.area.colliders.filter(
    ({ after, before }) =>
      before.x === after.x &&
      before.y === after.y &&
      before.width === after.width &&
      before.height === after.height,
  );
  const ledges = staticColliders.filter(({ kind }) => kind === "ledge").map(({ before }) => before);
  let leg: { airborne: boolean; edge: MapEdge<MapSupport>; goal: Point; step: number } | undefined;
  let prefix: { edges: number[]; cursor: number; goal: Point } | undefined;
  let holdingFull = false;
  const reset = () => {
    leg = undefined;
    prefix = undefined;
    preparation.reset();
  };
  const step = (safeStep: LaunchSafety, context: RouteFollowContext): RouteFollowResult => {
    const { areaWidth, bird, goal, mask } = context;
    const events: RouteFollowEvent[] = [];
    const body = birdBox(tuning, bird);
    let ref = bird.grounded ? locate(map, body) : undefined;
    if (bird.grounded) {
      holdingFull = false;
    }
    const finish = (
      input: ZoneInput,
      outcome: RouteFollowOutcome = { kind: "following" },
    ): RouteFollowResult => ({
      events,
      input:
        holdingFull && !bird.grounded && bird.jumpHeld && bird.jumpHeldFor < tuning.jumpRiseTime
          ? { ...input, jumpHeld: true }
          : input,
      ...outcome,
    });
    const abandon = (cause: string) => {
      if (leg) {
        events.push({ cause, edge: leg.edge.id, kind: "abandoned" });
      }
      leg = undefined;
      prefix = undefined;
      preparation.reset();
    };
    const toward = (x: number): ZoneInput => ({
      jumpHeld: false,
      move: x > body.x + EDGE ? 1 : x < body.x - EDGE ? -1 : 0,
      useHeld: false,
    });
    if (!goal) {
      abandon("no-goal");
      preparation.reset();
      return finish(STILL, { kind: "idle" });
    }
    if (leg && (leg.goal.x !== goal.x || leg.goal.y !== goal.y)) {
      abandon("goal-changed");
    }
    if (leg) {
      leg.airborne ||= !bird.grounded;
      if (leg.airborne && bird.grounded) {
        if (
          ref?.node === leg.edge.to &&
          body.x >= leg.edge.land.left - EDGE &&
          body.x <= leg.edge.land.right + EDGE
        ) {
          events.push({ edge: leg.edge.id, kind: "completed" });
          leg = undefined;
        } else {
          abandon("interrupted-landing");
        }
      } else {
        const command = leg.edge.commands[leg.step];
        if (!command) {
          abandon("witness-ended");
        } else if (command.jump) {
          abandon("unprepared-sublaunch");
        } else {
          leg.step++;
          if (command.jump) {
            holdingFull = fullJump(tuning.jumpHopHeight, map, leg.edge);
          }
          return finish({ jumpHeld: command.jump, move: command.move, useHeld: false });
        }
      }
    }
    if (!bird.grounded) {
      prefix = undefined;
      preparation.reset();
      return finish(toward(goal.x - body.width / 2));
    }
    const supported = (id: number) => {
      const node = map.nodes[id];
      return Boolean(
        node &&
        bird.grounded &&
        body.x >= node.left - EDGE &&
        body.x <= node.right + EDGE &&
        Math.abs(body.y + body.height - node.y) <= EDGE &&
        staticColliders.some(
          ({ before, supportId }) =>
            supportId === node.supportId &&
            Math.abs(before.y - node.y) <= EDGE &&
            body.x >= before.x - EDGE &&
            body.x + body.width <= before.x + before.width + EDGE,
        ),
      );
    };
    const walkInput = (edge: MapEdge<MapSupport>) =>
      toward(clamp(edge.land.left, edge.land.right, goal.x - body.width / 2));
    const walkSafe = (input: ZoneInput) => {
      const vx = ordinaryHorizontalVelocity(tuning, seconds, input.move, true, bird.vx);
      return safeStep(body.x, body.x + vx * seconds, input.move);
    };
    // The map retains the current span, so an ordinary walk still needs swept-step safety.
    const walk = (input: ZoneInput): RouteFollowResult => {
      if (walkSafe(input)) {
        return finish(input);
      }
      prefix = undefined;
      preparation.reset();
      return finish(STILL, { kind: "unsafe", problem: "selected walk has no safe ordinary step" });
    };
    let retained: MapEdge<MapSupport> | undefined;
    if (prefix) {
      let valid = prefix.goal.x === goal.x && prefix.goal.y === goal.y;
      if (valid) {
        while (prefix.cursor < prefix.edges.length) {
          const edge = map.edges[prefix.edges[prefix.cursor]!]!;
          if (edge.kind !== "walk" || startsJump(edge) || !supported(edge.to)) {
            break;
          }
          const move = edge.commands[0]?.move;
          if (!(
            (move === 1 && body.x >= edge.land.left - EDGE) ||
            (move === -1 && body.x <= edge.land.right + EDGE)
          )) {
            break;
          }
          // Ground connection progress does not complete a jump witness.
          prefix.cursor++;
        }
      }
      let depart = 0;
      for (let i = prefix.cursor; valid && i < prefix.edges.length; i++) {
        const edge = map.edges[prefix.edges[i]!]!;
        valid = mask.node(edge.from) && mask.node(edge.to) && mask.edge(edge.id, depart);
        depart += edge.seconds;
      }
      const edge = map.edges[prefix.edges[prefix.cursor]!];
      valid &&= Boolean(
        edge &&
        (supported(edge.from) || (edge.kind === "walk" && !startsJump(edge) && supported(edge.to))),
      );
      if (valid && edge) {
        const node = supported(edge.from) ? edge.from : edge.to;
        const actual = { node, x: body.x };
        valid = !firstEdgeMask(tuning, seconds, map, mask, actual, bird).blocked.includes(edge.id);
        if (valid && edge.kind === "walk" && !startsJump(edge)) {
          valid = walkSafe(walkInput(edge));
        }
        if (valid) {
          ref = actual;
          retained = edge;
        }
      }
      if (!valid) {
        prefix = undefined;
        preparation.reset();
      }
    }
    if (!ref) {
      prefix = undefined;
      preparation.reset();
      const feet = body.y + body.height;
      const candidates = map.nodes
        .flatMap((node) => {
          if (
            node.kind !== "static" ||
            node.deps.length > 0 ||
            !mask.node(node.id) ||
            Math.abs(node.y - feet) > EDGE
          ) {
            return [];
          }
          const support = staticColliders.find(
            (collider) =>
              collider.supportId === node.supportId &&
              Math.abs(collider.before.y - feet) <= EDGE &&
              collider.before.x < body.x + body.width &&
              collider.before.x + collider.before.width > body.x,
          );
          return support ? [{ node, support: support.before }] : [];
        })
        .sort(
          (a, b) =>
            Math.abs(clamp(a.node.left, a.node.right, body.x) - body.x) -
              Math.abs(clamp(b.node.left, b.node.right, body.x) - body.x) || a.node.id - b.node.id,
        );
      const candidate = candidates[0];
      if (!candidate) {
        return finish(STILL, {
          kind: "unsupported",
          problem: "cannot recover full-foot support from actual contact",
        });
      }
      const { node, support } = candidate;
      const contact = (x: number) => support.x < x + body.width && support.x + support.width > x;
      const safe = (from: number, to: number, move: LaunchMove) =>
        contact(from) && contact(to) && safeStep(from, to, move);
      const recovered = prepareLaunch(
        safe,
        tuning,
        seconds,
        {
          left: Math.max(0, support.x - body.width),
          right: Math.min(areaWidth - body.width, support.x + support.width),
        },
        node,
        0,
        bird,
      );
      if (recovered.kind !== "prepare") {
        return finish(STILL, {
          kind: recovered.kind === "unknown" ? "unknown" : "unsupported",
          problem: "cannot establish full-foot support with ordinary input",
        });
      }
      const predicted = stepBird(tuning, solids, ledges, seconds, recovered.input, bird);
      if (!predicted.grounded || Math.abs(predicted.y - bird.y) > EDGE || !contact(predicted.x)) {
        return finish(STILL, {
          kind: "unsafe",
          problem: "ordinary support recovery leaves actual contact",
        });
      }
      return finish(recovered.input);
    }
    let edge = retained;
    if (!edge) {
      const compatible = firstEdgeMask(tuning, seconds, map, mask, ref, bird);
      const path = pathTo(map, compatible.mask, ref, { point: goal, radius: TILE });
      if (!path && compatible.blocked.length > 0) {
        preparation.reset();
        return finish(STILL, {
          kind: "unknown",
          problem: "no path with a compatible first grounded launch",
        });
      }
      edge = path?.edges[0] === undefined ? undefined : map.edges[path.edges[0]];
      const selected: number[] = [];
      for (const id of path?.edges ?? []) {
        const candidate = map.edges[id]!;
        if (
          candidate.deps.length > 0 ||
          [candidate.from, candidate.to].some(
            (node) => map.nodes[node]!.kind !== "static" || map.nodes[node]!.deps.length > 0,
          ) ||
          (candidate.kind !== "walk" && !startsJump(candidate))
        ) {
          break;
        }
        selected.push(id);
        if (startsJump(candidate)) {
          prefix = { cursor: 0, edges: selected, goal: { ...goal } };
          break;
        }
      }
    }
    const prepared = preparation(safeStep, {
      bird,
      edge,
      goal,
      grounded: true,
      hasGoal: true,
      scripted: false,
      span: map.nodes[ref.node],
    });
    if (!edge) {
      const feet = bottomCentre(body);
      if (Math.abs(feet.x - goal.x) <= TILE / 2) {
        return finish(STILL, {
          kind:
            supported(ref.node) && Math.abs(feet.y - goal.y) <= EDGE ? "completed" : "following",
        });
      }
      return walk(toward(spanGoal(areaWidth, map.nodes[ref.node], goal.x - body.width / 2)));
    }
    const jump = startsJump(edge);
    if (edge.kind === "walk" && !jump) {
      return walk(walkInput(edge));
    }
    if (jump && prepared.kind === "unknown") {
      const back = runUpStep(safeStep, tuning, seconds, map.nodes[ref.node]!, edge, bird);
      if (back) {
        return finish(back);
      }
      return finish(STILL, {
        kind: "unknown",
        problem: "cannot establish a velocity-matched jump launch on its support",
      });
    }
    if (jump && prepared.kind === "prepare") {
      return finish(prepared.input);
    }
    const reach = jump ? EDGE : tuning.walkSpeed * seconds;
    if (
      (jump && prepared.kind === "ready") ||
      (body.x >= edge.launch.left - reach && body.x <= edge.launch.right + reach)
    ) {
      const command = edge.commands[0];
      if (!command) {
        return finish(STILL, {
          kind: "unsupported",
          problem: "selected edge has no witness commands",
        });
      }
      leg = { airborne: false, edge, goal: { ...goal }, step: 1 };
      prefix = undefined;
      if (command.jump) {
        holdingFull = fullJump(tuning.jumpHopHeight, map, edge);
      }
      return finish({ jumpHeld: command.jump, move: command.move, useHeld: false });
    }
    return finish(toward(clamp(edge.launch.left, edge.launch.right, body.x)));
  };
  return { reset, step };
}

// The hitbox-left x a walk without a map edge heads for: the goal's, kept within his span unless
// the goal lies past the area's exit edge. He leaves a span only by an edge, whose proof keeps
// clear of static hazards.
export function spanGoal(
  areaWidth: number,
  span: { readonly left: number; readonly right: number } | undefined,
  x: number,
): number {
  return span && x < areaWidth ? clamp(span.left, span.right, x) : x;
}

// Where he stands for a surface point: the feet point nearest it on a span at its height, so a
// waypoint against a post or cabinet is one he can reach and stop at.
export function standingPoint(map: MovementMap<MapSupport>, point: Point): Point {
  const half = map.profile.body.width / 2;
  let best: { dx: number; x: number } | undefined;
  for (const { left, right, y } of map.nodes) {
    if (Math.abs(y - point.y) <= EDGE) {
      const x = clamp(left + half, right + half, point.x);
      if (!best || Math.abs(x - point.x) < best.dx) {
        best = { dx: Math.abs(x - point.x), x };
      }
    }
  }
  return best ? { x: best.x, y: point.y } : point;
}

export const bottomCentre = (box: {
  x: number;
  y: number;
  width: number;
  height: number;
}): Point => ({
  x: box.x + box.width / 2,
  y: box.y + box.height,
});

// Whether Chibi's body anywhere in rect could touch the boss's body padded by pad: the rects
// overlap, and no solid lies between the boss's body and rect across their whole overlap, as a
// roof between a boss above and a span below it, or a wall between them side by side.
export function touchesBoss(solids: readonly Rect[], pad: number, boss: Rect, rect: Rect): boolean {
  const near = {
    height: boss.height + 2 * pad,
    width: boss.width + 2 * pad,
    x: boss.x - pad,
    y: boss.y - pad,
  };
  if (!rectsOverlap(rect, near)) {
    return false;
  }
  const left = Math.max(rect.x, near.x);
  const right = Math.min(rect.x + rect.width, near.x + near.width);
  const top = Math.max(rect.y, near.y);
  const bottom = Math.min(rect.y + rect.height, near.y + near.height);
  const between = (low: number, high: number, from: number, to: number) =>
    from >= low - EDGE && to <= high + EDGE;
  return !solids.some((solid) => {
    const spansX = solid.x <= left + EDGE && solid.x + solid.width >= right - EDGE;
    const spansY = solid.y <= top + EDGE && solid.y + solid.height >= bottom - EDGE;
    return (
      (spansX &&
        (between(boss.y + boss.height, rect.y, solid.y, solid.y + solid.height) ||
          between(rect.y + rect.height, boss.y, solid.y, solid.y + solid.height))) ||
      (spansY &&
        (between(boss.x + boss.width, rect.x, solid.x, solid.x + solid.width) ||
          between(rect.x + rect.width, boss.x, solid.x, solid.x + solid.width)))
    );
  });
}
