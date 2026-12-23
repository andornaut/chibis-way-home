import { describe, expect, it } from "vitest";

import { MAP_LAYOUT, TEXT_BUTTON } from "../../data/layout.ts";
import { ZONE_MAP } from "../../data/map.ts";
import { SCREEN, TILE } from "../../data/screen.ts";
import { destinationCentre } from "../map/mapDestinations.ts";
import { MAP_SCREEN } from "./mapScreen.ts";

describe("map footer actions", () => {
  it("reserves standard action height above the view bottom", () => {
    expect(MAP_SCREEN.actionY + TEXT_BUTTON.height).toBeLessThanOrEqual(SCREEN.height);
  });

  it.each(ZONE_MAP.destinations)(
    "keeps destination $id and its label above the footer",
    (destination) => {
      const { label } = MAP_LAYOUT;
      const bottom = destinationCentre(TILE, destination).y + label.top + label.height;
      expect(bottom).toBeLessThan(MAP_SCREEN.actionY);
    },
  );

  const frames = import.meta.glob<{ frames: Record<string, { frame: { h: number } }> }>(
    "../../../public/art/sprites/map-region-*.json",
    {
      eager: true,
      import: "default",
    },
  );
  it.each(ZONE_MAP.decorations)("keeps $art scenery above the footer", ({ art, at }) => {
    const sheet = frames[`../../../public/art/sprites/${art}.json`];
    expect(sheet).toBeDefined();
    const height = Object.values(sheet!.frames)[0]!.frame.h;
    expect(at.y + height).toBeLessThan(MAP_SCREEN.actionY);
  });
});
