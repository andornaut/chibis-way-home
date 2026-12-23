import { PAGE_BACK_EVENT } from "@andornaut/game-kit/runtime/web/pwa/backNavigation";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { Scene } from "phaser";

import { TEXT } from "../data/text.ts";
import { createCard } from "../ui/index.ts";
import { openCardModal } from "./cardModal.ts";
import { bindSceneButtons } from "./domTaps.ts";
import { mountSceneView } from "./domUi.ts";
import { showModalBackdrop } from "./modalBackdrop.ts";
import { modalInput } from "./modalInput.ts";

export interface ExitData {
  readonly accepted: () => Promise<boolean>;
  readonly canLeave: () => boolean;
  readonly cancelled: () => void;
  readonly words: { readonly question: string; readonly title: string };
}

// Confirms a pending platform Back. The caller owns its native continuation, not this card.
export class ExitScene extends Scene {
  private request!: ExitData;
  private decided = false;
  private accepting = false;
  private closeModal: (() => void) | undefined;
  private pending: (accepting: boolean) => void = () => {};
  private exitButton: HTMLButtonElement | undefined;

  constructor() {
    super("exit");
  }

  init(data: ExitData): void {
    this.request = data;
    this.decided = false;
    this.accepting = false;
    this.closeModal = undefined;
    this.exitButton = undefined;
  }

  create(): void {
    const card = createCard(document, "exit-card", {
      actions: [
        { key: "cancel", label: TEXT.restart.cancel },
        { key: "exit", label: TEXT.start.exit, primary: true },
      ],
      close: TEXT.update.close,
      text: this.request.words.question,
      title: this.request.words.title,
      width: "small",
    });
    card.root.hidden = true;
    this.exitButton = card.buttons.exit;
    this.pending = (accepting) => {
      for (const button of Object.values(card.buttons)) {
        button.disabled = accepting;
      }
      if (card.close !== undefined) {
        card.close.disabled = accepting;
      }
      if (!accepting) {
        this.update();
        focusTarget(card.dialog);
      }
    };
    this.update();
    const input = modalInput(this);
    const backdrop = showModalBackdrop(this);
    const cancel = () => this.decide(false);
    // Back cancels only while this card takes input, so a card pinned above it, such as the update
    // offer, receives it. While the backdrop is pending, the card's open scope already refuses
    // Back to every scene under it.
    const onBack = (event: Event) => {
      if (!this.decided && this.sys.isActive() && input.accepts(event)) {
        event.stopImmediatePropagation();
        cancel();
      }
    };
    window.addEventListener(PAGE_BACK_EVENT, onBack, true);
    const stopButtons = bindSceneButtons(
      input,
      { gate: input },
      [
        { activate: cancel, element: card.buttons.cancel },
        { activate: () => this.decide(true), element: card.buttons.exit },
        ...(card.close === undefined ? [] : [{ activate: cancel, element: card.close }]),
      ],
      card.root,
    );
    let shown = true;
    this.events.once("shutdown", () => {
      shown = false;
      this.decided = true;
      this.closeModal?.();
      this.closeModal = undefined;
      stopButtons();
      window.removeEventListener(PAGE_BACK_EVENT, onBack, true);
    });
    mountSceneView(this, card.root, card);
    void backdrop.ready.then(() => {
      if (shown && !this.decided) {
        card.root.hidden = false;
        this.closeModal = openCardModal(this, { close: cancel }, card.frame);
      }
    });
  }

  back(): void {
    void this.decide(false);
  }

  override update(): void {
    if (this.exitButton !== undefined && !this.decided) {
      const disabled = this.accepting || !this.request.canLeave();
      if (this.exitButton.disabled !== disabled) {
        this.exitButton.disabled = disabled;
      }
    }
  }

  private async decide(accepted: boolean): Promise<void> {
    if (this.decided || this.accepting || !this.sys.isActive() || !modalInput(this).accepts()) {
      return;
    }
    if (accepted) {
      if (!this.request.canLeave()) {
        this.update();
        return;
      }
      this.accepting = true;
      this.pending(true);
      let left = false;
      try {
        left = await this.request.accepted();
      } catch (error) {
        // A refused or failed native continuation leaves the confirmation available.
        console.warn("The Back continuation failed", error);
      }
      if (this.decided || !this.sys.isActive()) {
        return;
      }
      if (!left) {
        this.accepting = false;
        this.pending(false);
        return;
      }
    }
    this.decided = true;
    this.closeModal?.();
    this.closeModal = undefined;
    this.scene.stop();
    if (!accepted) {
      this.request.cancelled();
    }
  }
}
