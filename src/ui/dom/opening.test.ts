// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";

import { CARD_CONTENT, TEXT_BUTTON } from "../../data/layout.ts";
import { OPENING } from "../../data/opening.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import { actionRole } from "./actions.ts";
import { createOpeningView, type OpeningView, showOpeningCaption } from "./opening.ts";

const WORDS = { ...TEXT.dialogue, name: TEXT.opening.name };
const FACES = { continue: 120, previous: 72, skip: 72 } as const;

// Gives view's shown buttons their faces and its frame the play view's box, so the kit lays it out.
function render(view: OpeningView): void {
  document.body.append(view.root);
  vi.spyOn(view.frame.element, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, SCREEN.width, SCREEN.height),
  );
  for (const [action, width] of Object.entries(FACES)) {
    const button = view.buttons[action as keyof typeof FACES];
    button.style.width = `${width}px`;
    button.style.height = `${TEXT_BUTTON.height}px`;
    // A hidden button has no box, as in a browser, so it measures no size.
    vi.spyOn(button, "getClientRects").mockImplementation(
      () => (button.hidden ? [] : [new DOMRect()]) as unknown as DOMRectList,
    );
  }
}

it("names the opening story region and its actions from the text data", () => {
  const view = createOpeningView(document, WORDS);
  expect(view.frame.card.getAttribute("role")).toBe("region");
  expect(view.frame.card.getAttribute("aria-label")).toBe(TEXT.opening.name);
  for (const action of ["continue", "previous", "skip"] as const) {
    const button = view.buttons[action];
    expect(button.textContent).toBe(TEXT.dialogue[action]);
    expect(button.dataset.control).toBe(action);
    expect(button.disabled).toBe(false);
    expect(button.hidden).toBe(action === "previous");
  }
  expect(actionRole(view.buttons.continue)).toBe("primary");
  expect(actionRole(view.buttons.previous)).toBe("secondary");
  expect(actionRole(view.buttons.skip)).toBe("secondary");
  expect(view.buttons.continue.querySelector("svg, img")).toBeNull();
  expect(
    Object.values(view.buttons).filter((button) => button.hasAttribute("data-default-action")),
  ).toEqual([view.buttons.continue]);
});

it("announces each caption as plain text without measuring during playback", () => {
  const view = createOpeningView(document, WORDS);
  document.body.append(view.root);
  const measure = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(() => {
      throw new Error("The opening must not measure while a caption changes");
    });
  try {
    expect(view.caption.getAttribute("aria-live")).toBe("polite");
    expect(view.caption.textContent).toBe("");
    for (const beat of OPENING) {
      const text = TEXT.lines[beat.text]!;
      showOpeningCaption(text, view);
      expect(view.caption.textContent).toBe(text);
      expect(view.caption.children).toHaveLength(0);
    }
    expect(measure).not.toHaveBeenCalled();
  } finally {
    measure.mockRestore();
    view.root.remove();
  }
});

it.each([false, true])(
  "places Skip in the header's end slot and Previous and Next at the footer's edges (Previous shown %s)",
  (shown) => {
    const view = createOpeningView(document, WORDS);
    render(view);
    try {
      const { buttons } = view;
      buttons.previous.hidden = !shown;
      const placed = view.layout()!;
      const footer = SCREEN.width - 2 * CARD_CONTENT.padding;
      expect(placed.variant).toBe("page");
      expect(placed.footer!.width).toBe(footer);
      expect(placed.footer!.y + placed.footer!.height).toBe(SCREEN.height - CARD_CONTENT.padding);
      expect(buttons.skip.parentElement?.classList.contains("ui-modal-end")).toBe(true);
      expect(placed.end!.x + placed.end!.width).toBe(SCREEN.width - CARD_CONTENT.padding);
      expect(view.caption.closest(".ui-modal-body")).not.toBeNull();
      // The focus order: Skip, then Previous when shown, then Next.
      expect([...view.root.querySelectorAll("button")]).toEqual([
        buttons.skip,
        buttons.previous,
        buttons.continue,
      ]);
      if (shown) {
        expect(Number(buttons.previous.style.getPropertyValue("--ui-action-x"))).toBe(0);
      }
      expect(Number(buttons.continue.style.getPropertyValue("--ui-action-x"))).toBe(
        footer - FACES.continue,
      );
      // A hidden Skip leaves the header.
      buttons.skip.hidden = true;
      view.layout();
      expect(view.root.contains(buttons.skip)).toBe(false);
    } finally {
      vi.restoreAllMocks();
      view.root.remove();
    }
  },
);
