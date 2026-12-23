export const MENU_CONTENT_SCENES = [
  "update",
  "cheats",
  "settings",
  "skillDetail",
  "achievements",
  "restart",
  "stageSelect",
  "dialogueChoice",
  "zoneDeparture",
  "dialogue",
  "cutscene",
  "death",
  "room",
  "celebration",
  "opening",
  "map",
  "zoneIntroduction",
  "zone",
  "start",
] as const;

// Frontmost content first; already-paused content never takes priority over active content.
// MENU_CONTENT_SCENES after its leading cards, so the order has one owner.
export const CONTENT_SCENES = MENU_CONTENT_SCENES.slice(
  MENU_CONTENT_SCENES.indexOf("dialogueChoice"),
);

interface MenuContext {
  readonly homeShown: boolean;
  readonly mode: "menu" | "pause";
  readonly scene: string;
}

export function menuContext(
  active: (key: string) => boolean,
  paused: (key: string) => boolean,
  pausable: string | undefined,
): MenuContext | undefined {
  if (active("boot")) {
    return undefined;
  }
  const scene = MENU_CONTENT_SCENES.find(active) ?? MENU_CONTENT_SCENES.find(paused);
  if (scene === undefined) {
    return undefined;
  }
  return {
    homeShown: scene !== "start",
    mode: active(scene) && scene === pausable ? "pause" : "menu",
    scene,
  };
}

export type NestedMenuCard = "achievements" | "cheats" | "settings";
