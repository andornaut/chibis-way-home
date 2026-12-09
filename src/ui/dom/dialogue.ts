import { containsPoint } from "@andornaut/game-kit/runtime/rect";
import type { ModalFrameLayout } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { createDialoguePanel as createKitDialoguePanel } from "@andornaut/game-kit/runtime/web/ui/dom/dialoguePanel";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import type { ModalFrameView } from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";
import { setTextRole } from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";

import { DIALOGUE_PANEL_ALPHA } from "../../data/dialogues.ts";
import { DIALOGUE_LAYOUT } from "../../data/layout.ts";
import type { DialogueSpeaker } from "../../data/types/index.ts";
import type { DialogueControl } from "../dialogue/conversation.ts";
import { DIALOGUE_PORTRAIT_SIZE, DIALOGUE_SCREEN, dialogueSpeakerLayout } from "../layout/index.ts";
import { measuredActions } from "./actions.ts";
import { textButton } from "./card.ts";
import { cardFramePlacement } from "./cardFrame.ts";
import { registerLayout, rendered } from "./layout.ts";

// The dialogue panel in the HTML UI (dialogue.css, on ui.css): art's ui-dialogue-box at the
// panel's alpha across the top of the view, the portrait in art's ui-portrait-frame at the
// speaker's end, the speaker's name tab in art's ui-name-tab of their colour above the panel's
// other end, and the paragraph's text column. Barks and unlock notices show it, and a gift room
// shows it above its card (room.ts). A conversation shows the same portrait, name tab and words in
// the lead column of the kit's dialogue panel (createDialogueView).

const { box } = DIALOGUE_SCREEN;
const { nameTab } = DIALOGUE_LAYOUT;

// The layout properties dialogue.css reads, in base px, written on each panel's scene view.
export const DIALOGUE_PANEL_LAYOUT: LayoutValues = {
  "--dialogue-alpha": DIALOGUE_PANEL_ALPHA,
  "--dialogue-frame": dialogueSpeakerLayout("left").portraitFrame.width,
  "--dialogue-frame-inset": DIALOGUE_LAYOUT.portraitInset,
  "--dialogue-height": box.height,
  "--dialogue-padding": DIALOGUE_SCREEN.padding,
  "--dialogue-portrait": DIALOGUE_PORTRAIT_SIZE,
  "--dialogue-tab-end": nameTab.endInset,
  "--dialogue-tab-height": nameTab.height,
  "--dialogue-tab-inset": nameTab.inset,
  "--dialogue-tab-overhang": nameTab.overhang,
  // The text column's left edge in from the panel's, beside each speaker's portrait.
  "--dialogue-text-left": dialogueSpeakerLayout("left").textX - box.x,
  "--dialogue-text-right": dialogueSpeakerLayout("right").textX - box.x,
  "--dialogue-text-width": DIALOGUE_SCREEN.text.width,
  "--dialogue-width": box.width,
  "--dialogue-x": box.x,
  "--dialogue-y": box.y,
};

// A paragraph as the panel shows it: its speaker's side, and their name tab, or none for a null
// name; a heading is a bold first line above the text, in place of a name tab. The text is a
// string, or nodes such as inline control illustrations (createActionHelp).
export type PanelParagraph = {
  readonly heading?: string;
  readonly side: DialogueSpeaker["side"];
  readonly text: string | readonly Node[];
} & (
  { readonly colour: DialogueSpeaker["colour"]; readonly name: string } | { readonly name: null }
);

export interface DialoguePanelView {
  readonly element: HTMLElement;
  // The bold first line, shown for a paragraph with a heading.
  readonly heading: HTMLElement;
  // The paragraph's text, which announces each new paragraph politely.
  readonly line: HTMLElement;
  // The portrait, whose source the caller sets. Its name is the name tab's, so it has none.
  readonly portrait: HTMLImageElement;
  // The speaker's name tab, the region's heading.
  readonly tab: HTMLElement;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className: string,
) => {
  const created = document.createElement(tag);
  created.className = className;
  return created;
};

// An empty panel, its parts identified by id.
export function createDialoguePanel(document: Document, id: string): DialoguePanelView {
  const panel = element(document, "div", "dialogue-panel");
  const frame = element(document, "div", "dialogue-portrait-frame");
  const portrait = element(document, "img", "dialogue-portrait");
  portrait.alt = "";
  frame.append(portrait);
  const tab = element(document, "h2", "dialogue-name-tab ui-frame");
  setTextRole("dialogueName", tab);
  tab.id = `${id}-name`;
  tab.hidden = true;
  const words = element(document, "div", "dialogue-words");
  const heading = element(document, "p", "dialogue-heading");
  setTextRole("dialogueHeading", heading);
  heading.hidden = true;
  const line = element(document, "p", "dialogue-line");
  setTextRole("dialogueLine", line);
  line.id = `${id}-line`;
  words.append(heading, line);
  const column = element(document, "div", "dialogue-text");
  column.append(words);
  panel.append(element(document, "div", "dialogue-box"), frame, tab, column);
  return { element: panel, heading, line, portrait, tab };
}

// Shows paragraph in panel: the portrait at the speaker's end, the name tab or heading, and the
// text.
export function showPanelParagraph(panel: DialoguePanelView, paragraph: PanelParagraph): void {
  panel.element.dataset.side = paragraph.side;
  const tabbed = paragraph.name !== null && paragraph.heading === undefined;
  panel.tab.hidden = !tabbed;
  if (paragraph.name !== null && tabbed) {
    panel.tab.dataset.colour = paragraph.colour;
    panel.tab.textContent = paragraph.name;
  }
  panel.heading.hidden = paragraph.heading === undefined;
  panel.heading.textContent = paragraph.heading ?? "";
  if (typeof paragraph.text === "string") {
    panel.line.textContent = paragraph.text;
  } else {
    panel.line.replaceChildren(...paragraph.text);
  }
}

export interface DialogueWords {
  readonly continue: string;
  // The conversation's accessible name.
  readonly label: string;
  readonly previous: string;
  readonly skip: string;
}

export interface DialogueView {
  readonly buttons: Readonly<Record<DialogueControl, HTMLButtonElement>>;
  // The conversation card: role dialog, named by its label, holding the lead column and the
  // buttons.
  readonly dialog: HTMLElement;
  // The kit's dialogue panel frame, which the scene opens on the modal layer.
  readonly frame: ModalFrameView;
  // The lead column's portrait, name tab and words, which showPanelParagraph fills.
  readonly panel: DialoguePanelView;
  // The cleared stage's preview, filling the view behind a departure's card; the caller sets its
  // source.
  readonly preview: HTMLImageElement;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  // The play view the conversation fills; a press outside it is on a letterbox bar.
  readonly view: HTMLElement;
  // Measures and places the card; undefined while it is not rendered.
  layout(): ModalFrameLayout | undefined;
}

// The lead column is as wide as the panel's text column, so a paragraph wraps as the dialogue copy
// rules measure it.
const DIALOGUE_LEAD = DIALOGUE_SCREEN.text.width;

// A conversation on the kit's dialogue panel (modalFrame.css), a large card centred in the view:
// the lead column holds the portrait in art's ui-portrait-frame at the speaker's side, the
// speaker's name tab in art's ui-name-tab of their colour, and the paragraph; the footer beside it
// puts Previous at its start edge and Next at its end; Skip is in the header's end slot. The focus
// order is Skip, then Previous when visible, then Next. The card's skin is at the panel's alpha. A
// departure fills the view with the cleared stage preview behind the card.
export function createDialogueView(
  document: Document,
  departure: boolean,
  id: string,
  words: DialogueWords,
): DialogueView {
  const root = element(document, "div", "dialogue-scene");
  writeLayoutProperties(DIALOGUE_PANEL_LAYOUT, root);
  const view = element(document, "div", "ui-view");
  const preview = element(document, "img", "dialogue-preview");
  preview.alt = "";
  preview.hidden = !departure;
  const buttons = {
    continue: textButton(document, words.continue, true),
    previous: textButton(document, words.previous),
    skip: textButton(document, words.skip),
  };
  buttons.continue.dataset.control = "continue";
  buttons.previous.dataset.control = "previous";
  buttons.previous.hidden = true;
  buttons.skip.dataset.control = "skip";
  const kit = createKitDialoguePanel(document, {
    backdropCover: "viewport",
    cardClassName: "dialogue-card",
    id,
    label: words.label,
    next: buttons.continue,
    previous: buttons.previous,
    skinClassName: "ui-frame ui-card-skin dialogue-card-skin",
    skip: buttons.skip,
  });
  const { frame } = kit;
  kit.portrait.classList.add("dialogue-portrait-frame");
  const portrait = element(document, "img", "dialogue-portrait");
  portrait.alt = "";
  kit.portrait.append(portrait);
  // The name tab reads as the paragraph's heading, as the panel's does.
  const tab = kit.speaker;
  tab.classList.add("dialogue-name-tab", "ui-frame");
  tab.setAttribute("role", "heading");
  tab.setAttribute("aria-level", "2");
  tab.id = `${id}-name`;
  tab.hidden = true;
  const heading = element(document, "p", "dialogue-heading");
  setTextRole("dialogueHeading", heading);
  heading.hidden = true;
  kit.words.before(heading);
  kit.words.id = `${id}-line`;
  view.append(preview, frame.element);
  root.append(view);
  const layout = () => {
    if (!rendered(frame.element)) {
      return undefined;
    }
    const { context } = cardFramePlacement({
      close: false,
      family: "large",
      titled: false,
    });
    // CLEANUP (added 2026-12-09): the kit's dialogue panel layout (kit.layout) gives a hidden
    // Previous its measured zero size, which the footer arrangement refuses, so the card is never
    // placed. These are kit.layout's parts with a hidden action's size as measuredActions gives
    // it. Return to kit.layout once the kit leaves hidden footer actions unsized.
    const [previous, next] = measuredActions(frame.footer, [buttons.previous, buttons.continue]);
    return frame.layout(
      { ...context, lead: DIALOGUE_LEAD },
      {
        ...(buttons.skip.hidden ? {} : { end: { content: buttons.skip } }),
        footer: {
          actions: [
            { ...previous!, edge: "start" },
            { ...next!, edge: "end" },
          ],
        },
        lead: { content: kit.lead },
      },
    ).frame;
  };
  registerLayout(layout, frame.card);
  return {
    buttons,
    dialog: frame.card,
    frame,
    layout,
    panel: { element: kit.lead, heading, line: kit.words, portrait, tab },
    preview,
    root,
    view,
  };
}

export interface StatusPanelView {
  readonly panel: DialoguePanelView;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
}

// A bark's or an unlock notice's view: a polite status region holding the panel, which starts
// hidden. The panel takes no presses itself; its scene reads taps on it from the page.
export function createStatusPanel(document: Document, id: string): StatusPanelView {
  const root = element(document, "div", "dialogue-status-scene");
  writeLayoutProperties(DIALOGUE_PANEL_LAYOUT, root);
  const view = element(document, "div", "ui-view");
  const status = element(document, "div", "dialogue-status");
  status.setAttribute("role", "status");
  const panel = createDialoguePanel(document, id);
  panel.element.hidden = true;
  status.append(panel.element);
  view.append(status);
  root.append(view);
  return { panel, root };
}

// Whether a point in client px is on panel's drawn box or its shown name tab, the panel's one
// press area.
export function onPanel(panel: DialoguePanelView, x: number, y: number): boolean {
  return (
    !panel.element.hidden &&
    (containsPoint(panel.element.getBoundingClientRect(), x, y) ||
      (!panel.tab.hidden && containsPoint(panel.tab.getBoundingClientRect(), x, y)))
  );
}
