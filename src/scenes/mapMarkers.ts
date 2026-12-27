import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import { writeLayoutProperties } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import type { Scene } from "phaser";

import { ZONE_MAP } from "../data/map.ts";
import { destinationOf } from "../progress/index.ts";
import { MAP_SCREEN, type MapView } from "../ui/index.ts";
import { artFrameUrl } from "./domUi.ts";

interface Face {
  readonly id: string;
  readonly state: string;
}

function frameOf(scene: Scene, art: string, tag: string): string {
  const frame = sheetTags(scene.cache.json.get(art) as AsepriteSheet).get(tag)?.[0]?.frame;
  if (frame === undefined) {
    throw new Error(`No ${art} frame ${tag}`);
  }
  return frame;
}

// Gives each destination's marker its state's art and, where the destination is open, the cut of
// its regional miniature. Resolves to the image URLs each marker needs before the map shows.
export function loadMapMarkers(
  scene: Scene,
  faces: readonly Face[],
  markers: MapView["markers"],
): Promise<readonly (readonly string[])[]> {
  return Promise.all(
    faces.map(async ({ id, state }) => {
      const url = await artFrameUrl(scene, "map-zone", frameOf(scene, "map-zone", state));
      const marker = markers.get(id)!;
      marker.src = url;
      if (state === "locked" || state === "unbuilt") {
        return [url];
      }
      const miniature = destinationOf(ZONE_MAP, id).icon;
      const frame = frameOf(scene, miniature, state === "visited" ? "visited" : "normal");
      const miniatureUrl = await artFrameUrl(scene, miniature, frame);
      const size = scene.textures.getFrame(miniature, frame);
      marker.dataset.miniature = "";
      writeLayoutProperties(
        {
          "--map-miniature-height": size.cutHeight,
          "--map-miniature-image": `url("${miniatureUrl}")`,
          "--map-miniature-width": size.cutWidth,
          "--map-miniature-x": MAP_SCREEN.icon.x - MAP_SCREEN.marker.zone.x,
          "--map-miniature-y": MAP_SCREEN.icon.y - MAP_SCREEN.marker.zone.y,
        },
        marker,
      );
      return [url, miniatureUrl];
    }),
  );
}
