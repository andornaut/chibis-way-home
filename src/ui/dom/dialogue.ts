import { containsPoint } from "@andornaut/game-kit/runtime/rect";
import type { ActionArrangement } from "@andornaut/game-kit/runtime/ui/actionGroup";
import {
  createHostedDialoguePanel,
  type DialogueSide,
  type HostedDialoguePanelView,
} from "@andornaut/game-kit/runtime/web/ui/dom/dialoguePanel";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import { setTextRole } from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";

import { DIALOGUE_PANEL_ALPHA } from "../../data/dialogues.ts";
import { CARD_CONTENT, DIALOGUE_LAYOUT, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { DialogueSpeaker } from "../../data/types/index.ts";
import type { DialogueControl, DialogueParagraph } from "../dialogue/conversation.ts";
import { DIALOGUE_PORTRAIT_SIZE, DIALOGUE_SCREEN, dialogueSpeakerLayout } from "../layout/index.ts";
import { createActions } from "./actions.ts";
import { textButton } from "./card.ts";
import { rendered, watchLayout } from "./refit.ts";

// The dialogue panel in the HTML UI (dialogue.css, on ui.css): art's ui-dialogue-box at the
// panel's alpha across the top of the view, the portrait in art's ui-portrait-frame at the
// speaker's side, the speaker's name tab in art's ui-name-tab of their colour above the panel's
// other end, and the paragraph's text column, each placed by the side in data-ui-dialogue-side.
// A conversation holds the kit's hosted dialogue panel in it, with Previous and Next on the kit's
// paging row across the view's bottom and Skip at the top right; barks, unlock notices and gift
// rooms (room.ts) show the game's own panel with the same parts and no paging.

const { box } = DIALOGUE_SCREEN;
const { nameTab } = DIALOGUE_LAYOUT;

// The paging row across the view, the card padding in from each side: Previous at its start edge
// and Next at its end, alone or together.
const PAGING_WIDTH = SCREEN.width - 2 * CARD_CONTENT.padding;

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

// Every dialogue action row shares the existing bottom page inset.
export const DIALOGUE_FOOTER_LAYOUT: LayoutValues = {
  "--dialogue-action-height": TEXT_BUTTON.height,
  "--dialogue-footer-bottom": DIALOGUE_LAYOUT.departureInset,
};

// The kit's dialogue side for a speaker's portrait side.
function dialogueSide(side: DialogueSpeaker["side"]): DialogueSide {
  return side === "left" ? "start" : "end";
}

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

// The portrait image in its frame, for the caller to set.
function createPortrait(document: Document, frame: HTMLElement): HTMLImageElement {
  const portrait = element(document, "img", "dialogue-portrait");
  portrait.alt = "";
  frame.append(portrait);
  return portrait;
}

// tab as the speaker's name tab: art's frame and the name's text role, the panel's heading.
function nameTabPart(id: string, tab: HTMLElement): void {
  tab.classList.add("dialogue-name-tab", "ui-frame");
  setTextRole("dialogueName", tab);
  tab.id = `${id}-name`;
}

// An empty panel without paging, its parts identified by id.
export function createDialoguePanel(document: Document, id: string): DialoguePanelView {
  const panel = element(document, "div", "dialogue-panel");
  const frame = element(document, "div", "dialogue-portrait-frame");
  const portrait = createPortrait(document, frame);
  const tab = element(document, "h2", "");
  nameTabPart(id, tab);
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

// Shows paragraph in panel: the portrait at the speaker's side, the name tab or heading, and the
// text.
export function showPanelParagraph(panel: DialoguePanelView, paragraph: PanelParagraph): void {
  panel.element.dataset.uiDialogueSide = dialogueSide(paragraph.side);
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
  // The full-area backdrop under the panel, which takes presses off the navigation buttons.
  readonly backdrop: HTMLElement;
  readonly buttons: Readonly<Record<DialogueControl, HTMLButtonElement>>;
  // The conversation: role dialog, named by its label, holding the panel and the buttons.
  readonly dialog: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
  // The paging row's host across the view's bottom.
  readonly footer: HTMLElement;
  // The paragraph's text in the kit's words.
  readonly line: HTMLElement;
  // The kit's hosted dialogue panel in the game's panel.
  readonly panel: HostedDialoguePanelView;
  // The portrait in the kit's portrait part, whose source the caller sets.
  readonly portrait: HTMLImageElement;
  // The cleared stage's preview, filling the view behind a departure's panel; the caller sets its
  // source.
  readonly preview: HTMLImageElement;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  // Places Previous and Next on the paging row; undefined while the conversation is not rendered.
  layout(): ActionArrangement<HTMLElement> | undefined;
}

// A conversation on the kit's hosted dialogue panel (dialoguePanel) in the game's panel: the
// kit's lead column takes the panel's width, its portrait, speaker and words drawn as the game's
// portrait frame, name tab and text column. Previous and Next are the kit's paging row in the
// footer host across the view's bottom, Previous at its left edge and Next at its right, alone or
// together; Skip has its own top-right group after it, so the keyboard's focus moves Previous
// when visible and then Next, then Skip. A departure fills the view with the cleared stage
// preview behind the same bottom row.
export function createDialogueView(
  document: Document,
  departure: boolean,
  id: string,
  words: DialogueWords,
): DialogueView {
  const root = element(document, "div", "dialogue-scene");
  writeLayoutProperties(
    {
      ...DIALOGUE_PANEL_LAYOUT,
      ...DIALOGUE_FOOTER_LAYOUT,
      "--dialogue-conversation-gap": DIALOGUE_LAYOUT.text.gap,
    },
    root,
  );
  const backdrop = element(document, "div", "ui-backdrop");
  const view = element(document, "div", "ui-view");
  const preview = element(document, "img", "dialogue-preview");
  preview.alt = "";
  preview.hidden = !departure;
  const dialog = element(document, "section", "dialogue-region");
  dialog.id = id;
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-label", words.label);
  const buttons = {
    continue: textButton(document, words.continue, true),
    previous: textButton(document, words.previous),
    skip: textButton(document, words.skip),
  };
  buttons.continue.dataset.control = "continue";
  buttons.previous.dataset.control = "previous";
  buttons.previous.hidden = true;
  buttons.skip.dataset.control = "skip";
  const host = element(document, "div", "dialogue-panel");
  host.append(element(document, "div", "dialogue-box"));
  const footer = element(document, "div", "dialogue-footer");
  const panel = createHostedDialoguePanel(
    {
      next: buttons.continue,
      pagingHost: footer,
      previous: buttons.previous,
      region: dialog,
      speaker: { level: 2 },
    },
    host,
  );
  panel.portrait.classList.add("dialogue-portrait-frame");
  const portrait = createPortrait(document, panel.portrait);
  nameTabPart(id, panel.speaker);
  panel.words.classList.add("dialogue-text");
  setTextRole("dialogueLine", panel.words);
  // The words hold the line in a span that trims its text box (.dialogue-words).
  const line = element(document, "span", "dialogue-words dialogue-line");
  line.id = `${id}-line`;
  panel.words.append(line);
  const topActions = createActions(document, [buttons.skip], {
    className: "dialogue-top-actions",
    width: "content",
  });
  dialog.append(host, footer, topActions.element);
  view.append(preview, dialog);
  root.append(backdrop, view);
  const layout = () =>
    rendered(dialog)
      ? panel.layout({ gap: 0, lead: box.width, paging: PAGING_WIDTH, width: box.width })
      : undefined;
  const stopLayout = watchLayout(layout, footer);
  return {
    backdrop,
    buttons,
    dialog,
    dispose() {
      stopLayout();
      topActions.dispose();
      panel.dispose();
    },
    footer,
    layout,
    line,
    panel,
    portrait,
    preview,
    root,
  };
}

// Shows paragraph in a conversation: the portrait at the speaker's side, their name tab and the
// text.
export function showConversationParagraph(
  view: DialogueView,
  paragraph: Pick<DialogueParagraph, "colour" | "name" | "side" | "text">,
): void {
  view.panel.setSide(dialogueSide(paragraph.side));
  view.panel.speaker.dataset.colour = paragraph.colour;
  view.panel.speaker.textContent = paragraph.name;
  view.line.textContent = paragraph.text;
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
