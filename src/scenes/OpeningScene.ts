import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { type GameObjects, Scene } from "phaser";

import { OPENING } from "../data/opening.ts";
import { SCREEN } from "../data/screen.ts";
import { TEXT } from "../data/text.ts";
import { createOpeningPlayback } from "../progress/index.ts";
import {
  createOpeningView,
  focusKeyAction,
  layoutWithin,
  type OpeningAction,
  type OpeningView,
  showOpeningCaption,
  stepFocus,
} from "../ui/index.ts";
import { bindSceneActions } from "./domTaps.ts";
import { mountSceneView, revealSceneView, sceneDomUi } from "./domUi.ts";
import { captureTab } from "./keyboardCapture.ts";
import { modalInput } from "./modalInput.ts";
import { renderOpeningLayer } from "./openingLayer.ts";
import { fitPlayCamera } from "./playCamera.ts";
import { saveOpeningSeen } from "./save.ts";
import { paletteColour } from "./scenePalette.ts";

// The keyboard's focus order, the page's: Skip when visible, then Previous when visible, then
// Next. Next stays the default action.
const ACTIONS: readonly OpeningAction[] = ["skip", "previous", "continue"];

export class OpeningScene extends Scene {
  private view: OpeningView | undefined;
  private htmlReady = false;
  private generation = 0;
  private playback!: ReturnType<typeof createOpeningPlayback>;
  private art!: GameObjects.Container;
  private background: GameObjects.Image | undefined;
  private layers: GameObjects.Sprite[] = [];
  private focus: OpeningAction | undefined;
  private shot: object | undefined;
  private beat: object | undefined;

  constructor() {
    super("opening");
  }

  create(): void {
    fitPlayCamera(this);
    this.view = undefined;
    this.htmlReady = false;
    const generation = ++this.generation;
    this.focus = undefined;
    this.shot = undefined;
    this.beat = undefined;
    this.layers = [];
    this.playback = createOpeningPlayback(() => {
      saveOpeningSeen();
      this.scene.start("map");
    }, OPENING);
    this.add.rectangle(0, 0, SCREEN.width, SCREEN.height, paletteColour(this, "ink")).setOrigin(0);
    this.art = this.add.container(0, 0);
    this.background = undefined;
    const input = modalInput(this);
    input.open();
    input.ready(false);
    captureTab(this, true);
    this.events.once("shutdown", () => captureTab(this, false));
    const keydown = (event: KeyboardEvent) => {
      if (!input.accepts(event)) {
        return;
      }
      event.stopPropagation();
      const action = focusKeyAction(event.key, event.shiftKey, false);
      if (action === "next" || action === "previous" || action === "press") {
        event.preventDefault();
      }
      if (action === "next" || action === "previous") {
        this.focus = stepFocus(
          ACTIONS.filter((control) => this.actionAvailable(control)),
          this.focusedAction(),
          action,
        );
        if (this.htmlReady && this.focus !== undefined && this.view !== undefined) {
          focusTarget(this.view.buttons[this.focus]);
        }
      } else if (action === "press" && !event.repeat) {
        this.activate(this.focusedAction() ?? "continue");
      }
    };
    const keyup = (event: KeyboardEvent) => {
      event.stopPropagation();
      if (event.key === " ") {
        event.preventDefault();
      }
    };
    if (sceneDomUi(this) === undefined) {
      this.input.keyboard?.on("keydown", keydown);
    }
    if (sceneDomUi(this) === undefined) {
      this.input.keyboard?.on("keyup", keyup);
    }
    this.drawFrame();
    if (sceneDomUi(this) !== undefined) {
      const view = createOpeningView(document, { ...TEXT.dialogue, name: TEXT.opening.name });
      this.view = view;
      const frame = this.playback.frame();
      showOpeningCaption(TEXT.lines[frame.beat.text]!, view);
      const stop = this.watchPresses(view);

      const reveal = revealSceneView(this, view.root, []);
      this.events.once("shutdown", () => {
        ++this.generation;
        this.htmlReady = false;
        reveal.cancel();
        stop();
        view.root.removeEventListener("keydown", keydown);
        view.root.removeEventListener("keyup", keyup);
        this.view = undefined;
      });
      mountSceneView(this, view.root);
      layoutWithin(view.root);
      void reveal.revealed.then((ready) => {
        if (!ready || this.generation !== generation || this.playback.frame().finished) {
          return;
        }
        input.invalidate();
        this.htmlReady = true;
        input.ready(true);
        if (this.focus !== undefined) {
          focusTarget(view.buttons[this.focus]);
        }
      });
    }
  }

  override update(_time: number, delta: number): void {
    if (modalInput(this).accepts()) {
      this.playback.tick(delta / 1000);
    }
    this.drawFrame();
  }

  private focusedAction(): OpeningAction | undefined {
    if (!this.htmlReady) {
      return this.focus;
    }
    const active = this.view?.root.ownerDocument.activeElement;
    return ACTIONS.find(
      (action) => this.actionAvailable(action) && this.view?.buttons[action] === active,
    );
  }

  private actionAvailable(action: OpeningAction): boolean {
    return action === "skip"
      ? this.playback.canSkip()
      : action !== "previous" || this.playback.canGoBack();
  }

  private watchPresses(view: OpeningView): () => void {
    const input = modalInput(this);
    const live = () => this.htmlReady && !this.playback.frame().finished;
    const controlAt = ({
      target,
    }: {
      readonly target: EventTarget | null;
    }): OpeningAction | null => {
      if (!(target instanceof Element) || !view.root.contains(target)) {
        return null;
      }
      const action = target.closest<HTMLElement>("[data-control]")?.dataset.control;
      return ACTIONS.find((control) => control === action) ?? null;
    };
    const stop = bindSceneActions<OpeningAction>(
      { preventDefault: true, target: view.root, view: view.root },
      input,
      {
        accepts: live,
        activate: (action) => this.activate(action),
        available: (action) => this.actionAvailable(action),
        controlAt,
        controls: ACTIONS,
        element: (action) => view.buttons[action],
        land: (action) => focusTarget(view.buttons[action]),
      },
    );
    const keep = (event: Event) => event.preventDefault();
    view.root.addEventListener("touchstart", keep, { capture: true, passive: false });
    view.root.addEventListener("touchend", keep, { capture: true, passive: false });
    return () => {
      stop();
      view.root.removeEventListener("touchstart", keep, true);
      view.root.removeEventListener("touchend", keep, true);
    };
  }

  private activate(action: OpeningAction): void {
    if (
      !modalInput(this).accepts() ||
      !this.actionAvailable(action) ||
      this.playback.frame().finished
    ) {
      return;
    }
    modalInput(this).invalidate();
    if (action === "skip") {
      this.playback.skip();
    } else if (action === "previous") {
      this.playback.previous();
    } else {
      this.playback.advance();
    }
    if (!this.playback.frame().finished) {
      this.drawFrame();
    }
  }

  private drawFrame(): void {
    const frame = this.playback.frame();
    if (this.shot !== frame.shot || this.beat !== frame.beat) {
      this.layers.forEach((sprite) => sprite.destroy());
      this.background?.destroy();
      this.background = undefined;
      if (frame.shot.background !== null) {
        this.background = this.add.image(0, 0, frame.shot.background).setOrigin(0);
        this.art.add(this.background);
      }
      this.layers = frame.shot.layers.map((layer) => {
        const sprite = this.add.sprite(0, 0, layer.art);
        this.art.add(sprite);
        return sprite;
      });
      this.shot = frame.shot;
    }
    frame.layers.forEach(({ layer, pose }, index) =>
      renderOpeningLayer(layer, pose, this.layers[index]!),
    );
    if (this.beat !== frame.beat) {
      const text = TEXT.lines[frame.beat.text];
      if (text === undefined) {
        throw new Error(`Missing opening caption ${frame.beat.text}`);
      }
      if (this.view !== undefined) {
        const { buttons, root } = this.view;
        for (const control of ["previous", "skip"] as const) {
          const available = this.actionAvailable(control);
          if (
            !available &&
            (this.focus === control || root.ownerDocument.activeElement === buttons[control])
          ) {
            this.focus = "continue";
            focusTarget(buttons.continue);
          }
          buttons[control].hidden = !available;
        }
        showOpeningCaption(text, this.view);
        // A shown or hidden Skip enters or leaves the page's header.
        layoutWithin(this.view.root);
      }
      this.beat = frame.beat;
    }
  }
}
