// The utility scorer of a boss's engaged state: its inputs, scored attacks and moves.

import type { Consideration, Hysteresis } from "@andornaut/game-kit/runtime/ai/utility";

// What the boss scorer reads, from the perception snapshot and the boss's own state. Spatial
// inputs (and the curve ranges that read them) are tiles in data and pixels in a layout:
// distance (centre to centre), horizontalGap (opaque body to Chibi's box, ignoring Y), heightGap
// (absolute feet-to-feet height), heightDelta (Chibi's feet above the boss's feet, positive when
// he is higher). lineOfSight is 0 or 1. targetSpeed is Chibi's horizontal speed per second.
// threatSeconds and specialDueSeconds are engaged seconds outside attacks since the scorer last
// chose any attack and a special (from `due.openingSpecialSeconds`).
export type BossScorerInput =
  | "distance"
  | "heightDelta"
  | "heightGap"
  | "horizontalGap"
  | "lineOfSight"
  | "specialDueSeconds"
  | "targetSpeed"
  | "threatSeconds";

interface BossScoredAction {
  readonly base: number;
  readonly considerations: readonly Consideration<BossScorerInput>[];
}

// Special attacks count against the special cadence; the rest against the any-attack cadence.
export interface BossScoredAttack extends BossScoredAction {
  readonly special: boolean;
}

// Where an engaged move aims, as an offset from Chibi's box (tiles in data, pixels in a layout):
// chase aims at him, cut-off at his position after leadSeconds of his current velocity (at most
// maxLead), ahead `distance` along his travel direction, and standoff `distance` out on the
// boss's own side.
export type BossMove =
  | { readonly kind: "chase" }
  | { readonly kind: "cut-off"; readonly leadSeconds: number; readonly maxLead: number }
  | { readonly kind: "ahead"; readonly distance: number }
  | { readonly kind: "standoff"; readonly distance: number };

export interface BossScoredMove extends BossScoredAction {
  readonly id: string;
  readonly move: BossMove;
}

// The engaged state's utility scorer. Each decision scores the scored transitions whose gate
// holds and the moves; the best wins (game-kit ai/utility). Moves are decided at a seeded
// interval; a gated attack is scored as soon as its gate holds, against the held move.
// Pressure ramps attacks and every move but standoff up over pressureSeconds, the engaged seconds
// since the last attack or chase pause:
// p = clamp((pressureSeconds - graceSeconds) / rampSeconds, 0, 1), multiplier 1 + weight * p.
// Attacks also gain 1 + due.weight * clamp(due / cadence), where due is threatSeconds against
// anySeconds, or specialDueSeconds against specialSeconds for a special.
export interface BossScorer {
  readonly decisionSeconds: { readonly max: number; readonly min: number };
  readonly due: {
    readonly anySeconds: number;
    // specialDueSeconds when the scorer first runs.
    readonly openingSpecialSeconds: number;
    readonly specialSeconds: number;
    readonly weight: number;
  };
  // The state key the scorer runs in.
  readonly engaged: string;
  readonly hysteresis: Hysteresis;
  readonly moves: readonly BossScoredMove[];
  readonly pressure: {
    readonly graceSeconds: number;
    readonly rampSeconds: number;
    readonly weight: number;
  };
}
