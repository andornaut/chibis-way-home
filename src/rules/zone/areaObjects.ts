import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";

import { rectAt } from "../../core/index.ts";
import type { AreaLayout, ObjectLayout, Rect } from "../../data/types/index.ts";
import { type OrbitLeg, pathLedge } from "../bird/index.ts";
import {
  type BehaviourState,
  type BehaviourWorld,
  clockedSupport,
  type EncounterStep,
} from "../boss/index.ts";
import { crumblingActorIndices } from "./zoneCrumbling.ts";

// One object's frame over a step: its rect before and after, and its behaviour step if it has one.
export interface ObjectFrame {
  readonly orbitLegs?: readonly OrbitLeg[];
  readonly after: Rect;
  readonly before: Rect;
  readonly behaviour: EncounterStep | undefined;
  readonly object: ObjectLayout;
}
// An area's objects classified once by what the zone step asks of them.
export interface AreaObjects {
  // Supports whose behaviour clock decides their presence.
  readonly clockedSupports: readonly number[];
  readonly crumblingActors: readonly number[];
  readonly crumblingObjects: readonly number[];
  readonly forcedTransit: readonly number[];
  readonly perception: boolean;
  // Per object: whether its future platform frames can be sampled by re-stepping it, and
  // whether its behaviour perceives the traversal frame.
  readonly predictable: readonly boolean[];
  readonly traversal: readonly boolean[];
  readonly behaviours: readonly number[];
  readonly emptyBehaviours: readonly (BehaviourState | undefined)[];
  readonly fixed: readonly (ObjectFrame | undefined)[];
  readonly fixedHazards: readonly (Rect | undefined)[];
  readonly fixedLedges: readonly Rect[] | undefined;
  readonly fixedSolids: readonly Rect[] | undefined;
  readonly geometry: BehaviourWorld | undefined;
  readonly hazards: readonly number[];
  readonly ledges: readonly number[];
  // Ledges on an orbit's path about a static host.
  readonly pathLedges: readonly number[];
  readonly platforms: readonly number[];
  readonly solids: readonly number[];
}
const AREA_OBJECTS = new WeakMap<AreaLayout, AreaObjects>();

export function areaObjects(area: AreaLayout): AreaObjects {
  return getOrInsertComputed(area, buildAreaObjects, AREA_OBJECTS);
}

function buildAreaObjects(area: AreaLayout): AreaObjects {
  const fixed = area.objects.map((object): ObjectFrame | undefined => {
    const motion = object.motion;
    if (
      object.orbit ||
      object.behaviour ||
      object.reaction.kind !== "none" ||
      (motion.algorithm !== "static" && motion.distance !== 0 && motion.speed !== 0)
    ) {
      return undefined;
    }
    const rect = rectAt(object, object.origin);
    return { after: rect, before: rect, behaviour: undefined, object };
  });
  const indices = (collision: string) =>
    area.objects.flatMap((object, index) => (object.collision === collision ? [index] : []));
  const solids = indices("solid");
  const ledges = indices("ledge");
  const platforms = area.objects.flatMap((object, index) =>
    object.collision === "solid" || object.collision === "ledge" ? [index] : [],
  );
  const fixedRects = (entries: readonly number[]) =>
    entries.every((index) => fixed[index])
      ? entries.map((index) => fixed[index]!.after)
      : undefined;
  const solidRects = fixedRects(solids);
  const geometry = platforms.every((index) => fixed[index])
    ? {
        ...(platforms.length > 0 && {
          platforms: platforms.map((index) => ({
            collision: area.objects[index]!.collision as "solid" | "ledge",
            owner: area.objects[index]!,
            rect: fixed[index]!.before,
          })),
        }),
        solids: area.solids,
      }
    : undefined;
  return {
    behaviours: area.objects.flatMap((object, index) => (object.behaviour ? [index] : [])),
    clockedSupports: platforms.filter((index) => clockedSupport(area.objects[index]!)),
    crumblingActors: area.crumbling ? crumblingActorIndices(area) : [],
    crumblingObjects: area.objects.flatMap((object, index) =>
      area.crumbling?.some(({ supportId }) => supportId === object) ? [index] : [],
    ),
    emptyBehaviours: area.objects.map(() => undefined),
    fixed,
    fixedHazards: fixed.map((frame) =>
      frame && frame.object.collision === "hazard"
        ? frame.object.hitbox
          ? {
              ...frame.object.hitbox,
              x: frame.after.x + frame.object.hitbox.x,
              y: frame.after.y + frame.object.hitbox.y,
            }
          : frame.after
        : undefined,
    ),
    fixedLedges: fixedRects(ledges),
    fixedSolids:
      solidRects && (solidRects.length > 0 ? [...area.solids, ...solidRects] : area.solids),
    forcedTransit: area.objects.flatMap((object, index) => (object.forcedTransit ? [index] : [])),
    geometry,
    hazards: indices("hazard"),
    ledges,
    pathLedges: ledges.filter((index) => pathLedge(area.objects[index]!)),
    perception: area.objects.some((object) => {
      const plan = object.behaviour;
      return (
        plan !== undefined &&
        (plan.spotted !== undefined ||
          Object.values(plan.states).some((node) =>
            node.transitions.some((transition) =>
              transition.when.some((condition) => condition.kind === "visible"),
            ),
          ))
      );
    }),
    platforms,
    predictable: area.objects.map((object) => {
      if (object.orbit || object.reaction.kind !== "none") {
        return false;
      }
      if (!object.behaviour) {
        return (
          object.motion.variance === 0 &&
          ["static", "linear", "ease"].includes(object.motion.algorithm)
        );
      }
      return (
        !object.behaviour.pursuit &&
        Object.values(object.behaviour.states).every(
          ({ motion, onEnter, transitions }) =>
            !onEnter?.length &&
            (motion.kind === "wait" ||
              (motion.kind === "move" && typeof motion.direction === "number")) &&
            transitions.every(({ when }) =>
              when.every(({ kind }) => kind === "elapsed" || kind === "boundary"),
            ),
        )
      );
    }),
    solids,
    traversal: area.objects.map(
      (object) =>
        object.behaviour !== undefined &&
        object.collision !== "solid" &&
        object.collision !== "ledge" &&
        Object.values(object.behaviour.states).some(
          ({ motion }) =>
            motion.kind === "pursue" &&
            (motion.mode === "fly" || (motion.mode === "ground" && motion.traversal !== undefined)),
        ),
    ),
  };
}
