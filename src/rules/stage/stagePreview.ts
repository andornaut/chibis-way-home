import { isNonnegative } from "@andornaut/game-kit/runtime/json";
import { clamp } from "@andornaut/game-kit/runtime/numbers";

import type { Point, Size, ZonePlan } from "../../data/types/index.ts";
import { askedSeed } from "./pageParams.ts";
import { planStage, requirePlanned, type StageContext, stageTarget } from "./stagePlans.ts";

export interface StagePreview {
  readonly area?: string;
  readonly assemblySeed: number;
  readonly key: string;
  readonly motionSeed: number;
  readonly scroll: Point;
}

// Screenshot mode is explicit and rejects incomplete requests instead of generating new seeds.
export function askedStagePreview(
  keys: readonly string[],
  search: string,
): StagePreview | undefined {
  const params = new URLSearchParams(search);
  if (!params.has("stagePreview")) {
    return undefined;
  }
  const key = params.get("stagePreview");
  const assemblySeed = askedSeed("assembly", search);
  const motionSeed = askedSeed("seed", search);
  const numberParam = (name: string) => {
    const raw = params.get(name);
    return raw === null || raw === "" ? NaN : Number(raw);
  };
  const x = numberParam("previewX");
  const y = numberParam("previewY");
  const area = params.get("previewArea");
  if (
    !key ||
    !keys.includes(key) ||
    assemblySeed === undefined ||
    motionSeed === undefined ||
    ![x, y].every(isNonnegative) ||
    area === ""
  ) {
    throw new Error(`Invalid stage preview request ${search}`);
  }
  return { assemblySeed, key, motionSeed, scroll: { x, y }, ...(area !== null && { area }) };
}

export function stagePreviewScroll(view: Size, area: Size, scroll: Point): Point {
  return {
    x: clamp(0, Math.max(0, area.width - view.width), scroll.x),
    y: clamp(0, Math.max(0, area.height - view.height), scroll.y),
  };
}

// The plan a preview shows: a map stage's zone, or a recipe key itself, assembled for seed with no
// chunks avoided.
export function stagePreviewPlan(context: StageContext, seed: number, key: string): ZonePlan {
  return requirePlanned(
    planStage(context, { avoid: [], seed, target: stageTarget(context.map, key) }),
  ).plan;
}
