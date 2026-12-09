// @vitest-environment happy-dom
import { arrangeActions } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { MODAL_FRAME, placeModalFrame } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { MODAL_END_CLASS } from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";
import { expect, it } from "vitest";

import { DIALOGUES, SPEAKERS } from "../../data/dialogues.ts";
import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import { dialogueParagraphs } from "../dialogue/conversation.ts";
import { MENU_PAGE_FRAME, ROOM_SCREEN, SKILL_ROOM } from "../layout/index.ts";
import { createRoomView, ROOM_GIFT_CONTENT } from "./room.ts";

const COLOURS = {
  cream: 0xead4aa,
  ink: 0x181425,
  navy: 0x262b44,
  white: 0xffffff,
  yellow: 0xfee761,
};
const WORDS = { actions: TEXT.buttons, icons: TEXT.actionIcons };

function giftWords() {
  const skill = TEXT.skills.dash;
  const paragraph = dialogueParagraphs(SPEAKERS, TEXT, DIALOGUES["dash-gift"]!)[0]!;
  return {
    paragraph,
    skill,
    words: {
      ...WORDS,
      action: TEXT.room.continue,
      gift: { description: skill.description, disc: skill.title, paragraph, title: skill.title },
      name: "",
    },
  };
}

const named = (root: HTMLElement, attribute: string, element: Element) =>
  root.querySelector(`#${element.getAttribute(attribute)}`)?.textContent;

it("names an ordinary room page by its heading, with a sole enabled secondary Leave at its end", () => {
  const name = TEXT.rooms.test!.name;
  const view = createRoomView(document, COLOURS, { ...WORDS, action: TEXT.room.leave, name });
  const page = view.root.querySelector<HTMLElement>(".room-page")!;
  const buttons = [...view.root.querySelectorAll("button")];
  expect({
    buttons: buttons.map(({ textContent }) => textContent),
    disabled: view.leave.disabled,
    end: view.leave.parentElement?.classList.contains(MODAL_END_CLASS),
    heading: view.root.querySelector("h2")?.textContent,
    name: named(view.root, "aria-labelledby", page),
    primary: view.leave.classList.contains("ui-text-button-primary"),
    role: page.getAttribute("role"),
    sole: buttons[0] === view.leave,
  }).toEqual({
    buttons: [TEXT.room.leave],
    disabled: false,
    end: true,
    heading: name,
    name,
    primary: false,
    role: "dialog",
    sole: true,
  });
  expect(page.hasAttribute("aria-modal")).toBe(false);
  expect([view.card, view.glyph, view.panel]).toEqual([undefined, undefined, undefined]);
});

it("names a gift room by its skill, described by the skill's text, with a sole primary action", () => {
  const { paragraph, skill, words } = giftWords();
  const view = createRoomView(document, COLOURS, words);
  const card = view.root.querySelector<HTMLElement>("[aria-describedby]")!;
  const buttons = [...view.root.querySelectorAll("button")];
  expect({
    buttons: buttons.map(({ textContent }) => textContent),
    card: named(view.root, "aria-labelledby", card),
    helper: [view.panel?.tab.textContent, view.panel?.line.textContent],
    images: [view.glyph?.alt, view.panel?.portrait.alt],
    name: named(view.root, "aria-labelledby", view.root),
    primary: view.leave.classList.contains("ui-text-button-primary"),
    roles: [view.root.getAttribute("role"), card.getAttribute("role")],
  }).toEqual({
    buttons: [TEXT.room.continue],
    card: skill.title,
    helper: [paragraph.name, paragraph.text],
    images: ["", ""],
    name: skill.title,
    primary: true,
    roles: ["region", "dialog"],
  });
  // The description shows its control placeholders as illustrations.
  const description = named(view.root, "aria-describedby", card);
  expect(description).toBeTruthy();
  expect(description).not.toMatch(/\{\w+\}/u);
  // The card is part of the room: opened without modal isolation, nothing takes the presses
  // outside it.
  document.body.append(view.root);
  const session = view.card!.frame.open({ modal: false });
  expect(view.root.querySelector<HTMLElement>(".ui-modal-backdrop")?.hidden).toBe(true);
  expect([card.hasAttribute("aria-modal"), card.inert]).toEqual([false, false]);
  session.close();
  view.root.remove();
});

it("keeps authoring gift glyphs and dialogue portraits independent of a live room", () => {
  const { words } = giftWords();
  const live = createRoomView(document, COLOURS, words);
  document.body.append(live.root);
  live.glyph!.src = "blob:runtime-glyph";
  const authored = createRoomView(document, COLOURS, words);
  expect(authored.glyph!.getAttribute("src")).toBeNull();
  expect(authored.panel!.portrait).not.toBe(live.panel!.portrait);
  live.root.remove();
});

it("places optional secondary Talk before primary Continue and includes supplied lifetime text", () => {
  const { words } = giftWords();
  const view = createRoomView(document, COLOURS, {
    ...words,
    gift: { ...words.gift, lifetime: TEXT.room.giftLifetime },
    talk: TEXT.room.talk,
  });
  expect([...view.root.querySelectorAll("button")]).toEqual([view.talk, view.leave]);
  expect(view.talk?.textContent).toBe(TEXT.room.talk);
  expect(view.talk?.classList.contains("ui-text-button-primary")).toBe(false);
  expect(view.leave.classList.contains("ui-text-button-primary")).toBe(true);
  expect(view.root.querySelector("#room-gift-lifetime")?.textContent).toBe(TEXT.room.giftLifetime);
  expect(
    createRoomView(document, COLOURS, words).root.querySelector("#room-gift-lifetime"),
  ).toBeNull();
});

it("puts Leave's face at y 16 ending at x 704, the name centred clear of it and the menu entry", () => {
  const leave = { height: TEXT_BUTTON.height, width: 81 };
  const { end, title } = placeModalFrame(
    { ...MENU_PAGE_FRAME, end: leave },
    { body: 0, title: { height: 28 } },
  );
  expect(end).toEqual({ ...leave, x: 704 - leave.width, y: 16 });
  expect([end!.y, end!.x + end!.width]).toEqual([ROOM_SCREEN.leave.y, ROOM_SCREEN.leave.right]);
  expect(title.x + title.width).toBeLessThanOrEqual(end!.x - CARD_CONTENT.gap);
  expect(title.x + title.width / 2).toBe(SCREEN.width / 2);
  expect(title.x).toBeGreaterThanOrEqual(MENU_PAGE_FRAME.titleClearance);
});

it("centres the gift action in the footer, 16 in from the view's bottom", () => {
  const size = { height: TEXT_BUTTON.height, width: 106 };
  const { footer } = SKILL_ROOM;
  expect(footer).toEqual({
    height: TEXT_BUTTON.height,
    width: SCREEN.width - 2 * CARD_CONTENT.padding,
    x: CARD_CONTENT.padding,
    y: 296,
  });
  const [action] = arrangeActions({ width: footer.width }, [
    { key: "continue", role: "primary", size },
  ]).actions;
  expect(action).toMatchObject({ face: { ...size, x: 291, y: 0 } });
  expect(footer.x + 291 + size.width / 2).toBe(SCREEN.width / 2);
});

it.each([81, 100, 132])(
  "centres a gift card %i tall between the panel and the footer's press area",
  (height) => {
    const padding = CARD_CONTENT.padding;
    const title = 17;
    const { card } = placeModalFrame(
      {
        content: ROOM_GIFT_CONTENT,
        families: CARD_WIDTH,
        family: "large",
        gap: CARD_CONTENT.gap,
        margin: MODAL_FRAME.margin,
        padding,
      },
      { body: height - title - 3 * padding, title: { height: title } },
    );
    const { bounds } = SKILL_ROOM;
    expect(card).toEqual({
      height,
      width: CARD_WIDTH.large,
      x: (SCREEN.width - CARD_WIDTH.large) / 2,
      y: bounds.y + Math.floor((bounds.height - height) / 2),
    });
    expect(card.y + card.height).toBeLessThanOrEqual(bounds.y + bounds.height);
  },
);
