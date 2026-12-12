import { expect, it } from "vitest";

import { STEP_SECONDS } from "../core/index.ts";
import { countrysideVerticalId } from "../data/chunks.ts";
import { TILE } from "../data/screen.ts";
import type { ZoneLayout } from "../data/types/index.ts";
import { SKILL_PROFILES } from "../progress/index.ts";
import {
  preparedZone,
  startZone,
  stepZone,
  type ZoneInput,
  type ZoneState,
} from "../rules/zone/index.ts";
import {
  requiredRouteObservation,
  requiredRouteTargetReached,
  type Surface,
  surfaceAt,
  zoneSurfaces,
} from "../sim/index.ts";
import { chunkLayout, ORDINARY } from "./encounterLayouts.ts";
import { REQUIRED_CHUNK_ROUTES } from "./requiredRoutes.ts";

const input = (move: ZoneInput["move"], jumpHeld = false): ZoneInput => ({
  jumpHeld,
  move,
  useHeld: false,
});

const hold = (bird: ZoneState["bird"], duration: number) =>
  bird.jumpHeld && !bird.grounded && bird.jumpHeldFor < duration;

function steer(x: number, goal: number): ZoneInput["move"] {
  return Math.abs(goal - x) <= 4 ? 0 : goal > x ? 1 : -1;
}

function lowCeilingShuttle(layout: ZoneLayout) {
  const shuttle = layout.areas[layout.start.area]!.objects.findIndex(
    ({ character }) => character === "city-shuttle",
  );
  let boarded = false;
  let departed = false;
  return ({ bird, objects }: ZoneState, support?: Surface) => {
    const onShuttle = support?.mover === shuttle;
    boarded ||= onShuttle;
    if (boarded) {
      // Ride until the raised far bank is in reach of a held jump.
      departed ||= onShuttle && bird.x >= 373;
      return departed
        ? input(1, onShuttle || hold(bird, ORDINARY.jumpRiseTime))
        : input(bird.x < objects[shuttle]!.x + 28 ? 1 : 0);
    }
    // Tap under the low ceiling and run up the last step to intercept the moving deck.
    const launch =
      support?.left === 0 ||
      support?.left === 4 * TILE ||
      (support?.left === 12 * TILE && bird.x >= 171);
    return input(1, !bird.jumpHeld && launch);
  };
}

function returnHigh() {
  let crossed = false;
  let nearLedge = false;
  let farLedge = false;
  let exitFloor = false;
  return ({ bird }: ZoneState, support?: Surface) => {
    crossed ||= bird.x >= 24 * TILE;
    if (!crossed) {
      return input(1, (bird.grounded && bird.x >= 162) || hold(bird, ORDINARY.jumpRiseTime));
    }

    const onNearLedge = support?.left === 32 * TILE && support.y === 74 * TILE;
    nearLedge ||= onNearLedge;
    farLedge ||= support?.left === 50 * TILE && support.y === 74 * TILE;
    exitFloor ||= farLedge && support?.left === 32 * TILE && support.y === 80 * TILE;
    // Brake near the exit so the bird lands on the required floor before clearing.
    if (farLedge && !exitFloor && bird.x >= 674) {
      return input(0);
    }
    if (!nearLedge) {
      return input(bird.x < 395 ? 1 : 0);
    }
    // Use the right edge of the near ledge to reach the far ledge above the floor hazard.
    const launch = onNearLedge && !bird.jumpHeld && bird.x >= 425;
    return input(1, launch || hold(bird, ORDINARY.jumpRiseTime));
  };
}

function transferGate(layout: ZoneLayout) {
  const area = layout.areas[layout.start.area]!;
  const ferries = area.objects.flatMap((object, index) =>
    object.character === "city-shuttle" ? [{ index, object }] : [],
  );
  const [first, second] = ferries;
  if (first === undefined || second === undefined) {
    throw new Error("Expected both transfer ferries");
  }
  const gate = area.objects.findIndex(({ character }) => character === "red-edge-left");
  let firstRide = false;
  let refuge = false;
  let crossing = false;
  let secondRide = false;
  return ({ bird, objects }: ZoneState, support?: Surface) => {
    const firstAt = objects[first.index]!;
    const secondAt = objects[second.index]!;
    firstRide ||= support?.mover === first.index;
    refuge ||= support?.left === 24 * TILE && support.mover === undefined;
    secondRide ||= support?.mover === second.index;
    if (secondRide) {
      // Leave the returning ferry for the exit while it is still within jumping distance.
      return input(1, support?.mover === second.index || hold(bird, ORDINARY.jumpRiseTime));
    }
    if (refuge) {
      if (bird.x < 25 * TILE && !crossing) {
        return input(1);
      }
      // Hold on the near refuge until the rising gate clears the crossing with margin.
      crossing ||= objects[gate]!.y + area.objects[gate]!.height <= bird.y - 3 * TILE;
      if (!crossing) {
        return input(0);
      }
      // Cross the refuge before launching a full jump toward the returning ferry.
      const board = bird.x >= 31 * TILE;
      if (!board) {
        return input(1);
      }
      return input(
        steer(bird.x, secondAt.x + (second.object.width - ORDINARY.width) / 2),
        (bird.grounded && !bird.jumpHeld) || hold(bird, ORDINARY.jumpRiseTime),
      );
    }
    if (firstRide) {
      // Ride to the end of the first track before jumping onto the refuge.
      const onFerry = support?.mover === first.index;
      const farEnd = first.object.origin.x + first.object.behaviour!.distance;
      return input(
        onFerry && firstAt.x < farEnd - 1e-6
          ? steer(bird.x, firstAt.x + (first.object.width - ORDINARY.width) / 2)
          : steer(bird.x, 25 * TILE),
        (onFerry && firstAt.x >= farEnd - 1e-6) || hold(bird, 8 * STEP_SECONDS),
      );
    }
    const goal = firstAt.x + (first.object.width - ORDINARY.width) / 2;
    return input(
      steer(bird.x, goal),
      (bird.grounded && !bird.jumpHeld) || hold(bird, 8 * STEP_SECONDS),
    );
  };
}

it.each([
  ["low-ceiling-shuttle", lowCeilingShuttle],
  ["return-high", returnHigh],
  ["transfer-gate", transferGate],
] as const)(
  "clears the ordinary Countryside %s route with every required target",
  (name, controller) => {
    const id = countrysideVerticalId(`compound-${name}`);
    const layout = chunkLayout("country-lanes", id);
    const choose = controller(layout);
    const maps = preparedZone(layout);
    const surfaces = zoneSurfaces(ORDINARY, layout);
    const targets = REQUIRED_CHUNK_ROUTES[id]!.map(({ at, xRange }) => ({
      at,
      interval: xRange && { max: xRange.max * TILE, min: xRange.min * TILE },
      surface: surfaceAt(TILE, surfaces, layout.start.area, at),
    }));
    const witnesses = new Map<number, number>();
    let zone = startZone(ORDINARY, layout, 1);
    let observation = requiredRouteObservation(ORDINARY, layout, surfaces, zone);
    for (let tick = 1; tick <= 600 && !zone.death && !zone.cleared && !zone.turnedBack; tick++) {
      zone = stepZone(
        maps,
        SKILL_PROFILES,
        ORDINARY,
        layout,
        STEP_SECONDS,
        choose(zone, observation?.support),
        zone,
      );
      observation = requiredRouteObservation(ORDINARY, layout, surfaces, zone);
      targets.forEach(({ interval, surface }, index) => {
        if (!witnesses.has(index) && requiredRouteTargetReached(surface, interval, observation)) {
          witnesses.set(index, tick);
        }
      });
    }
    const result = {
      id,
      reason:
        zone.death ??
        (zone.turnedBack ? "turned-back" : zone.cleared ? "cleared" : "budget-exhausted"),
      terminal: { support: observation?.support.key, x: zone.bird.x, y: zone.bird.y },
      ticks: zone.steps,
      witnesses: targets.map(({ at }, index) => ({ at, tick: witnesses.get(index) ?? null })),
    };
    const evidence = JSON.stringify(result);
    console.info(evidence);
    expect(zone.cleared, evidence).toBe(true);
    expect(witnesses.size, evidence).toBe(targets.length);
  },
);
