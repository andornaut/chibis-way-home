import {
  inkedDiscLayers,
  inkedStrokeLayers,
  touchKnobLayers,
  touchRingLayers,
  touchStickLayers,
} from "@andornaut/game-kit/runtime/ui/touchChrome";
import type { ChromeLayer } from "@andornaut/game-kit/runtime/ui/vectorChrome";

export type TouchChromeKind = "jump" | "knob" | "move" | "use";
export type TouchChromePose = "held" | "held-left" | "held-right" | "press" | "rest";
export interface TouchChromeColours {
  readonly cream: number;
  readonly ink: number;
  readonly white: number;
}

// Jump's arc and Use's dots, the game's own symbols in the kit's TOUCH_RING_FRAME.
const JUMP = [
  { x: 28, y: 42 },
  { x: 37.5, y: 33 },
  { x: 47, y: 42 },
] as const;
const USE = [28.5, 37.5, 46.5].map((x) => ({ x, y: 37.5 }));

// A touch control's chrome in pose, on the kit's touch chrome: lit parts white, the rest cream. A
// press lights the move stick's ring, the knob, Jump's arc and Use's dots as a hold does; Jump's
// and Use's rings stay cream. Only the move stick's ring grows, by 1 while expanded (the first
// frame of a press).
export function touchChromeLayers(
  colours: TouchChromeColours,
  kind: TouchChromeKind,
  pose: TouchChromePose,
  expanded: boolean,
): readonly ChromeLayer[] {
  const kit = { ink: colours.ink, lit: colours.white, rest: colours.cream };
  const core = pose === "press" || pose === "held" ? colours.white : colours.cream;
  if (kind === "knob") {
    return touchKnobLayers(kit, { colour: core });
  }
  if (kind === "move") {
    const stick = pose === "press" ? "held" : pose;
    return touchStickLayers(kit, { chevrons: true, grow: expanded ? 1 : 0 }, stick);
  }
  const symbol =
    kind === "use" ? inkedDiscLayers(kit, core, 4, USE) : inkedStrokeLayers(kit, core, 3, JUMP);
  return [...touchRingLayers(kit, { colour: colours.cream }), ...symbol];
}
