import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import type { ProgressBarStyle } from "@andornaut/game-kit/runtime/progress";
import type {
  DomProgressTiming,
  ProgressBarColours,
} from "@andornaut/game-kit/runtime/web/progress/dom/progressBar";

import palette from "../../public/art/palette.json" with { type: "json" };
import themes from "../../public/art/zone-themes.json" with { type: "json" };
import { LOADING_TIMING as LOADING_TIMING_DATA } from "../data/feedback.ts";
import { LOADING_LAYOUT } from "../data/layout.ts";
import { ZONE_MAP } from "../data/map.ts";
import { SCREEN } from "../data/screen.ts";
import { zoneTheme } from "../presentation/zoneTheme/index.ts";
import { modalColour } from "../ui/dim/index.ts";

export const PROGRESS_RECT = { height: LOADING_LAYOUT.height, width: SCREEN.width, x: 0, y: 0 };

export const LOADING_TIMING = LOADING_TIMING_DATA satisfies DomProgressTiming;

const styles = new Map<string, ProgressBarStyle>();

export function stageProgressStyle(stage = ZONE_MAP.start): ProgressBarStyle {
  return getOrInsertComputed(
    stage,
    (): ProgressBarStyle => {
      const colour = (name: string) => {
        const hex = (palette.colours as Readonly<Record<string, string>>)[name];
        if (!hex) {
          throw new Error(`Missing progress colour ${name}`);
        }
        return hexColour(hex);
      };
      const track = colour("dslate");
      return {
        border: 0,
        fills: [colour(zoneTheme(ZONE_MAP, themes, stage).primary)],
        frame: track,
        track,
      };
    },
    styles,
  );
}

const modalDim = modalColour(palette);

// style under the top modal window: each colour takes the modal dim's palette ramp, as every
// colour outside that window does.
export function modalProgressStyle<Colours extends ProgressBarColours>(style: Colours): Colours {
  return {
    ...style,
    fills: style.fills.map(modalDim),
    frame: modalDim(style.frame),
    track: modalDim(style.track),
  };
}
