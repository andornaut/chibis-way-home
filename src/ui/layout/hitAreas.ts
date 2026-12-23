import {
  HIT_RULE,
  hitAround as sharedHitAround,
  hitMargin as sharedHitMargin,
} from "@andornaut/game-kit/runtime/ui/hitAreas";

import type { Rect } from "../../data/types/index.ts";

// The kit's press-area geometry under the kit's hit rule.
export function hitMargin(art: Rect): number {
  return sharedHitMargin(HIT_RULE, art);
}

export function hitAround(art: Rect): Rect {
  return sharedHitAround(HIT_RULE, art);
}
