// @vitest-environment happy-dom
import type { ActionArrangement } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { expect, it, vi } from "vitest";

import { TEXT_BUTTON } from "../../data/layout.ts";
import { OPENING } from "../../data/opening.ts";
import { TEXT } from "../../data/text.ts";
import { PAGING_ROW } from "../layout/index.ts";
import { actionRole } from "./actions.ts";
import { createOpeningView, showOpeningCaption } from "./opening.ts";

const WORDS = { ...TEXT.dialogue, name: TEXT.opening.name };
const face = (width: number) => ({ height: TEXT_BUTTON.height, width });

it("names the opening story region and its actions from the text data", () => {
  const view = createOpeningView(document, WORDS);
  expect(view.root.getAttribute("role")).toBe("region");
  expect(view.root.getAttribute("aria-label")).toBe(TEXT.opening.name);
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
});

it("keeps Previous and Next in the footer, with Skip in a separate action group", () => {
  const view = createOpeningView(document, WORDS);
  expect([...view.root.querySelectorAll("button")]).toEqual([
    view.buttons.previous,
    view.buttons.continue,
    view.buttons.skip,
  ]);
  expect([...view.actions.element.children]).toEqual([
    view.buttons.previous,
    view.buttons.continue,
  ]);
  expect(
    Object.values(view.buttons).filter((button) => button.hasAttribute("data-default-action")),
  ).toEqual([view.buttons.continue]);
  expect(view.actions.element.parentElement?.classList.contains("opening-footer")).toBe(true);
  const skipGroup = view.buttons.skip.parentElement!;
  expect(skipGroup.matches(".opening-skip[data-ui-layout]")).toBe(true);
  expect([...skipGroup.children]).toEqual([view.buttons.skip]);
  expect(skipGroup.closest(".opening-footer")).toBeNull();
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
  "pins Previous to the paging row's left edge and Next to its right (Previous shown %s)",
  (shown) => {
    const view = createOpeningView(document, WORDS);
    document.body.append(view.root);
    try {
      vi.spyOn(view.actions.element.parentElement!, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, PAGING_ROW.width, TEXT_BUTTON.height),
      );
      vi.spyOn(view.actions.group, "measure").mockReturnValue([face(72), face(120)]);
      view.buttons.previous.hidden = !shown;
      const row = view.actions.arrange() as ActionArrangement<HTMLElement>;
      const faces = new Map(
        row.actions.flatMap((action) => (action.hidden ? [] : [[action.key, action.face]])),
      );
      expect(row.group.width).toBe(PAGING_ROW.width);
      expect(faces.get(view.buttons.previous)).toEqual(
        shown ? { ...face(72), x: 0, y: 0 } : undefined,
      );
      expect(faces.get(view.buttons.continue)).toEqual({
        ...face(120),
        x: PAGING_ROW.width - 120,
        y: 0,
      });
      expect([...view.actions.element.children]).toEqual([
        view.buttons.previous,
        view.buttons.continue,
      ]);
    } finally {
      vi.restoreAllMocks();
      view.root.remove();
    }
  },
);
