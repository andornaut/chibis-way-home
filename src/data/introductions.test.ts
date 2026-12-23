import { describe, expect, it } from "vitest";

import { ZONE_DIALOGUES } from "./dialogues.ts";
import { ZONE_MAP } from "./map.ts";
import { RECIPES } from "./zones.ts";

describe.each(ZONE_MAP.destinations)("boss schedule $id", (destination) => {
  it("assigns the approved whole-stage encounter quotas", () => {
    const expected = destination.id === "apartment" ? [0, 0, 0, 0, 1, 1] : [0, 0, 1];
    expect(destination.stages.map((stage) => RECIPES[stage]!.encounters)).toEqual(expected);
  });

  it("explicitly places the introduction on a zero-encounter stage", () => {
    const story = ZONE_DIALOGUES[destination.id]!;
    const expected = destination.stages[destination.id === "apartment" ? 3 : 0];
    expect(story.introStage).toBe(expected);
    expect(destination.stages).toContain(story.introStage);
    expect(story.entry).toBeDefined();
    expect(RECIPES[story.introStage!]!.encounters).toBe(0);
  });
});
