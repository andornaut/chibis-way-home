import "@andornaut/game-kit/runtime/web/view/frameTurnLandscapeGame.css";
import "@andornaut/game-kit/runtime/web/ui/dom/ui.css";
import "@andornaut/game-kit/runtime/web/ui/dom/controls.css";
import "@andornaut/game-kit/runtime/web/ui/dom/controlPresentation.css";
import "@andornaut/game-kit/runtime/web/ui/dom/layoutTree.css";
import "@andornaut/game-kit/runtime/web/ui/dom/uiTheme.css";
import "@andornaut/game-kit/runtime/web/ui/dom/actionGroup.css";
import "@andornaut/game-kit/runtime/web/ui/dom/modalFrame.css";
import "@andornaut/game-kit/runtime/web/ui/dom/formRow.css";
import "@andornaut/game-kit/runtime/web/ui/dom/pager.css";
import "@andornaut/game-kit/runtime/web/ui/dom/hudDisc.css";
import "@andornaut/game-kit/runtime/web/ui/dom/navigationControl.css";
import "@andornaut/game-kit/runtime/web/ui/dom/buttonFrame.css";
import "@andornaut/game-kit/runtime/web/ui/dom/closeButton.css";
import "./main.css";
import "./ui/dom/ui.css";
import "./ui/dom/achievements.css";
import "./ui/dom/runStats.css";
import "./ui/dom/death.css";
import "./ui/dom/stageSelect.css";
import "./ui/dom/skillDisc.css";
import "./ui/dom/actionHelp.css";
import "./ui/dom/pause.css";
import "./ui/dom/skillDetails.css";
import "./ui/dom/settings.css";
import "./ui/dom/cheats.css";
import "./ui/dom/dialogue.css";
import "./ui/dom/stageSummary.css";
import "./ui/dom/celebration.css";
import "./ui/dom/map.css";
import "./ui/dom/opening.css";
import "./ui/dom/room.css";
import "./ui/dom/start.css";
import "./ui/dom/stageProgress.css";
import "./ui/dom/touchControls.css";

import { MENU_FPS } from "@andornaut/game-kit/runtime/clock/frameCap";
import { capFrameRate } from "@andornaut/game-kit/runtime/clock/phaser/capFrameRate";
import { LOADER_CONFIG } from "@andornaut/game-kit/runtime/load/loaderConfig";
import type { LoadingAttempt } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import { filterWithoutUpload } from "@andornaut/game-kit/runtime/view/phaser/textureFilter";
import { MAX_RENDER_SCALE } from "@andornaut/game-kit/runtime/view/renderScale";
import { followFrameTurn } from "@andornaut/game-kit/runtime/web/view/phaser/followFrameTurn";
import { Core, Game, Scale, WEBGL } from "phaser";

import { CRASH_SCREEN } from "./crash/index.ts";
import { SCREEN } from "./data/screen.ts";
import {
  AchievementNoticeScene,
  AchievementsScene,
  BootScene,
  CelebrationScene,
  CheatsScene,
  CutsceneScene,
  DeathScene,
  DialogueChoiceScene,
  DialogueScene,
  ExitScene,
  followFrameDemand,
  installUpdateModalBridge,
  MapScene,
  mountDomUi,
  OpeningScene,
  PauseScene,
  RestartScene,
  RoomScene,
  SettingsScene,
  SkillDetailScene,
  StageSelectScene,
  StartScene,
  UpdateScene,
  ZoneBarkScene,
  ZoneDepartureScene,
  ZoneIntroductionScene,
  ZoneScene,
} from "./scenes/index.ts";
import { frameTurn, mountFpsCounter } from "./ui/index.ts";

// The page's ink background (public/site.css), which the canvas's bands match.
const INK = "#181425";

// The canvas fills #game with its backing in device pixels, up to MAX_RENDER_SCALE per CSS pixel
// (followFrameTurn's deviceResolution, Scale.NONE), so where #game is wider or taller than 2:1
// the canvas is too. Each scene's cameras zoom the game's base resolution to fit, possibly
// fractionally, and show its game area centred in the canvas (src/ui/layout/playView.ts), and
// every control stays in that game area, clear of the bands beside or above and below it. Every texture
// samples nearest unless BootScene's filters (src/scenes/startup/textureFilters.ts) or its own code make
// it linear, and the canvas itself is never smoothed. The HTML UI layer
// (mountDomUi, src/ui/dom/) draws the interface over the world canvas at device resolution. The game is
// constructed after the document's one-time staged-update launch boundary and shows its first
// screen as soon as it has loaded.
let retirement: Promise<void> = Promise.resolve();

// The page frame's turn, watched from the moment the game module loads.
const turn = frameTurn();

function retireGame(game: Game): Promise<void> {
  return new Promise((resolve) => {
    game.events.once(Core.Events.DESTROY, () => resolve());
    game.destroy(true);
    if (game.loop.started && !game.loop.running) {
      game.loop.wake();
    }
  });
}

// The page has no #game element for the canvas and the HTML UI to mount in.
export class MissingGameHostError extends Error {
  constructor() {
    super("The page has no #game element");
    this.name = "MissingGameHostError";
  }
}

function startGame(attempt: LoadingAttempt, handOffEntry: () => void): void {
  const gameHost = document.getElementById("game");
  if (gameHost === null) {
    throw new MissingGameHostError();
  }
  const startup = new AbortController();
  let owned: Game | undefined;
  attempt.onCancel(() => {
    startup.abort();
    // A constructor without a public Game reference supplies no retirement evidence.
    retirement = owned === undefined ? new Promise<void>(() => {}) : retireGame(owned);
  });
  const game = new Game({
    // The bands beside the game area, in the page's ink.
    backgroundColor: INK,
    callbacks: {
      preBoot: (game) => {
        owned = game;
      },
    },
    height: SCREEN.height,
    // Three touch pointers: a move touch, Jump and Use can all be held at once.
    input: { activePointers: 3 },
    // Each file request times out after 30 s and is tried twice more, so a load run always ends
    // (the kit's LOADER_CONFIG; its loader watch applies the timeout and retries later rounds).
    loader: LOADER_CONFIG,
    parent: "game",
    // Present the canvas with the HTML controls so modal transitions share a composited frame.
    render: {
      antialias: false,
      antialiasGL: false,
      desynchronized: false,
      powerPreference: "high-performance",
      roundPixels: true,
    },
    scale: { autoCenter: Scale.CENTER_HORIZONTALLY, mode: Scale.NONE },
    // Later scenes draw over earlier ones and take presses first: the pause button and card over
    // the zone and its conversations, the settings card over the pause card's dim, the restart
    // card over the start screen or the celebration, and unlock notices over play and under every
    // card.
    scene: [
      new BootScene(startup.signal, handOffEntry),
      StartScene,
      OpeningScene,
      MapScene,
      ZoneScene,
      ZoneBarkScene,
      AchievementNoticeScene,
      CelebrationScene,
      CutsceneScene,
      DialogueScene,
      ZoneIntroductionScene,
      DialogueChoiceScene,
      ZoneDepartureScene,
      PauseScene,
      RoomScene,
      SettingsScene,
      CheatsScene,
      SkillDetailScene,
      RestartScene,
      ExitScene,
      AchievementsScene,
      DeathScene,
      StageSelectScene,
      UpdateScene,
    ],
    // WebGL only: the build's Phaser has no Canvas renderer (src/build/phaserBuild.ts).
    type: WEBGL,
    width: SCREEN.width,
  });
  owned = game;
  game.events.once("destroy", mountDomUi(game, gameHost));
  installUpdateModalBridge(game);
  // The FPS counter, on the page outside the game's view.
  const counter = mountFpsCounter(document, () => game.loop.actualFps);
  game.events.once("destroy", counter.dispose);
  // Phaser uploads each texture, then sets nearest. The renderer sets it without a second upload.
  game.events.once(Core.Events.READY, () => filterWithoutUpload(game.renderer));
  // Phaser fits the canvas to #game and measures and maps pointers through the frame's turn, and
  // the page is kept to the visible area with the fit refreshed whenever it or the turn may have
  // changed (the kit's followFrameTurn).
  followFrameTurn(
    {
      deviceResolution: { max: MAX_RENDER_SCALE },
      gameSize: game.scale.gameSize,
      parent: gameHost,
      watch: turn,
    },
    game,
  );
  // Menus draw at most about MENU_FPS frames a second; gameplay and the animated opening draw
  // every display frame. On a still screen the loop sleeps until something changes.
  capFrameRate(MENU_FPS, () => game.scene.isActive("zone") || game.scene.isActive("opening"), game);
  game.events.once("destroy", followFrameDemand(counter.setLoopState, game));
  CRASH_SCREEN.stopGameOnCrash(() => game.pause());
}

let started = false;

// The page entry installs the document services before handing over to the game.
export async function bootstrap(attempt: LoadingAttempt, handOffEntry = () => {}): Promise<void> {
  await retirement;
  if (attempt.isCurrent() && !started) {
    startGame(attempt, handOffEntry);
    started = true;
  }
}
