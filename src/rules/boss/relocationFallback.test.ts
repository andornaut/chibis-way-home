import { expect, it } from "vitest";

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
import { avoidsLanding } from "./flyLanding.ts";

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
  expect(after([floor], "escaped")).toBe("relocation-return");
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
  expect(after([floor, cover, ledge], "engaged")).toBe("relocation-return");
});

const fallback = PEBBLE.behaviour!.states["relocation-return"]!.motion;
if (fallback.kind !== "fly" || fallback.to !== "support" || fallback.keepAway === undefined) {
  throw new Error("Expected the relocation return's keep-away");
}
const keepAway = fallback.keepAway;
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

it("holds Pebble overhead after an ended chase until a landing outside the keep-away opens", () => {
  const leaves = Math.round(5 / DT);
  const gone = { ...bird, x: bird.x + 20 * TILE };
  const path = follow([floor], at, 9, "escaped", gone, leaves);
  const waiting = path.slice(1, leaves);
  expect(waiting.every(({ key }) => key === "relocation-return")).toBe(true);
  expect(waiting.every((entry) => entry.at.x === at.x && entry.at.y === at.y)).toBe(true);
  const landed = path.findIndex(({ key }) => key === "rest");
  expect(landed).toBeGreaterThan(leaves);
  expect(path[landed]!.at.y + PEBBLE.height).toBeCloseTo(floor.y);
});

it("keeps Pebble overhead and pacing when a hidden Chibi leaves no landing", () => {
  const path = follow([floor, cover], at, 12);
  const idle = PEBBLE.behaviour!.idleWatchdog!;
  expect(path.every(({ at: { y } }) => y + PEBBLE.height < floor.y - TILE)).toBe(true);
  const window = Math.round(4 / DT);
  const stalled = path.findIndex((_, start) => {
    const span = path.slice(start, start + window + 1);
    if (span.length <= window || span.some((entry) => centreGap(entry.at) <= 2 * TILE)) {
      return false;
    }
    const xs = span.map((entry) => entry.at.x);
    return Math.max(...xs) - Math.min(...xs) < idle.minMovement;
  });
  expect(stalled).toBe(-1);
  expect(path.filter((entry) => centreGap(entry.at) > 2 * TILE).length).toBeGreaterThan(window);
});

it("drops the landings inside the keep-away around Chibi from a relocation's choices", () => {
  const wide: Rect = { height: 360, width: 1440, x: 0, y: 720 };
  const motion = PEBBLE.behaviour!.states.relocate!.motion;
  if (motion.kind !== "fly" || motion.to !== "support" || !motion.selection?.keepAway) {
    throw new Error("Expected Pebble's relocation keep-away");
  }
  const entry = { x: 240, y: wide.y - PEBBLE.height };
  // The screen's edge puts one candidate landing exactly on Chibi.
  const onChibi = 960;
  const avoid = {
    centre: onChibi + PEBBLE.width / 2,
    distance: motion.selection.keepAway,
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
