import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { CARD_CONTENT, DEATH_CARD } from "../../data/layout.ts";
import type { DeathAction } from "../input/deathInput.ts";
import type { StatsMetricRow } from "../layout/index.ts";
import { type CardFrame, createCardFrame } from "./cardFrame.ts";
import { createRunStats } from "./runStats.ts";
import { textButton } from "./textButton.ts";

// The required death card in the HTML UI (death.css, on cardFrame.ts): the zone's name as its
// title, the stage and progress lines, the antagonist's statement, the stage's metrics and the
// totals in two columns either side of an ink divider, and Back to title and Try again side by
// side, centred in the frame's footer below its scrolling body. It has no close: only its actions
// leave it.

export interface DeathCardWords {
  // Each button's key and label, in the order the keyboard's focus moves through them.
  readonly actions: readonly { readonly key: DeathAction; readonly label: string }[];
  // The card's accessible name.
  readonly label: string;
  readonly progress: string;
  readonly stage: string;
  // The current stage's metrics, in the column's order.
  readonly stats: readonly StatsMetricRow[];
  readonly statement?: string;
  readonly title: string;
  readonly totals: readonly StatsMetricRow[];
}

export interface DeathCardView {
  readonly buttons: Readonly<Record<DeathAction, HTMLButtonElement>>;
  // The card itself: role alertdialog, named by its label and described by its lines.
  readonly dialog: HTMLElement;
  readonly frame: CardFrame;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
}

// The layout properties death.css reads, written on the card's view: the line box of one line and
// the gap between stacked lines.
export const DEATH_LAYOUT: LayoutValues = {
  "--death-line": CARD_CONTENT.lineHeight,
  "--death-row-gap": CARD_CONTENT.rowGap,
};

const ID = "death-card";

// The death card for words. Its actions are Back to title and primary Try again, left to right in
// screen and focus order.
export function createDeathCard(document: Document, words: DeathCardWords): DeathCardView {
  const line = (key: string, text: string) => {
    const paragraph = document.createElement("p");
    paragraph.className = "ui-death-line ui-text-body";
    paragraph.id = `${ID}-${key}`;
    paragraph.textContent = text;
    return paragraph;
  };
  // The stage's metrics beside the totals, and two actions side by side.
  const frame = createCardFrame(document, {
    alert: true,
    className: "ui-death-card",
    id: ID,
    sceneClassName: "ui-death-scene",
    title: words.title,
    width: "medium",
  });
  writeLayoutProperties(DEATH_LAYOUT, frame.root);
  const identity = document.createElement("div");
  identity.className = "ui-death-identity";
  identity.append(line("stage", words.stage), line("progress", words.progress));
  const statement = words.statement === undefined ? [] : [line("statement", words.statement)];
  // Named by its label, which says more than its title, and described by its lines.
  frame.dialog.removeAttribute("aria-labelledby");
  frame.dialog.setAttribute("aria-label", words.label);
  frame.dialog.setAttribute(
    "aria-describedby",
    [...identity.children, ...statement].map(({ id }) => id).join(" "),
  );
  const stats = createRunStats(document, { columnGap: 0, divider: DEATH_CARD.dividerWidth }, [
    words.stats,
    words.totals,
  ]);
  const buttons = Object.fromEntries(
    words.actions.map(({ key, label }) => {
      const button = textButton(document, label, key === "retry");
      button.dataset.action = key;
      return [key, button];
    }),
  ) as Record<DeathAction, HTMLButtonElement>;
  frame.content.append(identity, ...statement, stats);
  frame.setFooter(words.actions.map(({ key }) => buttons[key]));
  return {
    buttons,
    dialog: frame.dialog,
    dispose: () => frame.dispose(),
    frame,
    root: frame.root,
  };
}
