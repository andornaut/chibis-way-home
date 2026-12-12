import { BUTTON_RESET_CLASS } from "@andornaut/game-kit/runtime/ui/uiTheme";
import { createFormRows, createSwitchGlyph } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";

import { createGameFormRow } from "../binding/index.ts";
import { SWITCH_ROWS } from "../layout/index.ts";
import { createActions } from "./actions.ts";
import { textButton } from "./card.ts";
import { type CardFrame, createCardFrame } from "./cardFrame.ts";
import { watchSwitchRows } from "./switchRows.ts";

// The Cheats card keeps the unlock buttons in a centred row above the Invincibility switch.
// Focus moves through the unlock actions, the switch, Back and the close X.

export type CheatAction = "unlockAllPowerUps" | "unlockAllZones";

export interface CheatsCardWords {
  readonly back: string;
  readonly close: string;
  readonly invulnerable: string;
  readonly invulnerableNote: string;
  readonly state: { readonly off: string; readonly on: string };
  readonly title: string;
  readonly unlockAllPowerUps: string;
  readonly unlockAllZones: string;
}

export interface CheatsCardView {
  readonly actions: Readonly<Record<CheatAction, HTMLButtonElement>>;
  readonly back: HTMLButtonElement;
  readonly closeX: HTMLButtonElement;
  readonly dialog: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
  readonly frame: CardFrame;
  readonly invincibility: HTMLButtonElement;
  readonly root: HTMLElement;
  // Shows the Invincibility switch on or off.
  showInvincibility(enabled: boolean): void;
  readonly status: HTMLElement;
}

export function createCheatsCard(
  document: Document,
  id: string,
  words: CheatsCardWords,
): CheatsCardView {
  const frame = createCardFrame(document, {
    className: "cheats-card",
    close: words.close,
    id,
    title: words.title,
    width: "medium",
  });
  const actions = {
    unlockAllPowerUps: textButton(document, words.unlockAllPowerUps),
    unlockAllZones: textButton(document, words.unlockAllZones),
  };
  const unlocks = createActions(document, [actions.unlockAllPowerUps, actions.unlockAllZones], {
    className: "ui-card-actions cheats-actions",
    context: { axis: "row" },
  });
  let enabled = false;
  const rows = createFormRows(document, SWITCH_ROWS, { className: "switch-rows cheats-rows" });
  const invincibility = createGameFormRow(document, {
    className: BUTTON_RESET_CLASS,
    getState: () => ({ checked: enabled, value: words.state[enabled ? "on" : "off"] }),
    label: words.invulnerable,
    note: words.invulnerableNote,
    switch: true,
    switchGlyph: createSwitchGlyph(document),
  });
  rows.element.append(invincibility.element);
  const status = document.createElement("p");
  status.className = "ui-card-text ui-text-body cheats-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  frame.content.append(unlocks.element, rows.element, status);
  const back = textButton(document, words.back, true);
  frame.setFooter([back]);
  frame.presses.add(unlocks.group);
  frame.presses.add(invincibility.element);
  const stopRows = watchSwitchRows(frame, [
    {
      layout: SWITCH_ROWS,
      list: rows,
      rows: [invincibility],
      states: [words.state.on, words.state.off],
    },
  ]);
  return {
    actions,
    back,
    closeX: frame.close!,
    dialog: frame.dialog,
    dispose() {
      stopRows();
      unlocks.dispose();
      frame.dispose();
    },
    frame,
    invincibility: invincibility.element,
    root: frame.root,
    showInvincibility(next) {
      enabled = next;
      invincibility.refresh();
    },
    status,
  };
}
