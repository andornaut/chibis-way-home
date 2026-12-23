import { describe, expect, it } from "vitest";

import { namedStreams } from "../../ai/randomStreams.ts";
import { BIRD } from "../../data/bird.ts";
import type { Archetype, BehaviourPlan, Character, Rect } from "../../data/types/index.ts";
import { sweptBehaviourRect } from "../../sim/behaviourBounds.ts";
import { stepBehaviour } from "../../testing/behaviourStep.ts";
import { startBird } from "../bird/bird.ts";
import { objectLayout } from "../stage/tiles.ts";
import { startBehaviour } from "./behaviour.ts";
import { selectSupportedFlight } from "./behaviourFlightSelection.ts";
import { layoutBehaviour } from "./behaviourLayout.ts";
import { type BehaviourWorld, overheadFlightGoal } from "./behaviourReach.ts";
import type { BehaviourState } from "./behaviourState.ts";
import { supportedLanding } from "./flyLanding.ts";

const plan: BehaviourPlan = {
  attackCooldownSeconds: 0.5,
  axis: "x",
  distance: 40,
  initial: "approach",
  pursuit: {
    distance: 800,
    escapeDistance: 1000,
    escaped: { line: "unused", speaker: "fixture" },
    unreachableGraceSeconds: null,
  },
  states: {
    align: {
      animation: null,
      attack: { id: "burst", phase: "committed" },
      motion: {
        ahead: 20,
        bounds: { height: 500, width: 1000, x: -500, y: -250 },
        kind: "fly",
        leadSeconds: 0,
        maxLead: 0,
        speed: 100,
        to: "target-x",
      },
      transitions: [],
    },
    approach: {
      animation: null,
      motion: { kind: "pursue", mode: "fly", overhead: { ahead: 20, clearance: 10 }, speed: 100 },
      transitions: [
        {
          to: "tell",
          when: [
            { kind: "arrived", tolerance: 0.01 },
            { direction: 1, kind: "flight-approach-direction" },
          ],
        },
      ],
    },
    tell: {
      animation: null,
      attack: { id: "burst", phase: "tell" },
      motion: { kind: "pursue", mode: "fly", overhead: { ahead: 20, clearance: 10 }, speed: 100 },
      transitions: [
        {
          to: "align",
          when: [
            { kind: "elapsed", seconds: 0.2 },
            { kind: "arrived", tolerance: 0.01 },
          ],
        },
      ],
    },
  },
};
const archetype: Archetype = {
  collision: "hazard",
  interaction: { kind: "none", range: 0 },
  motion: {
    algorithm: "static",
    direction: "right",
    distance: 0,
    hopHeight: 0,
    pause: 0,
    speed: 0,
    variance: 0,
  },
  reaction: { kind: "none", range: 0, speed: 0 },
};
const character: Character = {
  archetype: "actor",
  art: "fixture",
  behaviour: plan,
  cols: 20,
  rows: 20,
};
const actor = (profile = plan) =>
  objectLayout(
    1,
    {
      archetypes: { actor: archetype },
      characters: { actor: { ...character, behaviour: profile } },
    },
    {},
    undefined,
    {},
    { character: "actor", col: 100, row: 480 },
  );
const target = (vx = 100) => ({ ...startBird(BIRD, { x: 300, y: 500 }), grounded: true, vx });
const geometry = (solids: readonly Rect[] = []): BehaviourWorld => ({
  solids,
  traversalFrame: {
    bounds: { height: 600, width: 1000, x: 0, y: 0 },
    dtSeconds: 0.1,
    platforms: [],
    timeSeconds: 0,
  },
  view: { height: 600, width: 1000, x: 0, y: 0 },
});
const initial = (object: ReturnType<typeof actor>, bird: ReturnType<typeof target>) => ({
  ...startBehaviour(BIRD, object, bird),
  pursuit: { phase: "engaged" as const, settled: false, unreachableSeconds: 0 },
});

describe("overhead flying pursuit", () => {
  it("resolves each overhead and ahead distance once and rejects invalid profiles", () => {
    const resolved = layoutBehaviour(12, plan);
    expect(resolved.states.approach!.motion).toMatchObject({
      overhead: { ahead: 240, clearance: 120 },
      speed: 1200,
    });
    expect(resolved.states.align!.motion).toMatchObject({ ahead: 240, leadSeconds: 0, maxLead: 0 });
    const invalid = {
      ...plan,
      states: {
        ...plan.states,
        approach: {
          ...plan.states.approach!,
          motion: {
            kind: "pursue" as const,
            mode: "fly" as const,
            overhead: { ahead: NaN, clearance: 10 },
            speed: 100,
          },
        },
      },
    };
    expect(() => layoutBehaviour(12, invalid)).toThrow("Invalid overhead pursuit");
  });

  it("ascends before crossing the target and retains Chibi's captured travel side through alignment", () => {
    const object = actor();
    let bird = target(),
      at = object.origin;
    let state: BehaviourState = initial(object, bird);
    const bounds = sweptBehaviourRect(
      { areaBounds: geometry().traversalFrame!.bounds, maximumRise: 0, targetHeight: BIRD.height },
      object.behaviour!,
      { ...object.origin, height: object.height, width: object.width },
    );
    let crossed = false;
    for (let tick = 0; tick < 40 && state.stateKey !== "align"; tick++) {
      const step = stepBehaviour(BIRD, object, geometry(), 0.1, bird, at, state);
      for (const segment of step.segments) {
        expect(segment.from.x === segment.to.x || segment.from.y === segment.to.y).toBe(true);
      }
      if (step.at.x !== at.x) {
        expect(step.at.y + object.height).toBeLessThanOrEqual(bird.y - 10);
      }
      at = step.at;
      expect(at.x).toBeGreaterThanOrEqual(bounds.x);
      expect(at.x + object.width).toBeLessThanOrEqual(bounds.x + bounds.width);
      expect(at.y).toBeGreaterThanOrEqual(bounds.y);
      expect(at.y + object.height).toBeLessThanOrEqual(bounds.y + bounds.height);
      state = step.state;
      if (tick === 0) {
        bird = { ...bird, facing: -1, vx: -100 };
      }
      if (at.x + object.width / 2 > bird.x + BIRD.width / 2) {
        crossed = true;
      }
      if (state.stateKey !== "approach") {
        expect(crossed).toBe(true);
        expect(at.x + object.width / 2).toBeGreaterThanOrEqual(bird.x + BIRD.width / 2 + 20);
      }
    }
    expect(state.stateKey).toBe("align");
    expect(state.flightApproachDirection).toBe(1);
    const aligned = stepBehaviour(BIRD, object, geometry(), 0.1, bird, at, state);
    expect(aligned.at.x + object.width / 2).toBeCloseTo(bird.x + BIRD.width / 2 + 20);
    expect(aligned.at.y).toBe(at.y);
  });

  it("captures facing only for a stationary target and does not silently guess missing alignment context", () => {
    const object = actor(),
      bird = { ...target(0), facing: -1 as const };
    const step = stepBehaviour(
      BIRD,
      object,
      geometry(),
      0.1,
      bird,
      object.origin,
      initial(object, bird),
    );
    expect(step.state.flightApproachDirection).toBe(-1);
    const missing = {
      ...initial(object, bird),
      activeAttack: { id: "burst", phase: "committed" as const },
      stateKey: "align",
    };
    delete missing.flightApproachDirection;
    expect(() =>
      stepBehaviour(BIRD, object, geometry(), 0.1, bird, object.origin, missing),
    ).toThrow("committed overhead approach direction");
  });

  it("tracks a moving tell for its full duration before freezing the actual alignment anchor", () => {
    const object = actor();
    let bird = target(),
      at = object.origin;
    let state: BehaviourState = initial(object, bird);
    for (let tick = 0; tick < 40 && state.stateKey !== "tell"; tick++) {
      const step = stepBehaviour(BIRD, object, geometry(), 0.1, bird, at, state);
      at = step.at;
      state = step.state;
    }
    expect(state.stateKey).toBe("tell");
    const started = state.elapsed;
    const tellStart = at;
    bird = { ...bird, x: bird.x + 5 };
    let step = stepBehaviour(BIRD, object, geometry(), 0.1, bird, at, state);
    expect(started + 0.1).toBeLessThan(0.2);
    expect(step.state.stateKey).toBe("tell");
    expect(step.actions).toEqual([]);
    expect(step.at.x).toBeGreaterThan(tellStart.x);
    at = step.at;
    state = step.state;
    bird = { ...bird, x: bird.x + 5 };
    step = stepBehaviour(BIRD, object, geometry(), 0.1, bird, at, state);
    expect(step.state.stateKey).toBe("align");
    expect(step.state.anchor).toEqual(step.at);
    expect(step.state.flightTarget?.y).toBe(step.at.y);
  });

  it("cancels a stale ground-height idle flight when overhead pursuit engages", () => {
    const profile = {
      ...plan,
      idleWatchdog: {
        distance: 100,
        maxAttempts: 1,
        minMovement: 10,
        resume: "approach",
        seconds: 1,
      },
    };
    const object = actor(profile),
      bird = target();
    const state = {
      ...initial(object, bird),
      idleWatchdog: {
        anchor: object.origin,
        recovery: { kind: "fly" as const, origin: object.origin, target: { x: 150, y: 480 } },
        seconds: 2,
      },
    };
    const step = stepBehaviour(BIRD, object, geometry(), 0.1, bird, object.origin, state);
    expect(step.state.idleWatchdog?.recovery).toBeUndefined();
    expect(step.at.x).toBe(object.origin.x);
    expect(step.at.y).toBeLessThan(object.origin.y);
  });

  it.each([
    {
      name: "solid ceiling",
      profile: plan,
      world: geometry([{ height: 10, width: 400, x: 80, y: 450 }]),
    },
    {
      name: "original leash",
      profile: { ...plan, pursuit: { ...plan.pursuit!, distance: 50 } },
      world: geometry(),
    },
    { name: "missing area geometry", profile: plan, world: { solids: [] } },
  ])(
    "never clamps a blocked $name goal into an arrival or ground-level chase",
    ({ profile, world }) => {
      const object = actor(profile),
        bird = target();
      const step = stepBehaviour(
        BIRD,
        object,
        world,
        0.1,
        bird,
        object.origin,
        initial(object, bird),
      );
      expect(step.at).toEqual(object.origin);
      expect(step.state.stateKey).toBe("approach");
    },
  );
});

it.each([
  { bird: { ...target(), x: 970 }, name: "ahead beyond the area edge" },
  { bird: { ...target(), y: 5 }, name: "clearance above the area top" },
])(
  "recovers an uncommitted tell through real support after $name, then starts a fresh approach",
  ({ bird: blocked }) => {
    const profile: BehaviourPlan = {
      ...plan,
      states: {
        ...plan.states,
        "abort-land": {
          animation: null,
          motion: { kind: "fly", speed: 100, to: "support" },
          transitions: [{ to: "abort-rest", when: [{ kind: "arrived", tolerance: 0.01 }] }],
        },
        "abort-rest": {
          animation: null,
          motion: { kind: "wait", support: "required" },
          transitions: [{ to: "approach", when: [{ kind: "elapsed", seconds: 0.1 }] }],
        },
        approach: {
          ...plan.states.approach!,
          transitions: [
            { to: "abort-land", when: [{ kind: "alignment-blocked" }] },
            ...plan.states.approach!.transitions,
          ],
        },
        tell: {
          ...plan.states.tell!,
          transitions: [
            { to: "abort-land", when: [{ kind: "alignment-blocked" }] },
            ...plan.states.tell!.transitions,
          ],
        },
      },
    };
    const object = actor(profile),
      bird = target(),
      world = geometry([{ height: 100, width: 1000, x: 0, y: 500 }]);
    let at = object.origin,
      state: BehaviourState = initial(object, bird);
    for (let tick = 0; tick < 40 && state.stateKey !== "tell"; tick++) {
      const step = stepBehaviour(BIRD, object, world, 0.1, bird, at, state);
      at = step.at;
      state = step.state;
    }
    expect(state.stateKey).toBe("tell");
    expect(state.activeAttack?.phase).toBe("tell");
    let step = stepBehaviour(BIRD, object, world, 0.1, blocked, at, state);
    expect(step.state.stateKey).toBe("abort-land");
    expect(step.state.activeAttack).toBeUndefined();
    expect(step.state.attackCooldownRemainingSeconds ?? 0).toBe(0);
    at = step.at;
    state = step.state;
    for (let tick = 0; tick < 20 && state.stateKey !== "abort-rest"; tick++) {
      step = stepBehaviour(BIRD, object, world, 0.1, blocked, at, state);
      expect(step.state.stateKey).not.toBe("align");
      at = step.at;
      state = step.state;
    }
    expect(state.stateKey).toBe("abort-rest");
    expect(supportedLanding(object, world, at)).toBe(true);
    let approached = false;
    for (let tick = 0; tick < 40 && state.stateKey !== "tell"; tick++) {
      step = stepBehaviour(BIRD, object, world, 0.1, bird, at, state);
      expect(step.state.stateKey).not.toBe("align");
      approached ||= step.state.stateKey === "approach";
      at = step.at;
      state = step.state;
    }
    expect(approached).toBe(true);
    expect(state.stateKey).toBe("tell");
    expect(state.elapsed).toBeLessThan(0.1);
    expect(state.activeAttack?.phase).toBe("tell");
  },
);

function gapProfile(distance: number): BehaviourPlan {
  return {
    ...plan,
    initial: "check",
    states: {
      check: {
        animation: "pose",
        motion: { kind: "wait" },
        transitions: [
          { to: "close", when: [{ comparison: "below", distance, kind: "horizontal-gap" }] },
          { to: "far", when: [{ comparison: "at-least", distance, kind: "horizontal-gap" }] },
        ],
      },
      close: { animation: "pose", motion: { kind: "wait" }, transitions: [] },
      far: { animation: "pose", motion: { kind: "wait" }, transitions: [] },
    },
  };
}

describe("physical horizontal gap", () => {
  it("resolves the authored gap once and rejects nonfinite distance", () => {
    const resolved = layoutBehaviour(12, gapProfile(2.5));
    expect(resolved.states.check!.transitions[0]!.when).toEqual([
      { comparison: "below", distance: 30, kind: "horizontal-gap" },
    ]);
    expect(() => layoutBehaviour(12, gapProfile(NaN))).toThrow("Invalid horizontal gap");
  });

  it.each([
    {
      birdX: 140,
      distance: 30,
      expected: "far",
      facing: 1,
      name: "exact opaque threshold",
      seconds: 0,
      silhouette: true,
    },
    {
      birdX: 140,
      distance: 30,
      expected: "close",
      facing: -1,
      name: "mirrored asymmetric body",
      seconds: 0,
      silhouette: true,
    },
    {
      birdX: 140,
      distance: 30,
      expected: "close",
      facing: 1,
      name: "current wider animation frame",
      seconds: 0.11,
      silhouette: true,
    },
    {
      birdX: 60,
      distance: 18,
      expected: "far",
      facing: 1,
      name: "target on the left",
      seconds: 0,
      silhouette: true,
    },
    {
      birdX: 105,
      distance: 1,
      expected: "close",
      facing: 1,
      name: "overlapping horizontal projections",
      seconds: 0,
      silhouette: true,
    },
    {
      birdX: 140,
      distance: 30,
      expected: "far",
      facing: 1,
      name: "resolved nonsilhouette contact box",
      seconds: 0,
      silhouette: false,
    },
  ] as const)(
    "compares $name without transparent frame or vertical padding",
    ({ birdX, distance, expected, facing, seconds, silhouette }) => {
      const object = {
        ...actor(gapProfile(distance)),
        ...(silhouette
          ? {
              contact: {
                frame: { height: 20, width: 20 },
                frames: { narrow: [[1, 2, 10]], wide: [[1, 1, 19]] },
                tags: {
                  pose: {
                    frames: [
                      { frame: "narrow", seconds: 0.1 },
                      { frame: "wide", seconds: 0.1 },
                    ],
                    once: false,
                  },
                },
              } as const,
            }
          : { hitbox: { height: 10, width: 8, x: 2, y: 5 } }),
      };
      const bird = { ...target(0), x: birdX };
      const state = {
        ...initial(object, bird),
        animationSeconds: seconds,
        facing,
        pendingEntry: false,
      };
      const result = stepBehaviour(BIRD, object, geometry(), 0.001, bird, object.origin, state);
      expect(result.state.stateKey).toBe(expected);
    },
  );
});

it("resolves bounded varied support selection distances without scaling its attempt count", () => {
  const selection = {
    clearance: 3,
    distance: 40,
    kind: "varied" as const,
    maxAttempts: 4,
    minDistance: 10,
  };
  const profile = (policy = selection): BehaviourPlan => ({
    ...plan,
    states: {
      ...plan.states,
      relocate: {
        animation: null,
        motion: { kind: "fly", selection: policy, speed: 20, to: "support" },
        transitions: [],
      },
    },
  });
  expect(layoutBehaviour(12, profile()).states.relocate!.motion).toEqual({
    kind: "fly",
    selection: { ...selection, clearance: 36, distance: 480, minDistance: 120 },
    speed: 240,
    to: "support",
  });
  for (const invalid of [
    { distance: 0 },
    { minDistance: 41 },
    { clearance: 0 },
    { maxAttempts: 1.5 },
    { distance: Infinity },
  ]) {
    expect(() => layoutBehaviour(12, profile({ ...selection, ...invalid }))).toThrow(
      "Invalid supported flight selection",
    );
  }
});

describe("varied supported flight destination", () => {
  const motion = {
    kind: "fly",
    selection: { clearance: 40, distance: 400, kind: "varied", maxAttempts: 8, minDistance: 100 },
    speed: 200,
    to: "support",
  } as const;
  const floor = { height: 100, width: 1000, x: 0, y: 500 };
  const world = (): BehaviourWorld => ({
    ...geometry([floor]),
    decisions: namedStreams(17, "fixture:0"),
  });
  it("physically ascends, crosses and lands before the graph can complete the selected relocation", () => {
    const profile: BehaviourPlan = {
      ...plan,
      initial: "relocate",
      states: {
        ...plan.states,
        done: { animation: null, motion: { kind: "wait", support: "required" }, transitions: [] },
        relocate: {
          animation: null,
          motion,
          transitions: [{ to: "done", when: [{ kind: "arrived", tolerance: 0.01 }] }],
        },
      },
    };
    const object = actor(profile),
      bird = target(),
      physical = world();
    let at = object.origin,
      state: BehaviourState = initial(object, bird),
      crossed = false;
    let chosen: { x: number; y: number } | undefined;
    for (let tick = 0; tick < 100 && state.stateKey !== "done"; tick++) {
      const step = stepBehaviour(BIRD, object, physical, 0.1, bird, at, state);
      chosen ??= step.state.flightSelection?.target;
      if (step.state.flightSelection) {
        expect(step.state.flightSelection.target).toEqual(chosen);
      }
      for (const leg of step.segments) {
        if (leg.from.x !== leg.to.x) {
          crossed = true;
          expect(leg.from.y).toBeLessThanOrEqual(
            object.origin.y - motion.selection.clearance + 1e-6,
          );
          expect(leg.to.y).toBe(leg.from.y);
        }
      }
      if (tick === 0) {
        expect(step.at.x).toBe(object.origin.x);
        expect(step.at.y).toBeLessThan(object.origin.y);
        expect(step.state.stateKey).toBe("relocate");
      }
      at = step.at;
      state = step.state;
    }
    expect(crossed).toBe(true);
    expect(state.stateKey).toBe("done");
    expect(at).toEqual(chosen);
    expect(supportedLanding(object, physical, at)).toBe(true);
    expect(state.flightDecision).toBe(1);
  });
  it("allows only explicit uncommitted failed-selection fallback and then physically lands", () => {
    const profile: BehaviourPlan = {
      ...plan,
      initial: "relocate",
      states: {
        ...plan.states,
        done: { animation: null, motion: { kind: "wait", support: "required" }, transitions: [] },
        fallback: {
          animation: null,
          motion: { kind: "fly", speed: 200, to: "support" },
          transitions: [{ to: "done", when: [{ kind: "arrived", tolerance: 0.01 }] }],
        },
        relocate: {
          animation: null,
          motion,
          transitions: [
            { to: "tell", when: [{ kind: "elapsed", seconds: 0 }] },
            { to: "done", when: [{ kind: "elapsed", seconds: 0 }] },
            { to: "fallback", when: [{ kind: "alignment-blocked" }] },
          ],
        },
      },
    };
    const object = actor(profile),
      bird = target(),
      physical = { ...world(), solids: [floor, { height: 20, width: 1000, x: 0, y: 350 }] };
    let at = { ...object.origin, y: 400 },
      state: BehaviourState = initial(object, bird);
    let step = stepBehaviour(BIRD, object, physical, 0.1, bird, at, state);
    expect(step.state.stateKey).toBe("fallback");
    expect(step.state.activeAttack).toBeUndefined();
    expect(step.at.y).toBeGreaterThan(at.y);
    expect(supportedLanding(object, physical, step.at)).toBe(false);
    at = step.at;
    state = step.state;
    for (let tick = 0; tick < 10 && state.stateKey !== "done"; tick++) {
      step = stepBehaviour(BIRD, object, physical, 0.1, bird, at, state);
      at = step.at;
      state = step.state;
    }
    expect(state.stateKey).toBe("done");
    expect(supportedLanding(object, physical, at)).toBe(true);
    expect(state.attackCooldownRemainingSeconds ?? 0).toBe(0);
  });
  it("keeps an unavailable nearest-support fallback pending instead of reporting a landing", () => {
    const profile: BehaviourPlan = {
      ...plan,
      initial: "relocate",
      states: {
        ...plan.states,
        done: { animation: null, motion: { kind: "wait" }, transitions: [] },
        fallback: {
          animation: null,
          motion: { kind: "fly", speed: 200, to: "support" },
          transitions: [{ to: "done", when: [{ kind: "arrived", tolerance: 0.01 }] }],
        },
        relocate: {
          animation: null,
          motion,
          transitions: [{ to: "fallback", when: [{ kind: "alignment-blocked" }] }],
        },
      },
    };
    const object = actor(profile),
      bird = target(),
      known = world();
    const physical = { ...known, solids: [] };
    const at = { ...object.origin, y: 400 };
    let state: BehaviourState = initial(object, bird);
    for (let tick = 0; tick < 5; tick++) {
      const step = stepBehaviour(BIRD, object, physical, 0.1, bird, at, state);
      expect(step.at).toEqual(at);
      expect(step.state.stateKey).toBe("fallback");
      expect(step.state.landing?.status).toBe("pending");
      expect(step.actions).toEqual([]);
      state = step.state;
    }
  });
  it.each(["committed", "nearest"] as const)(
    "preserves protected %s support flight instead of evaluating an early fallback",
    (kind) => {
      const committed = kind === "committed";
      const chosenMotion = committed
        ? motion
        : ({ kind: "fly", speed: 200, to: "support" } as const);
      const attack = committed ? { id: "burst", phase: "committed" as const } : undefined;
      const profile: BehaviourPlan = {
        ...plan,
        initial: "relocate",
        states: {
          ...plan.states,
          done: { animation: null, motion: { kind: "wait" }, transitions: [] },
          fallback: {
            animation: null,
            ...(attack && { attack }),
            motion: { kind: "fly", speed: 200, to: "support" },
            transitions: [],
          },
          relocate: {
            animation: null,
            ...(attack && { attack }),
            motion: chosenMotion,
            transitions: [{ to: "fallback", when: [{ kind: "alignment-blocked" }] }],
          },
        },
      };
      const object = actor(profile),
        bird = target(),
        physical = { ...world(), solids: [floor, { height: 20, width: 1000, x: 0, y: 350 }] };
      const start = {
        ...initial(object, bird),
        ...(attack && { activeAttack: attack, pendingEntry: false }),
      };
      const step = stepBehaviour(
        BIRD,
        object,
        physical,
        0.1,
        bird,
        { ...object.origin, y: 400 },
        start,
      );
      expect(step.state.stateKey).toBe("relocate");
      if (committed) {
        expect(step.state.activeAttack).toEqual(attack);
      } else {
        expect(step.at.y).toBeGreaterThan(400);
      }
    },
  );
  it("replays object-local choices and flies above the same floor to a different landing point", () => {
    const object = actor(),
      physical = world();
    const first = selectSupportedFlight(physical, undefined, object, motion, 1, 0, object.origin);
    expect(first).toEqual(
      selectSupportedFlight(physical, undefined, object, motion, 1, 0, object.origin),
    );
    expect(first.state.status).toBe("moving");
    expect(Math.abs(first.state.target!.x - object.origin.x)).toBeGreaterThanOrEqual(
      motion.selection.minDistance,
    );
    expect(first.points).toHaveLength(3);
    expect(first.points![0]!.x).toBe(object.origin.x);
    expect(first.points![0]!.y).toBeLessThan(object.origin.y);
    expect(first.points![1]!.y).toBe(first.points![0]!.y);
    expect(supportedLanding(object, physical, first.points![2]!)).toBe(true);
    const moving = selectSupportedFlight(
      physical,
      undefined,
      object,
      motion,
      1,
      first.decision,
      first.points![0]!,
      first.state,
    );
    expect(moving.decision).toBe(first.decision);
    expect(moving.state.target).toEqual(first.state.target);
    const arrived = selectSupportedFlight(
      physical,
      undefined,
      object,
      motion,
      1,
      moving.decision,
      first.state.target!,
      moving.state,
    );
    expect(arrived.state.status).toBe("supported");
    expect(
      selectSupportedFlight(
        physical,
        undefined,
        object,
        motion,
        1,
        arrived.decision,
        first.state.target!,
      ).state.target,
    ).not.toEqual(first.state.target);
  });
  it("retains a blocked decision until actual geometry changes instead of rerolling each tick", () => {
    const object = actor(),
      open = world(),
      roof = { height: 10, width: 1000, x: 0, y: 450 };
    const blocked = { ...open, solids: [floor, roof] };
    const first = selectSupportedFlight(blocked, undefined, object, motion, 1, 0, object.origin);
    expect(first.state.status).toBe("pending");
    expect(first.state.target).toBeUndefined();
    const repeat = selectSupportedFlight(
      blocked,
      undefined,
      object,
      motion,
      1,
      first.decision,
      object.origin,
      first.state,
    );
    expect(repeat.decision).toBe(first.decision);
    expect(repeat.state).toBe(first.state);
    const repaired = selectSupportedFlight(
      open,
      undefined,
      object,
      motion,
      1,
      repeat.decision,
      object.origin,
      repeat.state,
    );
    expect(repaired.state.status).toBe("moving");
    expect(repaired.decision).toBe(repeat.decision + 1);
  });
  it("rejects lethal landing surfaces and revalidates a selected target before every physical leg", () => {
    const object = actor(),
      physical = world();
    const first = selectSupportedFlight(physical, undefined, object, motion, 1, 0, object.origin);
    const red = {
      ...physical,
      hazards: [{ owner: { ...object }, rect: { height: 20, width: 1000, x: 0, y: 480 } }],
    };
    const invalid = selectSupportedFlight(
      red,
      undefined,
      object,
      motion,
      1,
      first.decision,
      object.origin,
      first.state,
    );
    expect(invalid.state.status).toBe("pending");
    expect(invalid.points).toBeUndefined();
    expect(
      selectSupportedFlight(red, undefined, object, motion, 1, 0, object.origin).state.status,
    ).toBe("pending");
  });
});

it("takes support contact as the arrival of a supported wait inside a negated condition", () => {
  const perched: BehaviourPlan = {
    ...plan,
    initial: "perch",
    states: {
      ...plan.states,
      away: { animation: null, motion: { kind: "wait" }, transitions: [] },
      perch: {
        animation: null,
        motion: { kind: "wait", support: "required" },
        transitions: [
          { to: "away", when: [{ condition: { kind: "arrived", tolerance: 0.1 }, kind: "not" }] },
        ],
      },
    },
  };
  const object = actor(perched),
    bird = target(0);
  const ground: Rect = { height: 50, width: 1000, x: 0, y: object.origin.y + object.height };
  let state: BehaviourState = {
    ...startBehaviour(BIRD, object, bird),
    landing: { speed: 100, status: "supported" },
  };
  for (let tick = 0; tick < 5; tick++) {
    ({ state } = stepBehaviour(BIRD, object, geometry([ground]), 0.1, bird, object.origin, state));
  }
  expect(state.stateKey).toBe("perch");
});

describe("overhead pace", () => {
  const pace = { distance: 40, pauseSeconds: { max: 1, min: 1 }, speed: 20 };
  const paced = (screen?: { margin: number; width: number }): BehaviourPlan => ({
    ...plan,
    pursuit: { ...plan.pursuit!, pace, ...(screen && { screen }) },
  });
  const bird = { ...target(0), facing: 1 as const };
  const goal = overheadFlightGoal(BIRD, { ahead: 20, clearance: 10 }, 1, bird, actor());
  // Steps from the goal with the attack cooling down for 3 s, until the tell or `ticks` run out.
  function wait(profile: BehaviourPlan, solids: readonly Rect[], ticks: number, from = goal) {
    const object = actor(profile);
    let at = from;
    let state: BehaviourState = { ...initial(object, bird), attackCooldownRemainingSeconds: 3 };
    const path = [at];
    for (let tick = 0; tick < ticks && state.stateKey === "approach"; tick++) {
      ({ at, state } = stepBehaviour(BIRD, object, geometry(solids), 0.1, bird, at, state));
      path.push(at);
    }
    return { at, object, path, state };
  }

  it("paces the plan's distance about the goal until the attack is ready, then tells there", () => {
    const { at, object, path, state } = wait(paced(), [], 40);
    const waiting = path.slice(0, 31);
    const offsets = waiting.map(({ x }) => x - goal.x);
    expect(waiting.every(({ y }) => y === goal.y)).toBe(true);
    expect(Math.max(...offsets)).toBeCloseTo(pace.distance / 2);
    expect(Math.min(...offsets)).toBeCloseTo(-pace.distance / 2);
    for (const [index, { x }] of waiting.entries()) {
      if (index > 0) {
        expect(Math.abs(x - waiting[index - 1]!.x)).toBeCloseTo(pace.speed * 0.1);
      }
    }
    expect(state.stateKey).toBe("tell");
    expect(state.flightApproachDirection).toBe(1);
    expect(at.x).toBeCloseTo(goal.x);
    expect(path.length).toBeLessThanOrEqual(34);
    expect(stepBehaviour(BIRD, object, geometry(), 0.1, bird, at, state).at).toEqual(at);
  });

  it("flies to the goal at the approach speed before a pace starts", () => {
    const from = { x: goal.x + 15, y: goal.y };
    expect(wait(paced(), [], 1, from).at.x).toBeCloseTo(from.x - 10);
  });

  it("drops the pace heading on entering another state", () => {
    const profile = paced();
    const leaving: BehaviourPlan = {
      ...profile,
      states: {
        ...profile.states,
        approach: {
          ...profile.states.approach!,
          transitions: [{ to: "hold", when: [{ kind: "elapsed", seconds: 0.5 }] }],
        },
        hold: { animation: null, motion: { kind: "wait" }, transitions: [] },
      },
    };
    const before = wait(leaving, [], 3).state;
    expect([before.stateKey, before.flightPace]).toEqual(["approach", expect.any(Object)]);
    const { state } = wait(leaving, [], 10);
    expect(state.stateKey).toBe("hold");
    expect(state.flightPace).toBeUndefined();
  });

  it("holds the hover without a pace in the plan", () => {
    const { path } = wait(plan, [], 20);
    expect(path.every(({ x, y }) => x === goal.x && y === goal.y)).toBe(true);
  });

  it.each([
    ["Chibi's screen", { margin: 0, width: 60 }, []],
    ["a wall", undefined, [{ height: 600, width: 50, x: goal.x + 28, y: 0 }]],
  ] as const)("turns at the goal on the side closed by %s", (_, screen, solids) => {
    const xs = wait(paced(screen), solids, 25).path.map(({ x }) => x);
    expect(Math.max(...xs)).toBeCloseTo(goal.x);
    expect(Math.min(...xs)).toBeCloseTo(goal.x - pace.distance / 2);
    for (const [index, x] of xs.entries()) {
      if (index > 0) {
        expect(Math.abs(x - xs[index - 1]!)).toBeCloseTo(pace.speed * 0.1);
      }
    }
  });
});
