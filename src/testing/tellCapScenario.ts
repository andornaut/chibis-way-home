import { DOG_BEHAVIOUR } from "../data/behaviours.ts";
import { TILE } from "../data/screen.ts";
import type { ZoneLayout } from "../data/types/index.ts";
import { startBird } from "../rules/bird/index.ts";
import type { BossController, BossScenario } from "../sim/index.ts";
import { chunksLayout, ORDINARY, withInstances } from "./encounterLayouts.ts";

// Tell cap: Archie starts in his pounce chase on the open floor behind Chibi. Chibi stands until
// Archie tells, then runs on, hopping the floor steps, until that tell and any tell pause end.
// Every pounce tell ends with Chibi beyond the pounce range, so it cancels, and the second cancel
// starts the pause. A synthetic placement.
const DODGE_CHUNKS = ["low-central-crossing", "broad-mesa"];

function pounceDodger(layout: ZoneLayout): BossController {
  const index = layout.areas.main!.objects.findIndex(
    ({ character }) => character === "dog-antagonist",
  );
  const archie = layout.areas.main!.objects[index]!;
  return (tick, zone) => {
    const state = zone.behaviours[index];
    const at = zone.objects[index] ?? archie.origin;
    const gap = zone.bird.x + ORDINARY.width / 2 - (at.x + archie.width / 2);
    const run =
      state?.activeAttack?.phase === "tell" || (state?.tellPauseRemainingSeconds ?? 0) > 0;
    return {
      jumpHeld: run && tick % 60 < 30,
      move: run ? (gap < 0 ? -1 : 1) : 0,
      useHeld: false,
    };
  };
}

// Archie with the pounce as his only attack, so the dodger's cancels reach the tell pause.
const POUNCE_ONLY_ARCHIE = {
  ...DOG_BEHAVIOUR,
  initial: "pursuit",
  states: {
    ...DOG_BEHAVIOUR.states,
    pursuit: {
      ...DOG_BEHAVIOUR.states.pursuit!,
      transitions: DOG_BEHAVIOUR.states.pursuit!.transitions.filter(
        ({ to }) => to === "prepare-pounce",
      ),
    },
  },
};

export const TELL_CAP_ARCHIE: BossScenario = {
  controller: (_, layout) => pounceDodger(layout),
  layout: () =>
    chunksLayout(
      "city-streets",
      DODGE_CHUNKS,
      withInstances("low-central-crossing", [
        {
          behaviour: POUNCE_ONLY_ARCHIE,
          character: "dog-antagonist",
          col: 38,
          role: "antagonist",
          row: 46,
        },
      ]),
    ),
  name: "tell cap archie pounce dodge",
  seed: 1,
  start: (_, zone) => ({
    ...zone,
    bird: startBird(ORDINARY, { x: 54 * TILE, y: 50 * TILE - ORDINARY.height }),
  }),
  ticks: 720,
};
