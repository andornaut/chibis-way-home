import { lineParts } from "@andornaut/game-kit/runtime/lines";

import type { ControlAction } from "../../data/types/index.ts";

export type ActionHelpPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly action: ControlAction; readonly kind: "action" };

export function actionHelpParts(text: string): readonly ActionHelpPart[] {
  return lineParts({}, text).map((part): ActionHelpPart => {
    if (part.kind === "text") {
      return part;
    }
    const action = part.name;
    if (action !== "move" && action !== "jump" && action !== "use") {
      throw new Error(`Unknown action help token ${action}`);
    }
    return { action, kind: "action" };
  });
}
