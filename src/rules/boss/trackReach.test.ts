import { expect, it } from "vitest";

import { BIRD } from "../../data/bird.ts";
import { TILE } from "../../data/screen.ts";
import type { Rect } from "../../data/types/index.ts";
import { CATALOGUE, HITBOXES, TILESETS } from "../../testing/walkSuite.ts";
import { startBird } from "../bird/bird.ts";
import { objectLayout } from "../stage/tiles.ts";
import { startBehaviour } from "./behaviour.ts";
import type { BehaviourWorld } from "./behaviourReach.ts";
import type { BehaviourState } from "./behaviourState.ts";
import { trackEndpoint, trackReach } from "./behaviourTrack.ts";

const floor: Rect = { height: 120, width: 2880, x: 0, y: 720 };
const world: BehaviourWorld = { solids: [floor] };
const KIWI = objectLayout(
  TILE,
  CATALOGUE,
  HITBOXES,
  TILESETS["tiles-street"],
  {},
  { character: "raccoon-antagonist", col: 100, row: 60 - 4 },
);
const anchor = { x: KIWI.origin.x, y: floor.y - KIWI.height };
// Her return heads right along a track that ends at the anchor.
const returning: BehaviourState = {
  ...startBehaviour(BIRD, KIWI, startBird(BIRD, { x: 0, y: floor.y - BIRD.height })),
  anchor,
  stateKey: "return-ground",
};

it.each([
  ["past its track end", 22],
  ["at its track end", 0],
])("holds a body %s instead of moving it against its heading", (_, over) => {
  const at = { x: anchor.x + over, y: anchor.y };
  expect(trackEndpoint(KIWI, 1, returning)).toBe(anchor.x);
  expect(trackReach(KIWI, world, at, returning, 1, at.x + TILE)).toBe(at.x);
});

it("still travels toward a track end ahead of the body", () => {
  const at = { x: anchor.x - 3 * TILE, y: anchor.y };
  expect(trackReach(KIWI, world, at, returning, 1, at.x + TILE)).toBe(at.x + TILE);
  expect(trackReach(KIWI, world, at, returning, 1, anchor.x + TILE)).toBe(anchor.x);
});
