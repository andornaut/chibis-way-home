import { describe, expect, it } from "vitest";

import { namedStreams } from "../../ai/randomStreams.ts";
import { BIRD } from "../../data/bird.ts";
import { TILE } from "../../data/screen.ts";
import type { Rect } from "../../data/types/index.ts";
import { stepBehaviour } from "../../testing/behaviourStep.ts";
import { CATALOGUE, HITBOXES, TILESETS } from "../../testing/walkSuite.ts";
import { startBird } from "../bird/bird.ts";
import { objectLayout } from "../stage/tiles.ts";
import { startBehaviour } from "./behaviour.ts";
import { selectSupportedFlight } from "./behaviourFlightSelection.ts";
import type { BehaviourWorld } from "./behaviourReach.ts";
import type { BehaviourState } from "./behaviourState.ts";
import { avoidsLanding } from "./landingKeepAway.ts";

const DT = 1 / 120;
const PEBBLE = objectLayout(
  TILE,
  CATALOGUE,
  HITBOXES,
  TILESETS["tiles-street"],
  {},
  { character: "pigeon-antagonist", col: 10, row: 14 },
);
// The only support is narrower than the keep-away around Chibi, who stands on its middle, so a
// relocation finds no landing.
const floor: Rect = { height: 360, width: 5 * TILE, x: 600, y: 720 };
// A slab narrower than Pebble over Chibi hides him and offers no landing.
const cover: Rect = { height: TILE, width: 3 * TILE, x: 612, y: 720 - 5 * TILE };
const bird = { ...startBird(BIRD, { x: 618, y: floor.y }), x: 606, y: floor.y - BIRD.height };
const at = { x: 606, y: floor.y - PEBBLE.height - 10 * TILE };

function world(solids: readonly Rect[]): BehaviourWorld {
  return {
    decisions: namedStreams(1, "relocation:0"),
    solids,
    targetedAttackWindow: "allowed",
    traversalFrame: {
      bounds: { height: 1080, width: 1440, x: 0, y: 0 },
      dtSeconds: DT,
      platforms: [],
      timeSeconds: 0,
    },
    view: { height: 720, width: 1440, x: 0, y: 360 },
  };
}

function relocating(phase: "engaged" | "escaped"): BehaviourState {
  return {
    ...startBehaviour(BIRD, PEBBLE, bird),
    anchor: at,
    elapsed: 0,
    flightApproachDirection: 1,
    pendingEntry: true,
    pursuit: { phase, settled: false, unreachableSeconds: 0 },
    stateKey: "relocate",
  };
}

const after = (solids: readonly Rect[], phase: "engaged" | "escaped") =>
  stepBehaviour(BIRD, PEBBLE, world(solids), DT, bird, at, relocating(phase)).state.stateKey;

it("returns an engaged Pebble with Chibi in sight to pursuit when no landing is chosen", () => {
  expect(after([floor], "engaged")).toBe("pursuit");
});

it("sends Pebble to the nearest landing outside the keep-away once the chase has ended", () => {
  expect(after([floor], "escaped")).toBe("return-high");
});

// Steps Pebble from a failed relocation for `seconds`; Chibi stands still, or at `moved` from
// the tick `after`.
function follow(
  solids: readonly Rect[],
  from: typeof at,
  seconds: number,
  phase: "engaged" | "escaped" = "engaged",
  moved = bird,
  after = 1,
) {
  const geometry = world(solids);
  let state = relocating(phase),
    position = from;
  const path = [{ at: position, key: state.stateKey }];
  for (let tick = 0; tick < seconds / DT; tick++) {
    ({ at: position, state } = stepBehaviour(
      BIRD,
      PEBBLE,
      {
        ...geometry,
        traversalFrame: { ...geometry.traversalFrame!, timeSeconds: tick * DT },
      },
      DT,
      tick < after ? bird : moved,
      position,
      state,
    ));
    path.push({ at: position, key: state.stateKey });
  }
  return path;
}
// A second support too near for a relocation's distance band.
const ledge: Rect = { height: TILE, width: 4 * TILE, x: 600 - 9 * TILE, y: floor.y };

it("sends Pebble to the nearest landing outside the keep-away while Chibi is out of sight", () => {
  expect(after([floor, cover, ledge], "engaged")).toBe("return-high");
});

const keepAway = PEBBLE.behaviour!.landingKeepAway!;
const centreGap = ({ x }: typeof at) => Math.abs(x + PEBBLE.width / 2 - bird.x - BIRD.width / 2);

it("lands a failed relocation's fallback outside the keep-away around a hidden Chibi", () => {
  const path = follow([floor, cover, ledge], at, 6);
  const landed = path.find(({ key }) => key === "rest");
  expect(landed).toBeDefined();
  expect(landed!.at.y + PEBBLE.height).toBeCloseTo(floor.y);
  expect(centreGap(landed!.at)).toBeGreaterThanOrEqual(keepAway);
});

it("does not count contact inside the keep-away as the fallback's landing", () => {
  const beside = { x: floor.x - 20, y: floor.y - PEBBLE.height };
  expect(centreGap(beside)).toBeLessThan(keepAway);
  const landed = follow([floor, ledge], beside, 6, "escaped").find(({ key }) => key === "rest");
  expect(landed).toBeDefined();
  expect(centreGap(landed!.at)).toBeGreaterThanOrEqual(keepAway);
});

it("keeps the fallback's landing when Chibi moves onto it after the decision", () => {
  const moved = { ...bird, x: ledge.x + (ledge.width - BIRD.width) / 2 };
  const path = follow([floor, cover, ledge], at, 6, "escaped", moved);
  const landed = path.find(({ key }) => key === "rest");
  expect(landed).toBeDefined();
  expect(landed!.at.x).toBeGreaterThanOrEqual(ledge.x - PEBBLE.width);
  expect(landed!.at.x).toBeLessThanOrEqual(ledge.x + ledge.width);
});

it("paces Pebble away from Chibi after an ended chase until a clear landing opens", () => {
  const leaves = Math.round(5 / DT);
  const gone = { ...bird, x: bird.x + 20 * TILE };
  const path = follow([floor], at, 9, "escaped", gone, leaves);
  const waiting = path.slice(1, leaves);
  expect(waiting.every(({ key }) => key === "return-high")).toBe(true);
  expect(waiting.every((entry) => entry.at.y === at.y)).toBe(true);
  expect(waiting.every((entry) => centreGap(entry.at) >= centreGap(at))).toBe(true);
  const moves = (span: typeof path) => {
    const xs = span.map((entry) => entry.at.x);
    return Math.max(...xs) - Math.min(...xs) >= TILE;
  };
  // He moves a tile in every second of the wait, out and back.
  const second = Math.round(1 / DT);
  expect(
    waiting.slice(0, -second).every((_, tick) => moves(waiting.slice(tick, tick + second + 1))),
  ).toBe(true);
  const landed = path.findIndex(({ key }) => key === "rest");
  expect(landed).toBeGreaterThan(leaves);
  expect(path[landed]!.at.y + PEBBLE.height).toBeCloseTo(floor.y);
});

// The only landing lies within 4 tiles of Chibi across, at another height than his feet.
const narrow: Rect = { ...floor, width: 7 * TILE };
const block = (x: number, width: number): Rect => ({
  height: TILE,
  width,
  x,
  y: floor.y - TILE,
});
const offHeight = [
  ["under a jumping Chibi", [floor], { ...bird, y: bird.y - 6 * TILE }],
  ["one tile above him", [floor, block(floor.x + 3 * TILE, PEBBLE.width)], bird],
  ["one tile below him", [narrow, block(floor.x, 3 * TILE)], { ...bird, y: bird.y - TILE }],
] as const;
// A relocation chooses only landings 15 tiles or more from Pebble.
const far = { x: at.x - 20 * TILE, y: at.y };

it.each(offHeight)("offers a relocation no landing %s", (_, solids, chibi) => {
  const path = follow(solids, far, 4, "escaped", chibi, 0);
  expect(path.slice(1).map(({ key }) => key)).toEqual(path.slice(1).map(() => "return-high"));
});

it.each(offHeight)("offers a relocation's fallback no landing %s", (_, solids, chibi) => {
  const returning = { ...relocating("engaged"), stateKey: "return-high" };
  const step = stepBehaviour(BIRD, PEBBLE, world(solids), DT, chibi, at, returning);
  expect(step.state.stateKey).toBe("pursuit");
});

it("offers the fallback no landing beside the one-way ledge under a jumping Chibi", () => {
  const ledge: Rect = { height: TILE, width: 30, x: floor.x, y: floor.y };
  const beside: Rect = { ...floor, width: PEBBLE.width, x: floor.x + 32 };
  const base = world([beside]);
  const platform = { collision: "ledge", owner: { ...PEBBLE } } as const;
  const chibi = { ...bird, y: bird.y - 6 * TILE };
  const step = (ledges: readonly Rect[]) =>
    stepBehaviour(
      BIRD,
      PEBBLE,
      {
        ...base,
        platforms: ledges.map((rect) => ({ ...platform, rect })),
        traversalFrame: {
          ...base.traversalFrame!,
          platforms: ledges.map((rect) => ({ ...platform, after: rect, before: rect })),
        },
      },
      DT,
      chibi,
      at,
      { ...relocating("engaged"), stateKey: "return-high" },
    ).state.stateKey;
  expect(step([])).toBe("return-high");
  expect(step([ledge])).toBe("pursuit");
});

// The first tick of a 4 s window, more than 2 tiles from Chibi throughout, in which Pebble
// moves less than the idle watchdog's movement across; -1 when there is none.
const WINDOW = Math.round(4 / DT);
function stalled(path: readonly { readonly at: typeof at }[]): number {
  const idle = PEBBLE.behaviour!.idleWatchdog!;
  return path.findIndex((_, start) => {
    const span = path.slice(start, start + WINDOW + 1);
    if (span.length <= WINDOW || span.some((entry) => centreGap(entry.at) <= 2 * TILE)) {
      return false;
    }
    const xs = span.map((entry) => entry.at.x);
    return Math.max(...xs) - Math.min(...xs) < idle.minMovement;
  });
}
const airborne = (path: readonly { readonly at: typeof at }[]) =>
  path.every(({ at: { y } }) => y + PEBBLE.height < floor.y - TILE);

it("keeps Pebble overhead and pacing when a hidden Chibi leaves no landing", () => {
  const path = follow([floor, cover], at, 12);
  expect(airborne(path)).toBe(true);
  expect(stalled(path)).toBe(-1);
  expect(path.filter((entry) => centreGap(entry.at) > 2 * TILE).length).toBeGreaterThan(WINDOW);
});

it("drops the landings inside the keep-away around Chibi from a relocation's choices", () => {
  const wide: Rect = { height: 360, width: 1440, x: 0, y: 720 };
  const motion = PEBBLE.behaviour!.states.relocate!.motion;
  if (motion.kind !== "fly" || motion.to !== "support" || !motion.selection) {
    throw new Error("Expected Pebble's relocation selection");
  }
  const entry = { x: 240, y: wide.y - PEBBLE.height };
  // The screen's edge puts one candidate landing exactly on Chibi.
  const onChibi = 960;
  const avoid = {
    centre: onChibi + PEBBLE.width / 2,
    distance: keepAway,
    feet: wide.y,
  };
  const chosen = (keepAway?: typeof avoid) =>
    Array.from(
      { length: 16 },
      (_, decision) =>
        selectSupportedFlight(
          world([wide]),
          { high: onChibi, low: 0 },
          PEBBLE,
          motion,
          1,
          decision,
          entry,
          undefined,
          keepAway,
        ).state.target,
    ).filter((target) => target !== undefined);
  const near = (targets: ReturnType<typeof chosen>) =>
    targets.filter((target) => avoidsLanding(avoid, PEBBLE, target));
  expect(near(chosen()).length).toBeGreaterThan(0);
  expect(chosen(avoid).length).toBeGreaterThan(0);
  expect(near(chosen(avoid))).toEqual([]);
});

// Steps Pebble from `start` for `seconds` beside a still Chibi, or one at `moved` from `after`.
function abandon(
  start: Partial<BehaviourState>,
  solids: readonly Rect[],
  seconds: number,
  from = at,
  moved = bird,
  after = Infinity,
) {
  const geometry = world(solids);
  let state: BehaviourState = { ...relocating("engaged"), ...start },
    position = from;
  const path: { at: typeof at; key: string }[] = [];
  for (let tick = 0; tick < seconds / DT; tick++) {
    ({ at: position, state } = stepBehaviour(
      BIRD,
      PEBBLE,
      { ...geometry, traversalFrame: { ...geometry.traversalFrame!, timeSeconds: tick * DT } },
      DT,
      tick < after ? bird : moved,
      position,
      state,
    ));
    path.push({ at: position, key: state.stateKey });
  }
  return path;
}
const touches = ({ x, y }: typeof at) =>
  x < bird.x + BIRD.width &&
  x + PEBBLE.width > bird.x &&
  y < bird.y + BIRD.height &&
  y + PEBBLE.height > bird.y;
const tell = (key: string, id: string): Partial<BehaviourState> => ({
  activeAttack: { id, phase: "tell" },
  pendingEntry: false,
  stateKey: key,
});
// A post narrower than Pebble in his overhead goal: it blocks the goal and offers no landing.
const post: Rect = { height: 5 * TILE, width: 2 * TILE, x: 700, y: 540 };
const beside = { x: at.x - 6 * TILE, y: at.y };
const ended = { phase: "escaped", settled: false, unreachableSeconds: 0 } as const;

describe("an abandoned approach or tell", () => {
  it.each([
    [
      "a timed-out tell",
      "return-high",
      { ...tell("prepare-drop", "drop-burst"), elapsed: 1 },
      cover,
      at,
    ],
    ["a blocked overhead goal", "return-high", { stateKey: "pursuit" }, post, at],
    ["a tell with a blocked goal", "return-high", tell("prepare-drop", "drop-burst"), post, at],
    [
      "a tell whose chase ended",
      "return-high",
      { ...tell("prepare-swoop-left", "swoop"), pursuit: ended },
      cover,
      at,
    ],
  ] as const)("after %s lands clear of a still Chibi", (_, landing, start, obstacle, from) => {
    const path = abandon(start, [floor, obstacle, ledge], 8, from);
    expect(path[0]!.key).toBe(landing);
    const rest = path.findIndex(({ key }) => key === "rest");
    expect(rest).toBeGreaterThan(0);
    expect(centreGap(path[rest]!.at)).toBeGreaterThanOrEqual(keepAway);
    expect(path.slice(0, rest + 1).some((entry) => touches(entry.at))).toBe(false);
  });

  it("goes on with the chase after a timed-out tell when no landing is clear", () => {
    const start = { ...tell("prepare-drop", "drop-burst"), elapsed: 1 };
    const path = abandon(start, [floor, cover], 12);
    expect(path[0]!.key).toBe("pursuit");
    expect(path.some((entry) => touches(entry.at))).toBe(false);
    expect(airborne(path)).toBe(true);
    expect(stalled(path)).toBe(-1);
  });

  // Engaged, with the goal blocked and no landing clear, he paces more than 2 tiles from Chibi.
  it.each([
    ["lands once a landing clear of Chibi opens", post, 20 * TILE, "rest"],
    // The post blocks the goal of a Chibi on the floor's left and not of one on its right.
    ["goes on with the chase once the goal opens", { ...post, x: 690 }, 30, "pursuit"],
  ] as const)("paces at a blocked goal with no landing and %s", (_, obstacle, shift, next) => {
    const leaves = Math.round(5 / DT);
    const moved = { ...bird, x: bird.x + shift };
    const path = abandon({ stateKey: "pursuit" }, [floor, obstacle], 8, beside, moved, leaves);
    const waiting = path.slice(0, leaves);
    expect(waiting.every(({ key }) => key === "return-high")).toBe(true);
    expect(waiting.every((entry) => centreGap(entry.at) > 2 * TILE)).toBe(true);
    expect(airborne(waiting)).toBe(true);
    expect(stalled(waiting)).toBe(-1);
    const after = path.slice(leaves).findIndex(({ key }) => key !== "return-high");
    expect(path[leaves + after]!.key).toBe(next);
    if (next === "pursuit") {
      expect(after).toBe(0);
    }
  });
});

describe("a landing outside a committed attack", () => {
  const low = (entry: { readonly at: typeof at }) =>
    centreGap(entry.at) < keepAway && entry.at.y + PEBBLE.height > floor.y - keepAway;

  it.each(["land-perch", "wander-land"])("from %s lands clear of a still Chibi", (key) => {
    const path = abandon({ stateKey: key }, [floor, ledge], 4);
    const landed = path.findIndex((entry) => entry.key !== key);
    expect(landed).toBeGreaterThan(0);
    expect(path[landed]!.at.y + PEBBLE.height).toBeGreaterThan(floor.y - TILE);
    expect(centreGap(path[landed]!.at)).toBeGreaterThanOrEqual(keepAway);
    expect(path.slice(0, landed + 1).some(low)).toBe(false);
  });

  it.each(["land-perch", "wander-land"])("from %s paces in the air with no landing", (key) => {
    const path = abandon({ stateKey: key }, [floor], 9);
    expect(path.every((entry) => entry.key === key)).toBe(true);
    expect(airborne(path)).toBe(true);
    expect(stalled(path)).toBe(-1);
  });

  // Steps a wandering Pebble perched on `ground` at x 540. Chibi lies outside the view, so
  // Pebble does not notice him; he stands still, or at `moved` from the tick `after`.
  function wandering(ground: Rect, seconds: number, moved = bird, after = Infinity) {
    const perch = { x: 540, y: ground.y - PEBBLE.height };
    const wanderer = { ...PEBBLE, origin: perch };
    const geometry = { ...world([ground]), view: { height: 720, width: 1440, x: 3000, y: 360 } };
    let state = startBehaviour(BIRD, wanderer, bird),
      position = perch;
    const path = [{ at: position, key: state.stateKey }];
    for (let tick = 0; tick < seconds / DT; tick++) {
      ({ at: position, state } = stepBehaviour(
        BIRD,
        wanderer,
        { ...geometry, traversalFrame: { ...geometry.traversalFrame!, timeSeconds: tick * DT } },
        DT,
        tick < after ? bird : moved,
        position,
        state,
      ));
      path.push({ at: position, key: state.stateKey });
    }
    return path;
  }

  it("hops only to landings clear of a Chibi who stands beside an unaware Pebble", () => {
    const path = wandering({ ...floor, width: 30 * TILE, x: 400 }, 40);
    expect(
      path.filter(({ key }, tick) => key === "wander-hop" && path[tick - 1]!.key !== key),
    ).length.greaterThan(4);
    expect(path.some(low)).toBe(false);
  });

  it("stays perched while every hop lands near an unseen Chibi, and hops once he leaves", () => {
    // The perch is the ground's left end: every landing 2 to 4 tiles from it lies inside the
    // keep-away.
    const ground: Rect = { ...floor, width: 10 * TILE, x: 540 };
    const leaves = Math.round(20 / DT);
    const gone = { ...bird, x: bird.x + 40 * TILE };
    const path = wandering(ground, 25, gone, leaves);
    const waiting = path.slice(0, leaves + 1);
    expect(waiting.every((entry) => entry.at.x === ground.x)).toBe(true);
    expect(waiting.some(low)).toBe(false);
    expect(path.slice(leaves).some((entry) => Math.abs(entry.at.x - ground.x) >= TILE)).toBe(true);
  });

  it("recovers an idle Pebble only to landings clear of Chibi", () => {
    // A block in the overhead goal: Pebble abandons the approach and rests on it.
    const block: Rect = { height: 80, width: 80, x: 680, y: 530 };
    const path = abandon({ stateKey: "pursuit" }, [floor, block], 10);
    const resting = path.filter(({ key }) => key === "rest");
    expect(new Set(resting.map((entry) => entry.at.x)).size).toBeGreaterThan(1);
    expect(path.some(low)).toBe(false);
  });
});
