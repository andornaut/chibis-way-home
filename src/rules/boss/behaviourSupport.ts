import { EDGE } from "../../core/index.ts";
import type { BehaviourMotion, ObjectLayout, Point } from "../../data/types/index.ts";
import { selectSupportedFlight } from "./behaviourFlightSelection.ts";
import type { BehaviourPerception } from "./behaviourPerception.ts";
import { needsSupport } from "./behaviourProfile.ts";
import type { BehaviourWorld } from "./behaviourReach.ts";
import { insideScreen, type ScreenBand, screenBand, screenReach } from "./behaviourScreen.ts";
import type { BehaviourState } from "./behaviourState.ts";
import {
  avoidsLanding,
  type FlyLandingState,
  type LandingAvoid,
  landingSupport,
  landingWorldAt,
  proveFlyLanding,
  supportContact,
} from "./flyLanding.ts";
import { supports } from "./landingContact.ts";

interface BehaviourSupport {
  readonly state: BehaviourState;
  // Whether the body rests on certified support now.
  readonly supported: boolean;
  // The next proven landing waypoint, if a landing is still needed.
  readonly target: Point | undefined;
  // The support world at the slice start; undefined for motions without support.
  readonly world: BehaviourWorld | undefined;
}

// Where a fresh varied flight may land: inside Chibi's screen, or from outside it no farther out,
// except an unengaged wander hop outside it, which keeps only its range.
function flightScreen(
  object: ObjectLayout,
  band: ScreenBand | undefined,
  state: BehaviourState,
  at: Point,
): ScreenBand | undefined {
  const outside = band !== undefined && !insideScreen(band, at.x);
  const wandering =
    state.stateKey === object.behaviour?.wander?.hop && state.pursuit?.phase !== "engaged";
  return outside && wandering ? undefined : screenReach(band, at.x);
}

// Evaluates support for a supported motion at a slice start: a varied perch selection, the
// nearest proven landing, or the carried support of a dwell, which restarts when it is lost
// or changes.
export function prepareSupport(
  { target, tuning, world }: BehaviourPerception,
  object: ObjectLayout,
  motion: BehaviourMotion,
  time: number,
  current: Point,
  state: BehaviourState,
): BehaviourSupport {
  const supportMotion = needsSupport(motion);
  const supportWorld = supportMotion ? landingWorldAt(world, time) : undefined;
  let next = state;
  let supported =
    supportWorld !== undefined &&
    supportContact(object, supportWorld, current) &&
    (motion.kind !== "wait" || next.landing !== undefined);
  let landingTarget: Point | undefined;
  // The keep-away is measured from Chibi's position when the landing is chosen, and from the
  // support under him.
  const avoiding = (distance: number | undefined): LandingAvoid | undefined => {
    if (distance === undefined) {
      return undefined;
    }
    const feet = target.y + tuning.height;
    const tops = supports(object, world)
      .filter(
        (rect) =>
          rect.y >= feet - EDGE &&
          rect.x < target.x + tuning.width &&
          rect.x + rect.width > target.x,
      )
      .map((rect) => rect.y);
    return {
      ...(tops.length > 0 && { below: Math.min(...tops) }),
      centre: target.x + tuning.width / 2,
      distance,
      feet,
    };
  };
  if (motion.kind === "fly" && motion.to === "support" && motion.selection) {
    const avoid = avoiding(motion.selection.keepAway);
    const proof =
      supportWorld &&
      selectSupportedFlight(
        supportWorld,
        flightScreen(object, screenBand(tuning, target, object), next, current),
        object,
        motion,
        next.facing,
        next.flightDecision ?? 0,
        current,
        next.flightSelection,
        avoid,
      );
    const selection = proof?.state ?? {
      entry: next.flightSelection?.entry ?? current,
      status: "pending" as const,
    };
    supported = selection.status === "supported";
    landingTarget = proof?.points?.[0];
    const support = supported && supportWorld && landingSupport(object, supportWorld, current);
    next = {
      ...next,
      flightDecision: proof?.decision ?? next.flightDecision ?? 0,
      flightSelection: selection,
      landing: {
        speed: motion.speed,
        status: selection.status,
        ...(support && { support }),
      },
    };
  } else if (supportMotion) {
    const speed = motion.kind === "fly" ? motion.speed : next.landing?.speed;
    const support = supportWorld && landingSupport(object, supportWorld, current);
    const previous = next.landing?.support;
    const changed =
      previous &&
      support &&
      (previous.owner !== support.owner || (!support.owner && previous.rect !== support.rect));
    if (speed !== undefined) {
      const { avoid: fixed, ...landing } = next.landing ?? {};
      // A nearest landing's keep-away is measured until a landing is chosen, then kept.
      const avoid =
        motion.kind === "fly" && motion.to === "support" && motion.keepAway !== undefined
          ? ((next.landing?.status === "moving" ? fixed : undefined) ?? avoiding(motion.keepAway))
          : undefined;
      // Contact inside the keep-away is not a landing.
      const inside = avoid !== undefined && avoidsLanding(avoid, object, current);
      supported &&= !inside;
      next = {
        ...next,
        landing: {
          ...landing,
          ...(avoid && { avoid }),
          speed,
          status: supported ? "supported" : "pending",
          ...(support && !inside && { support }),
        },
      };
    }
    if (next.landing && !supported) {
      const withoutSupport = { ...next.landing };
      delete (withoutSupport as { support?: FlyLandingState["support"] }).support;
      const proof = supportWorld && proveFlyLanding(object, supportWorld, current, withoutSupport);
      next = { ...next, landing: proof?.state ?? { ...withoutSupport, status: "pending" } };
      landingTarget = proof?.points?.[0];
    }
    if (motion.kind === "wait" && (!supported || changed)) {
      next = { ...next, elapsed: 0 };
    }
  }
  return { state: next, supported, target: landingTarget, world: supportWorld };
}
