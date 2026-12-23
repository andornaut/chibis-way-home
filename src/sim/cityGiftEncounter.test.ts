import { expect, it } from "vitest";

import { ROOM_BUILDINGS } from "../data/roomBuildings.ts";
import { ROOMS } from "../data/rooms.ts";
import { planStage, requirePlanned, STAGE_CONTEXT } from "../rules/stage/index.ts";
import { arenaApproachContext, firstArenaEncounter } from "../testing/arenaApproaches.ts";
import { hashOf } from "../testing/pairCertify.ts";
import { nodeArt, preparedPlan } from "./index.ts";

const gifts = [...Object.keys(ROOMS).filter((room) => ROOMS[room]?.grant !== undefined), null];
const buildings = new Set<string>(Object.values(ROOM_BUILDINGS));
const art = nodeArt();
function prepare(giftRoom?: string | null) {
  const { plan } = requirePlanned(
    planStage(STAGE_CONTEXT, {
      avoid: [],
      seed: 2,
      target: { recipe: "city-boundary" },
      ...(giftRoom === undefined ? {} : { giftRoom }),
    }),
  );
  return preparedPlan({ ...art, seed: 2 }, plan);
}
const baseline = prepare();
function physical(stage: typeof baseline) {
  return {
    ...stage.layout,
    areas: Object.fromEntries(
      Object.entries(stage.layout.areas).map(([key, area]) => [
        key,
        {
          ...area,
          objects: area.objects.filter(
            (object) => object.room === undefined && !buildings.has(object.character),
          ),
        },
      ]),
    ),
  };
}

it("preserves City's ordinary physical context for all three gift rooms and no gift", () => {
  expect(gifts).toHaveLength(4);
  const encounter = firstArenaEncounter(baseline);
  const variants = gifts.map((giftRoom) => {
    const stage = prepare(giftRoom);
    expect(stage.source?.chunkIds).toEqual(baseline.source?.chunkIds);
    expect(physical(stage)).toEqual(physical(baseline));
    expect(firstArenaEncounter(stage)).toEqual(encounter);
    const doors = Object.values(stage.layout.areas).flatMap((area) =>
      area.objects.filter((object) => object.room !== undefined),
    );
    expect(doors.map((door) => door.room)).toEqual(giftRoom === null ? [] : [giftRoom]);
    return {
      giftRoom,
      ...arenaApproachContext({ encounter, hash: hashOf }, stage),
      provenance: stage.source?.provenance,
    };
  });
  expect(new Set(variants.map((variant) => variant.plan)).size).toBe(4);
});
