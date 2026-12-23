import type { BirdTuning, ZoneLayout } from "../../data/types/index.ts";
import { attemptProgress } from "./death.ts";
import type { ZoneState } from "./zone.ts";

export function stageProgress(
  tuning: Pick<BirdTuning, "width">,
  layout: ZoneLayout,
  zone: Pick<ZoneState, "area" | "bird" | "cleared">,
): number {
  if (zone.cleared) {
    return 1;
  }
  const area = layout.areas[zone.area];
  const entry = layout.areas[layout.start.area]?.entries[layout.start.entry];
  if (!area || !entry) {
    throw new Error("Missing stage progress origin");
  }
  return attemptProgress(entry.x, area.exitX, zone.bird.x + tuning.width / 2);
}
