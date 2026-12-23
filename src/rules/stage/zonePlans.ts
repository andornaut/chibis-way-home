import { keysOf } from "@andornaut/game-kit/runtime/records";

import { ARENAS } from "../../data/arenas/index.ts";
import { BACKGROUND_SECTIONS } from "../../data/backgrounds.ts";
import { CERTIFIED_LISTS } from "../../data/certified/index.ts";
import { CHARACTERS } from "../../data/characters.ts";
import { CHUNK_RULES, CHUNKS, THEMES } from "../../data/chunks.ts";
import { ZONE_MAP } from "../../data/map.ts";
import { MODULE_RULES, MODULES, PAIR_GRADES } from "../../data/modules/index.ts";
import { ROOMS } from "../../data/rooms.ts";
import { ZONE_ROWS } from "../../data/screen.ts";
import { SEAM_ROWS } from "../../data/seams.ts";
import type {
  CertifiedPool,
  ChunkArena,
  ChunkPlan,
  ZoneKey,
  ZonePlan,
  ZoneRecipe,
} from "../../data/types/index.ts";
import { ZONE_FRAMES } from "../../data/zoneFrames.ts";
import { RECIPES } from "../../data/zones.ts";
import { arenaApproachRelations } from "./arenaApproaches.ts";
import { arenaChunk } from "./arenas.ts";
import type { ChunkLibrary } from "./assemblyContext.ts";
import type { AvoidEntries } from "./avoidance.ts";
import { certifiedChunks } from "./modules.ts";
import { planStage, requirePlanned, type StageContext } from "./stagePlans.ts";

// The certified lists as a build loads them: only their pool fields.
const POOLS: readonly CertifiedPool[] = CERTIFIED_LISTS;

const CERTIFIED = certifiedChunks(
  { frames: ZONE_FRAMES, grades: PAIR_GRADES, modules: MODULES, rules: MODULE_RULES },
  POOLS,
);

// The zone whose frame draws a stage theme, if any.
export function zoneOfTheme(theme: string): ZoneKey | undefined {
  return keysOf<ZoneKey>(ZONE_FRAMES).find((zone) => ZONE_FRAMES[zone].themes.includes(theme));
}

// Each arena's chunk by id, in its stage's theme, height and zone frame, and each stage's arena
// chunk id. Throws on an arena whose stage is no flat zone stage, or a second arena for a stage.
export function arenaChunks(arenas: readonly ChunkArena[]): {
  readonly chunks: Readonly<Record<string, ChunkPlan>>;
  readonly stages: Readonly<Record<string, string>>;
} {
  const chunks: Record<string, ChunkPlan> = {};
  const stages: Record<string, string> = {};
  for (const arena of arenas) {
    const recipe = RECIPES[arena.stage];
    const zone = recipe ? zoneOfTheme(recipe.theme) : undefined;
    if (!recipe || !zone) {
      throw new Error(`Arena ${arena.id} names no zone stage ${arena.stage}`);
    }
    if (arena.stage in stages || arena.id in chunks) {
      throw new Error(`Arena ${arena.id} repeats a stage or id`);
    }
    chunks[arena.id] = arenaChunk(
      { frame: ZONE_FRAMES[zone], rows: recipe.rows ?? ZONE_ROWS, theme: recipe.theme },
      arena,
    );
    stages[arena.stage] = arena.id;
  }
  return { chunks, stages };
}

// The arenas the certified lists name, in arena order. Throws on a certified id no arena has.
export function admittedArenas(
  arenas: readonly ChunkArena[],
  pools: readonly Pick<CertifiedPool, "arenas">[],
): readonly ChunkArena[] {
  const certified = new Set(pools.flatMap((list) => list.arenas.map(({ id }) => id)));
  const unknown = [...certified].filter((id) => !arenas.some((arena) => arena.id === id));
  if (unknown.length > 0) {
    throw new Error(`Certified arena ${unknown.join(", ")} has no arena entry`);
  }
  return arenas.filter(({ id }) => certified.has(id));
}

const ADMITTED = arenaChunks(admittedArenas(ARENAS, POOLS));

// The game's chunks, certified pairs and admitted arenas included, and themes.
export const CHUNK_LIBRARY: ChunkLibrary = {
  approaches: arenaApproachRelations(POOLS),
  arenas: ADMITTED.stages,
  backgrounds: BACKGROUND_SECTIONS,
  characters: CHARACTERS,
  chunks: { ...CHUNKS, ...CERTIFIED.chunks, ...ADMITTED.chunks },
  rows: ZONE_ROWS,
  rules: CHUNK_RULES,
  seams: SEAM_ROWS,
  themes: THEMES,
};

// A recipe with its zone's certified pairs after its authored pool. Throws on an authored pool
// whose theme no zone frame draws.
export function withCertifiedPairs(recipe: ZoneRecipe): ZoneRecipe {
  if (recipe.chunks === undefined) {
    return recipe;
  }
  const zone = zoneOfTheme(recipe.theme);
  if (!zone) {
    throw new Error(`Recipe theme ${recipe.theme} has no zone frame`);
  }
  const pairs = CERTIFIED.pools[zone]?.filter((id) => id in CERTIFIED.chunks) ?? [];
  return pairs.length === 0 ? recipe : { ...recipe, chunks: [...recipe.chunks, ...pairs] };
}

// Every stage recipe as the game assembles it, certified pairs included.
export const STAGE_RECIPES: Readonly<Record<string, ZoneRecipe>> = Object.fromEntries(
  Object.entries(RECIPES).map(([key, recipe]) => [key, withCertifiedPairs(recipe)]),
);

// What the game plans its stages from: its chunks, map and recipes.
export const STAGE_CONTEXT: StageContext = {
  library: CHUNK_LIBRARY,
  map: ZONE_MAP,
  recipes: STAGE_RECIPES,
  rooms: ROOMS,
};

// The zone key names, assembled from its recipe in STAGE_RECIPES for seed, the same for the same
// seed.
export function zonePlanFor(seed: number, key: string): ZonePlan {
  return zonePlanAvoiding([], seed, key);
}

// zonePlanFor without the avoided middle chunks while an assembly fits without them
// (assembleZoneAvoiding), the same for the same seed and avoided entries.
export function zonePlanAvoiding(avoid: AvoidEntries, seed: number, key: string): ZonePlan {
  return requirePlanned(planStage(STAGE_CONTEXT, { avoid, seed, target: { recipe: key } })).plan;
}
