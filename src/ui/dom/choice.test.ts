// @vitest-environment happy-dom
import { STACK_BUTTON_GAP } from "@andornaut/game-kit/runtime/ui/spacing";
import { expect, it, vi } from "vitest";

import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { TEXT } from "../../data/text.ts";
import { createChoiceCard } from "./choice.ts";

const WORDS = {
  options: [
    { id: "continue", label: TEXT.dialogue.continue },
    { id: "skip", label: TEXT.dialogue.skip },
  ],
  prompt: TEXT.dialogue.label,
};
const ROOM = CARD_WIDTH.small - 2 * CARD_CONTENT.padding;

it("is an alert named and described by its prompt, with no title text or close", () => {
  const { dialog } = createChoiceCard(document, "choice", WORDS);
  expect(dialog.getAttribute("role")).toBe("alertdialog");
  expect(dialog.getAttribute("aria-label")).toBe(WORDS.prompt);
  expect(dialog.querySelector(`#${dialog.getAttribute("aria-describedby")}`)?.textContent).toBe(
    WORDS.prompt,
  );
  expect(dialog.querySelectorAll("p")).toHaveLength(1);
  expect(dialog.querySelector("h2")).toMatchObject({ hidden: true, textContent: "" });
});

it("moves the focus through its answers in their order, each enabled, by its id", () => {
  const card = createChoiceCard(document, "choice", WORDS);
  expect([...card.dialog.querySelectorAll("button")]).toEqual([...card.buttons.values()]);
  expect(
    [...card.buttons].map(([id, button]) => ({
      enabled: !button.disabled && !button.hidden,
      id,
      label: button.textContent,
    })),
  ).toEqual(WORDS.options.map(({ id, label }) => ({ enabled: true, id, label })));
});

it("centres answers that share the widest measured face, in order", () => {
  const card = createChoiceCard(document, "choice", WORDS);
  document.body.append(card.root);
  const { actions } = card;
  const room = actions.element.parentElement!;
  // The kit takes the group's room from its parent's layout width.
  room.style.padding = "0px";
  room.style.width = `${ROOM}px`;
  const bounds = vi
    .spyOn(room, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 0, ROOM, 1));
  const natural = [
    { height: TEXT_BUTTON.height, width: 120 },
    { height: TEXT_BUTTON.height, width: 64 },
  ];
  const measure = vi.spyOn(actions.group, "measure").mockReturnValue(natural);
  try {
    const arranged = actions.arrange();
    expect(arranged?.axis).toBe("stack");
    const faces = arranged?.actions.flatMap((action) => (action.hidden ? [] : [action.face]));
    const left = (ROOM - natural[0]!.width) / 2;
    expect(faces).toEqual([
      { ...natural[0], x: left, y: 0 },
      { ...natural[0], x: left, y: TEXT_BUTTON.height + STACK_BUTTON_GAP },
    ]);
  } finally {
    measure.mockRestore();
    bounds.mockRestore();
    card.root.remove();
  }
});
