import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import { mountUpdateOfferCard } from "@andornaut/game-kit/runtime/web/pwa/dom/updateOfferCard";
import { UPDATE_OFFER_TEXT } from "@andornaut/game-kit/runtime/web/pwa/updateOfferText";
import { type Game, Scene } from "phaser";

import { TEXT } from "../data/text.ts";
import { TOUCH } from "../data/touch.ts";
import { startWakeLock, stopWakeLock, updateOffer, watchPromptShown } from "../pwa/index.ts";
import { createGameActionRoot, kitCardFrame, TEXT_BUTTON_APPEARANCE } from "../ui/index.ts";
import { frameInput } from "./cardModal.ts";
import { mountSceneView, sceneDomUi } from "./domUi.ts";
import { showModalBackdrop } from "./modalBackdrop.ts";
import { modalInput } from "./modalInput.ts";
import type { PauseScene } from "./PauseScene.ts";
import { settleSaves } from "./save.ts";

// The game has entered play once BootScene launches the persistent pause scene; a prompt staged
// earlier waits for it, so the card never shows over boot or the newer-save guard.
const ENTERED = "pause";

// Runs the update scene while the Update now prompt shows, over whatever the player is in. Back
// cancels a prompt that waits for play to begin, and goes no further; the kit's card takes Back
// once the scene follows the prompt. The listener registers with the game, before any scene's,
// because window runs its listeners in registration order whatever their phase.
export function installUpdateModalBridge(game: Game): void {
  let waiting: (() => void) | undefined;
  const onBack = (event: Event) => {
    if (waiting !== undefined) {
      event.stopImmediatePropagation();
      updateOffer.dismiss();
    }
  };
  window.addEventListener(PAGE_BACK_EVENT, onBack, true);
  const unsubscribe = watchPromptShown(updateOffer, (shown) => {
    waiting?.();
    waiting = undefined;
    if (!shown) {
      if (game.scene.isActive("update")) {
        game.scene.stop("update");
      }
      return;
    }
    if (game.scene.isActive(ENTERED)) {
      game.scene.start("update");
      return;
    }
    const entered = () => {
      if (game.scene.isActive(ENTERED)) {
        waiting?.();
        waiting = undefined;
        game.scene.start("update");
      }
    };
    game.events.on("poststep", entered);
    waiting = () => game.events.off("poststep", entered);
  });
  game.events.once("destroy", () => {
    window.removeEventListener(PAGE_BACK_EVENT, onBack, true);
    waiting?.();
    unsubscribe();
  });
}

// The kit's update offer card (mountUpdateOfferCard) over every other scene, in this game's small
// card frame with Chibi's words: its title, Cancel, primary Update now and a close X. Update now
// settles the save (settleSaves), then switches to the staged build; Cancel, the X, Escape, P,
// back and a tap outside the card dismiss it for this session. While it shows, every other
// running scene but Pause is paused and the screen may sleep; the card shows, and takes input,
// once this scene's dim of the scenes under it is ready (showModalBackdrop), at one modal strength
// over an already dimmed Pause world. Update now closes the card as the switch starts, releasing
// the dim, this scene's input and the pause; the scene, and the kit's follower, run on until the
// reload. The card opens pinned (frameInput forwards it to this scene's input), so a card opened
// while it shows opens beneath it, without input.
export class UpdateScene extends Scene {
  constructor() {
    super("update");
  }

  create(): void {
    const layer = sceneDomUi(this);
    if (layer === undefined) {
      return;
    }
    const root = document.createElement("div");
    root.className = "ui-card-scene";
    const host = document.createElement("div");
    host.className = "ui-view";
    root.append(host);
    mountSceneView(this, root);
    const input = modalInput(this);
    const actions = createGameActionRoot({ guard: { gate: input } }, root);
    const { appearance, card: frame } = kitCardFrame("small", host);
    const { accept, cancel, close, title } = TEXT.update;
    const card = mountUpdateOfferCard(
      {
        actions,
        appearance: { button: TEXT_BUTTON_APPEARANCE, frame: appearance },
        back: window,
        card: frame,
        dim: () => {
          const backdrop = showModalBackdrop(this, this.pauseDimmed());
          // The card's close, on a dismissal or as Update now starts the switch, also closes this
          // scene's input, so the switch holds none.
          return {
            ready: backdrop.ready,
            release: () => {
              backdrop.destroy();
              input.close();
            },
          };
        },
        host,
        id: "update-card",
        input: frameInput(input),
        layer: layer.modals,
        outsideTap: { tapMaxDistance: TOUCH.tapMaxDistance },
        pause: () => this.pauseOthers(),
        save: settleSaves,
        text: { ...UPDATE_OFFER_TEXT, accept, cancel, close, title },
      },
      updateOffer,
    );
    this.events.once("shutdown", () => {
      card.dispose();
      actions.dispose();
    });
  }

  // Whether Pause already dims the world under its card.
  private pauseDimmed(): boolean {
    const shown = this.scene.isActive(ENTERED) || this.scene.isPaused(ENTERED);
    return shown && (this.scene.get(ENTERED) as PauseScene).modalBackdropShown();
  }

  // Pauses every other running scene but Pause and lets the screen sleep. Returns the resume of
  // those it paused, which keeps the screen awake again over a zone.
  private pauseOthers(): () => void {
    const scenes = this.game.scene;
    const paused = scenes
      .getScenes(true)
      .map((scene) => scene.scene.key)
      .filter((key) => key !== this.scene.key && key !== ENTERED);
    paused.forEach((key) => scenes.pause(key));
    stopWakeLock();
    return () => {
      paused.filter((key) => scenes.isPaused(key)).forEach((key) => scenes.resume(key));
      if (paused.includes("zone")) {
        startWakeLock();
      }
    };
  }
}
