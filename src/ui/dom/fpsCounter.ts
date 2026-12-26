import {
  type FpsReadout,
  mountFpsReadout,
} from "@andornaut/game-kit/runtime/web/ui/dom/fpsReadout";

import palette from "../../../public/art/palette.json" with { type: "json" };
import { THEME_TEXT } from "../../data/layout.ts";
import { UI_FONT_FAMILY } from "../chrome/uiFonts.ts";
import { fpsCounterShown, watchFpsCounter } from "../settings/fpsCounter.ts";

// How often the counter shows the latest reading.
const REFRESH_MS = 500;

// The FPS counter: the kit's readout (mountFpsReadout), which places itself at the screen's
// bottom-right corner 8 CSS px in from the safe-area edges, above every layer, the letterbox bars
// included. It shows fps(), rounded, while the FPS counter setting is on, in cream on an ink panel
// in the UI font's label role, and Idle while setLoopState's last state is idle.
export function mountFpsCounter(
  document: Document,
  fps: () => number,
): Pick<FpsReadout, "dispose" | "setLoopState"> {
  const { cream, ink } = palette.colours;
  const readout = mountFpsReadout(
    {
      intervalMs: REFRESH_MS,
      sample: fps,
      theme: {
        fontFamily: `${JSON.stringify(UI_FONT_FAMILY)}, sans-serif`,
        label: THEME_TEXT.label,
        panel: ink,
        text: cream,
      },
    },
    document,
  );
  readout.setVisible(fpsCounterShown());
  const unwatch = watchFpsCounter(readout.setVisible);
  return {
    dispose() {
      unwatch();
      readout.dispose();
    },
    setLoopState: readout.setLoopState,
  };
}
