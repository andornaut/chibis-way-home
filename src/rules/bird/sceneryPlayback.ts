import { isPositive } from "@andornaut/game-kit/runtime/json";
import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";

import { rectAt } from "../../core/index.ts";
import type { ObjectLayout, Point, Rect } from "../../data/types/index.ts";
import type { Track } from "./motion.ts";

export interface SceneryPlaybackState {
  readonly elapsedSeconds: number;
  readonly status: "active" | "completed" | "waiting";
}

interface SceneryPlaybackFrame {
  readonly at: Point;
  readonly state: SceneryPlaybackState;
}

// Visibility starts the independent track once; neither camera travel nor Chibi changes it afterward.
export function stepSceneryPlayback(
  context: { readonly seconds: number; readonly track: Track; readonly view: Rect },
  object: ObjectLayout,
  previous: SceneryPlaybackState = { elapsedSeconds: 0, status: "waiting" },
): SceneryPlaybackFrame {
  const duration = context.track.durationSeconds;
  if (!isPositive(duration)) {
    throw new Error("Missing finite scenery track duration");
  }
  const visible =
    previous.status === "waiting" && rectsOverlap(context.view, rectAt(object, object.origin));
  const advances = context.seconds > 0 && (previous.status === "active" || visible);
  const elapsedSeconds = advances
    ? Math.min(duration, previous.elapsedSeconds + context.seconds)
    : previous.elapsedSeconds;
  const state: SceneryPlaybackState = {
    elapsedSeconds,
    status:
      previous.status === "completed" || elapsedSeconds >= duration
        ? "completed"
        : advances
          ? "active"
          : previous.status,
  };
  const offset = context.track.at(elapsedSeconds);
  return { at: { x: object.origin.x + offset.x, y: object.origin.y + offset.y }, state };
}
