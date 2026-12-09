import type { Point } from "../data/types/index.ts";
import { pressOutline, type TouchControl, type TouchLayout } from "../ui/layout/index.ts";

// Whether point lies inside polygon, by the even-odd crossing rule.
function inside(polygon: readonly Point[], point: Point): boolean {
  let crossings = 0;
  polygon.forEach((from, index) => {
    const to = polygon[(index + 1) % polygon.length]!;
    if (
      from.y > point.y !== to.y > point.y &&
      point.x < from.x + ((point.y - from.y) * (to.x - from.x)) / (to.y - from.y)
    ) {
      crossings++;
    }
  });
  return crossings % 2 === 1;
}

// What a press at point, in the game area, takes: the touch button whose press outline holds it,
// as the browser hit-tests the discs' press areas, or move.
export function pressRoleAt(buttons: TouchLayout["buttons"], point: Point): TouchControl | "move" {
  const control = (["jump", "use"] as const).find((key) => {
    const { area } = buttons[key].press;
    return inside(pressOutline(buttons[key].press), { x: point.x - area.x, y: point.y - area.y });
  });
  return control ?? "move";
}
