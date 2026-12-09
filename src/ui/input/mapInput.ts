import { foregroundDirection } from "@andornaut/game-kit/runtime/ui/focusKeys";

export type MapAction = "continue" | "home";
export const MAP_ACTIONS: readonly MapAction[] = ["continue", "home"];

// Only horizontal destination traversal stays local, on the kit's left and right keys. The
// document owner handles UI keys.
export function mapKeyAction({
  code,
}: Pick<KeyboardEvent, "code">): { readonly kind: "step"; readonly by: -1 | 1 } | undefined {
  const direction = foregroundDirection(code);
  if (direction === "left") {
    return { by: -1, kind: "step" };
  }
  return direction === "right" ? { by: 1, kind: "step" } : undefined;
}
