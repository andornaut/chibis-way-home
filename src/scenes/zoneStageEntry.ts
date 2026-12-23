import type { AsepriteSheet } from "@andornaut/game-kit/runtime/art/aseprite";
import { randomInt } from "@andornaut/game-kit/runtime/random";
import type { Scene } from "phaser";

import {
  ART_MANIFEST_KEY,
  artHitboxes,
  type ArtManifest,
  CONTACT_SILHOUETTES,
  spriteContacts,
} from "../assets/index.ts";
import { CHARACTERS } from "../data/characters.ts";
import { ZONE_MAP } from "../data/map.ts";
import type { ArtHitbox, SpriteSilhouettes, ZonePlan } from "../data/types/index.ts";
import { RECIPES } from "../data/zones.ts";
import { beginStageLoading } from "../loading/index.ts";
import {
  planStage,
  requirePlanned,
  SEED_LIMIT,
  STAGE_CONTEXT,
  type StageEntry,
  type StageEntryContext,
} from "../rules/stage/index.ts";
import { commitStageGift, prepareStageGift, recentStageChunks } from "./save.ts";
import { enterWithArt, namesIn } from "./startup/stageArt.ts";

// Rules stay seeded; the scene supplies entropy.
function newSeed(): number {
  return randomInt(Math.random, 0, SEED_LIMIT);
}

export const SCENE_ENTRY: StageEntryContext = {
  entropy: newSeed,
  map: ZONE_MAP,
  recent: (stage) => recentStageChunks(stage),
  recipes: Object.keys(RECIPES),
};

// Preview and backdrop plans keep canonical fills without changing the saved gift visit.
// Actual catalogue entries, including run links, commit only after successful resolution.
export function planStageEntry(entry: StageEntry, stage: string) {
  const gift =
    entry.mode === "preview" || entry.mode === "backdrop"
      ? undefined
      : prepareStageGift(stage, newSeed());
  const { middle, plan } = requirePlanned(
    planStage(
      STAGE_CONTEXT,
      gift === undefined ? entry.request : { ...entry.request, giftRoom: gift.giftRoom },
    ),
  );
  return { gift, middle, plan };
}

// The entry the art gate planned to name its tilesets, kept for the loadStageEntry of that same
// entry, so the stage that enters is the one that was checked. Nothing of it is saved.
let checked: { entry: StageEntry; planned: ReturnType<typeof planStageEntry> } | undefined;

// Resolves the plan of entry, the one the art gate checked or else a new one, and commits its
// gift visit.
export function loadStageEntry<Layout>(
  resolve: (plan: ZonePlan) => Layout,
  entry: StageEntry,
  stage: string,
) {
  const planned = checked?.entry === entry ? checked.planned : planStageEntry(entry, stage);
  checked = undefined;
  const { gift, middle, plan } = planned;
  const layout = resolve(plan);
  if (gift !== undefined) {
    commitStageGift(gift);
  }
  return { giftRoom: gift?.giftRoom ?? undefined, layout, middle };
}

// Calls enter once the art a played stage needs has loaded (enterWithArt), the stage's loading
// strip showing while a Retry loads.
export function enterStage(
  scene: Scene,
  entry: StageEntry,
  stage: string,
  enter: () => void,
): () => void {
  checked = undefined;
  return enterWithArt(
    scene,
    () => {
      checked = { entry, planned: planStageEntry(entry, stage) };
      return namesIn(CHARACTERS, checked.planned.plan);
    },
    enter,
    () => beginStageLoading(stage),
  );
}

// The hitbox of every art key in scene's manifest, from its loaded frames and sprite contacts.
export function sceneHitboxes(scene: Scene): Readonly<Record<string, ArtHitbox>> {
  const manifest = scene.cache.json.get(ART_MANIFEST_KEY) as ArtManifest;
  return artHitboxes(
    (key) => scene.textures.getFrame(key),
    manifest,
    spriteContacts(
      manifest,
      (key) => scene.cache.json.get(key) as AsepriteSheet,
      (key) => scene.textures.getFrame(key),
      scene.cache.json.get(CONTACT_SILHOUETTES) as SpriteSilhouettes | undefined,
    ),
  );
}
