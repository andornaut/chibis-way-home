// The state one behaviour-driven object carries between steps, and what one step returns.
import type { BehaviourAction, DialogueLine, HazardPhase, Point } from "../../data/types/index.ts";
import type { BehaviourAttackState } from "./behaviourAttack.ts";
import type { FlightSelectionState } from "./behaviourFlightSelection.ts";
import type { BehaviourIdleState } from "./behaviourIdle.ts";
import type { PursuitIntentState } from "./behaviourIntent.ts";
import type { BehaviourMapPursuitState } from "./behaviourMapPursuit.ts";
import type { FlightPace } from "./behaviourOverheadPace.ts";
import type { BehaviourRearmState } from "./behaviourRearm.ts";
import type { BehaviourScorerState } from "./behaviourScorer.ts";
import type { BehaviourTraversalState } from "./behaviourTraversal.ts";
import type { FlyLandingState } from "./flyLanding.ts";

export interface BehaviourState extends BehaviourAttackState {
  // A dead boss's removal: the seconds since it died.
  readonly defeat?: { readonly seconds: number };
  readonly idleWatchdog?: BehaviourIdleState;
  readonly mapPursuit?: BehaviourMapPursuitState;
  // Zone seconds at which the last pursuit takeoff preparation started.
  readonly takeoffPreparedAt?: number;
  readonly rearm?: BehaviourRearmState;
  readonly traversal?: BehaviourTraversalState;
  readonly anchor?: Point;
  readonly pursuit?: {
    readonly phase: "engaged" | "escaped";
    readonly unreachableSeconds: number;
    readonly settled: boolean;
    // Seconds since this engagement began, and since the chase ended.
    readonly engagedSeconds?: number;
    readonly endedSeconds?: number;
    // Engagements so far, this one included; each draws its give-up time from its own stream.
    readonly engagements?: number;
    // The engaged seconds this engagement's chase relief gives up at, at a chase pause.
    readonly giveUpSeconds?: number;
    // Engaged, a chase pause reached the give-up time and the next update ends pursuit; escaped,
    // the chase ended by giving up.
    readonly giveUp?: true;
    // A ground boss whose chase ended walks back toward its encounter position once settled.
    readonly home?: true;
  };
  // A chase pause: the boss holds facing Chibi for the remaining seconds.
  readonly chasePause?: { readonly remainingSeconds: number };
  // The wander: moves so far, then either the walk's goal x and heading, or the hold left before
  // the next move. A flyer's hop records its zone start time and the hold to follow its landing.
  readonly wander?: BehaviourWanderState;
  readonly animationTag?: string;
  readonly animationSeconds?: number;
  readonly axis?: "x" | "y";
  readonly flightApproachDirection?: -1 | 1;
  // An overhead pace under way.
  readonly flightPace?: FlightPace;
  readonly flightTarget?: Point;
  readonly intent?: PursuitIntentState;
  readonly scorer?: BehaviourScorerState;
  readonly flightDecision?: number;
  readonly flightSelection?: FlightSelectionState;
  readonly landing?: FlyLandingState;
  readonly pendingEntry?: boolean;
  readonly active: boolean;
  readonly elapsed: number;
  readonly facing: -1 | 1;
  readonly hop?: {
    readonly elapsed: number;
    readonly groundY: number;
    readonly height: number;
    readonly seconds: number;
  };
  readonly stateKey: string;
  // The axis position captured on entry to a move or hop with a distance.
  readonly travelFrom?: number;
}

export interface BehaviourWanderState {
  // Where the last walk began.
  readonly from?: number;
  readonly goal?: number;
  readonly heading?: -1 | 1;
  readonly holdSeconds: number;
  readonly hop?: { readonly every: number; readonly hold: number; readonly startedAt: number };
  readonly moves: number;
}

export interface BehaviourSegment {
  readonly hazardPhase?: HazardPhase;
  readonly frame?: string;
  readonly axis?: "x" | "y";
  readonly end: number;
  readonly facing: -1 | 1;
  readonly from: Point;
  readonly start: number;
  readonly to: Point;
}

export interface BehaviourEvent {
  readonly action: BehaviourAction;
  readonly axis?: "x" | "y";
  readonly at: Point;
  readonly facing: -1 | 1;
  readonly time: number;
}

export interface BehaviourStep {
  readonly escaped?: DialogueLine;
  readonly actions: readonly BehaviourEvent[];
  readonly at: Point;
  readonly segments: readonly BehaviourSegment[];
  readonly state: BehaviourState;
}
