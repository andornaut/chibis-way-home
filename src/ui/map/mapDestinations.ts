import type { MapDestination, Point, ZoneMap } from "../../data/types/index.ts";
import { destinationStages, nodeOf, type OpenMap } from "../../progress/index.ts";
import type { PathLook } from "../layout/index.ts";

type MarkerState = "current" | "locked" | "normal" | "unbuilt" | "visited";

export function destinationCentre(tile: number, destination: MapDestination): Point {
  return { x: destination.at.col * tile + tile / 2, y: destination.at.row * tile + tile / 2 };
}

export function destinationState(
  plans: ReadonlySet<string>,
  map: ZoneMap,
  open: OpenMap,
  completed: ReadonlySet<string>,
  stand: string,
  destination: MapDestination,
): MarkerState {
  const built = destination.stages.some((id) => {
    const plan = nodeOf(map, id).zone;
    return plan !== undefined && plans.has(plan);
  });
  if (!built) {
    return "unbuilt";
  }
  const stages = destinationStages(plans, map, open, destination);
  if (stages.length === 0) {
    return "locked";
  }
  if (destination.stages.includes(stand)) {
    return "current";
  }
  return destination.stages.every((id) => completed.has(id)) ? "visited" : "normal";
}

export function destinationPathLook(
  plans: ReadonlySet<string>,
  map: ZoneMap,
  open: OpenMap,
  to: MapDestination,
): PathLook {
  if (destinationStages(plans, map, open, to).length > 0) {
    return "open";
  }
  return to.stages.some((id) => {
    const key = nodeOf(map, id).zone;
    return key !== undefined && plans.has(key);
  })
    ? "built"
    : "unbuilt";
}
