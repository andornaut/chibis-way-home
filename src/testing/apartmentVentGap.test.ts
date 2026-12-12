import { expect, it } from "vitest";

import { BIRD_FRAME } from "../assets/index.ts";
import { TILE } from "../data/screen.ts";
import { ordinaryJumpApexFeetY } from "../rules/bird/index.ts";
import { effectiveHazardPhase, timedHazardRect } from "../rules/boss/index.ts";
import { zoneLayout } from "../rules/stage/index.ts";
import { CATALOGUE, HITBOXES, TILESETS } from "./art.ts";
import { ALL_CHUNKS } from "./chunks.ts";
import { chunkThemePlan } from "./chunkWalkCases.ts";
import { controlledRequiredRoute } from "./continuousRequiredRoute.ts";
import { ORDINARY } from "./encounterLayouts.ts";
import { REQUIRED_CHUNK_ROUTES } from "./requiredRoutes.ts";

const ID = "apartment-tall-vent-gap";

it("jumps the red gap and crosses the covered vent in one ordinary route", () => {
  const [, library, chunk] = ALL_CHUNKS.find(([id]) => id === ID)!;
  const plan = chunkThemePlan(
    { fills: { door: [], event: [] }, theme: "apartment-lobby" },
    library,
    chunk,
  );
  const layout = zoneLayout(TILE, BIRD_FRAME, CATALOGUE, HITBOXES, TILESETS, new Set(), plan);
  const area = layout.areas[plan.start.area]!;
  const ventIndex = area.objects.findIndex(({ character }) => character === "warned-vent");
  const vent = area.objects[ventIndex]!;
  const hazard = timedHazardRect(vent, vent.origin);
  const floorY = chunk.entry.row * TILE;
  const roof = area.solids.find(
    ({ width, x, y }) => x < hazard.x && x + width > hazard.x + hazard.width && y < hazard.y,
  )!;
  const apex = ordinaryJumpApexFeetY(ORDINARY, floorY - ORDINARY.height);
  expect(apex).toBeGreaterThan(roof.y);
  expect(hazard.y - (roof.y + roof.height)).toBeLessThan(ORDINARY.height);
  expect(hazard.y + hazard.height).toBe(floorY);

  const targets = REQUIRED_CHUNK_ROUTES[ID]!.map((target) => ({
    ...target,
    area: plan.start.area,
  }));
  const gap = chunk.objects.find(({ role }) => role === "edge-top")!;
  const near = gap.col * TILE;
  const far = (gap.col + gap.cols!) * TILE;
  expect(far - near).toBeGreaterThan(ORDINARY.width);
  expect(area.solids.some(({ width, x, y }) => y <= floorY && x < far && x + width > near)).toBe(
    false,
  );

  let gapJump = false;
  let ventTicks = 0;
  const route = controlledRequiredRoute(
    {
      id: "apartment-vent-gap-observer",
      input: () => undefined,
      observe(_tick, input, before, after) {
        gapJump ||=
          before.bird.x < near && before.bird.grounded && input.jumpHeld && after.bird.vy < 0;
        const { grounded, x } = after.bird;
        if (x < hazard.x + hazard.width && x + ORDINARY.width > hazard.x) {
          expect(grounded).toBe(true);
          expect(effectiveHazardPhase(vent, after.behaviours[ventIndex])).toBe("inactive");
          ventTicks++;
        }
      },
    },
    layout,
    targets,
  );
  expect(route.status, JSON.stringify(route)).toBe("proven");
  expect(route.ticks).toBeLessThanOrEqual(600);
  expect(route.witnesses.map(({ index }) => index)).toEqual([0, 1]);
  expect(gapJump).toBe(true);
  expect(ventTicks).toBeGreaterThan(0);
  console.info(JSON.stringify({ apex, route, ventTicks }));
});
