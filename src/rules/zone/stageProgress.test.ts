import { expect, it } from "vitest";

import { BIRD_FRAME } from "../../assets/index.ts";
import { BIRD } from "../../data/bird.ts";
import type { ZoneLayout } from "../../data/types/index.ts";
import { stageProgress } from "./stageProgress.ts";
import { startZone } from "./zone.ts";

const layout: ZoneLayout = {
  areas: {
    main: {
      backX: 12,
      chunks: [],
      entries: { start: { x: 36, y: 200 } },
      exitX: 288,
      height: 240,
      objects: [],
      solids: [{ height: 40, width: 300, x: 0, y: 200 }],
      terrain: [],
      tileset: undefined,
      width: 300,
    },
  },
  birdFrame: BIRD_FRAME,
  start: { area: "main", entry: "start" },
};

it("measures his centre from the start entry to the exit, and a clear as the whole stage", () => {
  const zone = startZone(BIRD, layout, 42);
  const halfway = { ...zone, bird: { ...zone.bird, x: (36 + 288) / 2 - BIRD.width / 2 } };
  expect(stageProgress(BIRD, layout, zone)).toBe(0);
  expect(stageProgress(BIRD, layout, halfway)).toBe(0.5);
  expect(stageProgress(BIRD, layout, { ...zone, cleared: true })).toBe(1);
});
