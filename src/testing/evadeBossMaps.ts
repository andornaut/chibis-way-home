import type { AirMap, AirMask } from "@andornaut/game-kit/runtime/terrain/airMap";
import type { MapMask, MovementMap } from "@andornaut/game-kit/runtime/terrain/movementMap";

import type { ObjectLayout } from "../data/types/index.ts";
import {
  airMask,
  BOSS_JUMP_SCRIPTS,
  bossMovementProfiles,
  flightMap,
  groundMap,
  groundMask,
  type MapSupport,
} from "../rules/boss/index.ts";
import { ALLOW } from "../sim/index.ts";
import type { ArenaMaps } from "./arenas.ts";

type BossMap =
  | { readonly kind: "ground"; readonly map: MovementMap<MapSupport>; readonly mask: MapMask }
  | {
      readonly kind: "air";
      readonly map: AirMap<MapSupport>;
      readonly mask: AirMask;
      readonly speed: number;
    };

// Each boss's own movement map, ground before air, for its distance to a spot.
export function bossMaps(maps: ArenaMaps): Map<ObjectLayout, BossMap> {
  const { terrain } = maps.encounter;
  return new Map<ObjectLayout, BossMap>(
    maps.encounter.bosses.map((object): readonly [ObjectLayout, BossMap] => {
      const profiles = bossMovementProfiles(object);
      const ground = profiles.find(({ kind }) => kind === "ground");
      if (ground?.kind === "ground") {
        const map = groundMap({ jumps: BOSS_JUMP_SCRIPTS }, terrain, ground.profile);
        const mask = groundMask({ allowed: ALLOW, climb: true, key: "all" }, map);
        return [object, { kind: "ground", map, mask }] as const;
      }
      const air = profiles.find(({ kind }) => kind === "air");
      if (air?.kind !== "air") {
        throw new Error(`${object.character} has no movement profile`);
      }
      const map = flightMap({}, terrain, object, air.profile);
      const mask = airMask({ allowed: ALLOW, key: "all" }, map);
      return [object, { kind: "air", map, mask, speed: air.profile.speed }] as const;
    }),
  );
}
