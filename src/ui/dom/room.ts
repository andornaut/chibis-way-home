import { MODAL_FRAME } from "@andornaut/game-kit/runtime/ui/modalFrame";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import { createModalFrame } from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";

import { SKILL_DETAILS, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Rect } from "../../data/types/index.ts";
import { MENU_PAGE_FRAME, SKILL_ROOM } from "../layout/index.ts";
import { type ActionHelpWords, createActionHelp } from "./actionHelp.ts";
import { createActions } from "./actions.ts";
import { type CardFrame, createCardFrame, textButton } from "./card.ts";
import {
  createDialoguePanel,
  DIALOGUE_PANEL_LAYOUT,
  type DialoguePanelView,
  type PanelParagraph,
  showPanelParagraph,
} from "./dialogue.ts";
import { rendered, watchLayout } from "./refit.ts";
import { createSkillDisc } from "./skillDisc.ts";

// A room's text and controls in the HTML UI (room.css, on ui.css). An ordinary room is a menu page
// on the kit's modal frame: its name is the page's title and a sole secondary Leave is in the
// header's end slot (ROOM_SCREEN.leave). A gift room shows the helper's dialogue panel and the
// skill's card between the panel and the footer, a card that is part of the room: the scene opens
// it without modal isolation, so nothing takes the presses outside it. The footer's kit action
// group places optional secondary Talk before primary Continue.

export interface RoomViewColours {
  readonly cream: number;
  readonly ink: number;
  readonly navy: number;
  readonly white: number;
  readonly yellow: number;
}

export interface RoomViewWords extends ActionHelpWords {
  readonly action: string;
  readonly name: string;
  readonly talk?: string;
  readonly gift?: {
    readonly description: string;
    readonly disc: string;
    readonly paragraph: PanelParagraph;
    readonly title: string;
    readonly lifetime?: string;
  };
}

export interface RoomView {
  // A gift room's skill card, which the scene opens.
  readonly card: CardFrame | undefined;
  readonly leave: HTMLButtonElement;
  readonly talk: HTMLButtonElement | undefined;
  readonly glyph: HTMLImageElement | undefined;
  readonly panel: DialoguePanelView | undefined;
  readonly root: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
}

// The rect a gift card is centred in: the area between the panel and the footer, with the card
// frame's screen margin added above and below, so the card may be as tall as the area.
export const ROOM_GIFT_CONTENT: Rect = {
  height: SKILL_ROOM.bounds.height + 2 * MODAL_FRAME.margin,
  width: SCREEN.width,
  x: 0,
  y: SKILL_ROOM.bounds.y - MODAL_FRAME.margin,
};

export function roomPortraitProperties(size: Pick<Rect, "height" | "width">): LayoutValues {
  return { "--room-portrait-height": size.height, "--room-portrait-width": size.width };
}

export function roomProperties(): LayoutValues {
  return {
    ...DIALOGUE_PANEL_LAYOUT,
    "--room-description-width": SKILL_DETAILS.descriptionWidth,
    "--room-gift-shift": 0,
  };
}

// Text and controls only: the scene retains the room backdrop, cast and animation clock.
export function createRoomView(
  document: Document,
  colours: RoomViewColours,
  words: RoomViewWords,
): RoomView {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
    const element = document.createElement(tag);
    element.className = className;
    return element;
  };
  const root = make("div", "room-scene");
  root.toggleAttribute("data-gift", words.gift !== undefined);
  writeLayoutProperties(roomProperties(), root);
  const view = make("div", "ui-view room-view");
  const leave = textButton(document, words.action, words.gift !== undefined);
  leave.dataset.control = "leave";
  if (words.gift === undefined) {
    const page = createModalFrame(document, {
      cardClassName: "room-page",
      id: "room",
      title: words.name,
      titleClassName: "room-name",
    });
    // Leave is in the end slot before the first layout, which places it there, so it always shows.
    page.endSlot.append(leave);
    page.header.append(page.endSlot);
    view.append(page.element);
    root.append(view);
    const stopLayout = watchLayout(() => {
      if (rendered(page.element)) {
        page.layout(MENU_PAGE_FRAME, { end: { content: leave, height: TEXT_BUTTON.height } });
      }
    }, page.card);
    return {
      card: undefined,
      dispose() {
        stopLayout();
        page.dispose();
      },
      glyph: undefined,
      leave,
      panel: undefined,
      root,
      talk: undefined,
    };
  }
  root.setAttribute("role", "region");
  root.setAttribute("aria-labelledby", "room-title");
  const gift = words.gift;
  const panel = createDialoguePanel(document, "room-helper");
  showPanelParagraph(panel, gift.paragraph);
  // The skill details card's body, in the same width family. The card frame takes the rect it
  // centres the card in as content.
  const options = {
    className: "room-gift-card",
    content: ROOM_GIFT_CONTENT,
    id: "room",
    title: gift.title,
    width: "large",
  } as const;
  const frame = createCardFrame(document, options);
  frame.dialog.setAttribute("aria-describedby", "room-description");
  const body = make("div", "room-skill-body");
  const disc = createSkillDisc(document, colours, { ready: true }, gift.disc);
  const description = make("p", "room-description ui-text-body");
  description.id = "room-description";
  description.append(...createActionHelp(document, colours, words, gift.description));
  const copy = make("div", "room-skill-copy");
  copy.append(description);
  if (gift.lifetime !== undefined) {
    const lifetime = make("p", "room-gift-lifetime ui-text-body");
    lifetime.id = "room-gift-lifetime";
    lifetime.textContent = gift.lifetime;
    copy.append(lifetime);
    frame.dialog.setAttribute("aria-describedby", "room-description room-gift-lifetime");
  }
  body.append(disc.element, copy);
  frame.content.append(body);
  const footer = make("div", "room-footer");
  const talk = words.talk === undefined ? undefined : textButton(document, words.talk);
  if (talk !== undefined) {
    talk.dataset.control = "talk";
  }
  const actions = createActions(document, [...(talk === undefined ? [] : [talk]), leave], {
    context: { axis: "row" },
  });
  footer.append(actions.element);
  view.append(panel.element, footer);
  root.append(frame.root, view);
  return {
    card: frame,
    dispose() {
      actions.dispose();
      frame.dispose();
    },
    glyph: disc.glyph,
    leave,
    panel,
    root,
    talk,
  };
}
