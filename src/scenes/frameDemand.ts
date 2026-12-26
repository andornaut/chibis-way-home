import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import {
  createFrameDemand,
  type LoopState,
  WAKE_WINDOW_EVENTS,
  wakeOn,
} from "@andornaut/game-kit/runtime/web/pwa/dom/frameDemand";
import { Core, type Game, Renderer, Scale, type Scene, Scenes, Textures } from "phaser";

import { ACHIEVEMENT_NOTICE } from "./achievementNotice.ts";
import type { AchievementNoticeScene } from "./AchievementNoticeScene.ts";
import { FRAME_REQUEST_EVENT } from "./frameRequest.ts";
import { menuSourceReady } from "./modalInput.ts";

// Scenes whose canvas holds still and whose update runs no clock. Their cards, focus rings and
// refusal cues are HTML, which the browser animates without the game loop. zoneBark holds its queue
// and time while the zone is paused, and an active zone keeps the loop awake. Every scene not named
// here keeps its frames.
const STILL_SCENES: ReadonlySet<string> = new Set([
  "achievements",
  "celebration",
  "cheats",
  "cutscene",
  "death",
  "dialogue",
  "dialogueChoice",
  "pause",
  "restart",
  "settings",
  "skillDetail",
  "stageSelect",
  "start",
  "zoneBark",
  "zoneDeparture",
]);

// Animated scenes that hold still while the scene named covers them with its opaque backdrop, a
// captured picture of the screen (modalBackdrop.ts): the stage picker over the map and the
// introduction's conversation over its actor.
const COVERED_BY: Readonly<Record<string, string>> = {
  map: "stageSelect",
  zoneIntroduction: "dialogue",
};

// Whether scene is starting, loading or running, which a paused or stopped scene is not.
function inProgress({ sys }: Scene): boolean {
  const { status } = sys.settings;
  return status >= Scenes.START && status <= Scenes.RUNNING;
}

// Whether nothing on game's canvas moves and no scene waits for a frame. A scene whose input is not
// ready may wait for a drawn backdrop or a revealed view, so it keeps its frames.
export function stillScreen(game: Pick<Game, "canvas" | "scene">): boolean {
  // Boot ends its loading strip at the first frame drawn on a visible canvas.
  if (game.canvas.style.visibility === "hidden") {
    return false;
  }
  const scenes = game.scene.getScenes(false).filter(inProgress);
  const keys = new Set(scenes.map(({ sys }) => sys.settings.key));
  return scenes.every((scene) => {
    const { key, status } = scene.sys.settings;
    if (status !== Scenes.RUNNING || !menuSourceReady(scene)) {
      return false;
    }
    if (key === ACHIEVEMENT_NOTICE) {
      return !(scene as AchievementNoticeScene).timing();
    }
    return STILL_SCENES.has(key) || keys.has(COVERED_BY[key] ?? "");
  });
}

// Lets game's loop sleep on a still screen, from the end of BootScene, which sleeps the loop itself
// for a newer save. onState hears the loop's state. Returns the removal.
export function followFrameDemand(onState: (state: LoopState) => void, game: Game): () => void {
  let stop: (() => void) | undefined;
  let demand: ReturnType<typeof createFrameDemand> | undefined;
  const start = () => {
    const created = createFrameDemand({ document, window }, onState, game.loop);
    const stopWakes = wakeOn(
      {
        emitters: [
          [game.events, [FRAME_REQUEST_EVENT]],
          [game.scale, [Scale.Events.RESIZE]],
          [game.textures, [Textures.Events.ADD]],
          [game.renderer, [Renderer.Events.RESTORE_WEBGL]],
        ],
        targets: [
          [window, [...WAKE_WINDOW_EVENTS, PAGE_BACK_EVENT]],
          [window.visualViewport, ["resize"]],
          [document.fonts, ["loadingdone"]],
        ],
      },
      created,
    );
    stop = () => {
      stopWakes();
      created.dispose();
    };
    return created;
  };
  const drawn = () => {
    if (demand === undefined && game.scene.getScenes(false).some(bootInProgress)) {
      return;
    }
    demand ??= start();
    demand.frame(stillScreen(game));
  };
  game.events.on(Core.Events.POST_RENDER, drawn);
  return () => {
    game.events.off(Core.Events.POST_RENDER, drawn);
    stop?.();
  };
}

function bootInProgress(scene: Scene): boolean {
  return scene.sys.settings.key === "boot" && inProgress(scene);
}
