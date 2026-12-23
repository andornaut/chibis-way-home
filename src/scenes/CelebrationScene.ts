import { type AsepriteSheet, sheetTags } from "@andornaut/game-kit/runtime/art/aseprite";
import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { Scene } from "phaser";

import { TEXT } from "../data/text.ts";
import { type CelebrationView, createCelebrationView } from "../ui/index.ts";
import { bindSceneActions } from "./domTaps.ts";
import { artFrameUrl, mountSceneView, revealSceneView } from "./domUi.ts";
import { captureTab } from "./keyboardCapture.ts";
import { modalInput } from "./modalInput.ts";
import { fitPlayCamera } from "./playCamera.ts";
import type { RestartData, RestartOpener, RestartScene } from "./RestartScene.ts";
import { paletteColour } from "./scenePalette.ts";

const MAP = "map";
const RESTART = "restart";

// The screen's buttons, left to right in screen and focus order. Continue is the default action.
type Control = "continue" | "restart";
const CONTROLS: readonly Control[] = ["restart", "continue"];

// PLACEHOLDER: the celebration after he clears a last zone (one whose path leads on to the map's
// finish), every time he clears it, until art draws one: the settings card's parts over ink,
// with Continue, which opens the map with him on that zone, and Restart, which asks on the
// restart card and passes it back while it shows. A button acts when a press lands
// on it and lifts on it; Tab and the arrows move the keyboard's focus, and Enter and Space press
// the focused one.
export class CelebrationScene extends Scene implements RestartOpener {
  private domReady = false;
  private view: CelebrationView | undefined;
  private finished = false;
  private generation = 0;
  private restartOpen = false;

  constructor() {
    super("celebration");
  }

  create(): void {
    fitPlayCamera(this);
    this.domReady = false;
    this.view = undefined;
    this.finished = false;
    const generation = ++this.generation;
    this.restartOpen = false;
    const words = TEXT.celebration;
    this.cameras.main.setBackgroundColor(this.colour("ink"));
    const input = modalInput(this);
    input.ready(false);
    const view = createCelebrationView(document, words);
    this.view = view;
    const mark = sheetTags(this.cache.json.get("ui-play-mark") as AsepriteSheet).get("rest")?.[0]
      ?.frame;
    if (mark === undefined) {
      throw new Error("No rest frame for ui-play-mark");
    }
    const urls = artFrameUrl(this, "ui-play-mark", mark).then((url) => {
      if (this.generation === generation) {
        view.mark.style.setProperty("--celebration-mark-image", `url("${url}")`);
      }
      return [url];
    });
    const reveal = revealSceneView(this, view.root, urls);
    mountSceneView(this, view.root, view);
    void reveal.revealed.then((ready) => {
      if (!ready || this.finished || this.generation !== generation) {
        return;
      }
      this.domReady = true;
      input.ready(true);
      this.watchPresses(view);
    });
    this.events.once("shutdown", () => {
      ++this.generation;
      reveal.cancel();
      this.view = undefined;
    });

    const onBack = (event: Event) => {
      if (this.restartOpen) {
        const card = this.restartCard();
        if (modalInput(card).accepts(event)) {
          card.back();
        }
      }
    };
    window.addEventListener(PAGE_BACK_EVENT, onBack);
    captureTab(this, true);
    this.events.once("shutdown", () => {
      window.removeEventListener(PAGE_BACK_EVENT, onBack);
      captureTab(this, false);
    });
  }

  restartClosed(): void {
    this.restartOpen = false;
    if (this.domReady && this.view !== undefined) {
      focusTarget(this.view.buttons.restart);
    }
  }

  private watchPresses(view: CelebrationView): void {
    const controlAt = (target: EventTarget | null): Control | null =>
      CONTROLS.find((key) => target instanceof Node && view.buttons[key].contains(target)) ?? null;
    const stop = bindSceneActions<Control>(
      { preventDefault: true, target: view.root, view: view.root },
      modalInput(this),
      {
        accepts: () => !this.finished && !this.restartOpen,
        activate: (key) => this.act(key),
        controlAt: ({ target }) => controlAt(target),
        controls: CONTROLS,
        element: (key) => view.buttons[key],
        land: (key) => focusTarget(view.buttons[key]),
      },
    );
    this.events.once("shutdown", () => {
      stop();
    });
  }

  private act(control: Control): void {
    if (this.finished || this.restartOpen || !modalInput(this).accepts()) {
      return;
    }
    if (control === "continue") {
      this.finished = true;
      modalInput(this).ready(false);
      this.scene.start(MAP);
    } else {
      this.restartOpen = true;
      this.scene.launch(RESTART, { opener: this.scene.key } satisfies RestartData);
    }
  }

  private restartCard(): RestartScene {
    return this.scene.get(RESTART) as RestartScene;
  }

  private colour(name: string): number {
    return paletteColour(this, name);
  }
}
