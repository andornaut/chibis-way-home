// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";

import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import { DIALOGUE_SCREEN } from "../layout/index.ts";
import { createDialogueView, createStatusPanel, type DialogueView, onPanel } from "./dialogue.ts";

const FACES = { continue: 106, previous: 70, skip: 72 } as const;

// Gives view's shown buttons their faces and its frame the play view's box, so the kit lays it out.
function render(view: DialogueView): void {
  document.body.append(view.root);
  vi.spyOn(view.frame.element, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, SCREEN.width, SCREEN.height),
  );
  for (const [control, width] of Object.entries(FACES)) {
    const button = view.buttons[control as keyof typeof FACES];
    button.style.width = `${width}px`;
    button.style.height = `${TEXT_BUTTON.height}px`;
    // A hidden button has no box, as in a browser, so it measures no size.
    vi.spyOn(button, "getClientRects").mockImplementation(
      () => (button.hidden ? [] : [new DOMRect()]) as unknown as DOMRectList,
    );
  }
}

const value = (element: HTMLElement, property: string) =>
  Number(element.style.getPropertyValue(property));

it.each([false, true])(
  "names the conversation card and holds Previous and Next in its footer (departure %s)",
  (departure) => {
    const view = createDialogueView(document, departure, "dialogue", TEXT.dialogue);
    const { buttons } = view;
    expect(buttons.continue.classList.contains("ui-text-button-primary")).toBe(true);
    expect(buttons.continue.querySelector("svg, img")).toBeNull();
    expect({
      controls: Object.values(buttons).map(({ dataset }) => dataset.control),
      disabled: Object.values(buttons).map(({ disabled }) => disabled),
      footer: [...view.dialog.querySelectorAll(".ui-modal-footer button")],
      hidden: Object.values(buttons).map(({ hidden }) => hidden),
      label: view.dialog.getAttribute("aria-label"),
      names: Object.values(buttons).map(({ textContent }) => textContent),
      preview: view.preview.hidden,
      role: view.dialog.getAttribute("role"),
    }).toEqual({
      controls: ["continue", "previous", "skip"],
      disabled: [false, false, false],
      footer: [buttons.previous, buttons.continue],
      hidden: [false, true, false],
      label: TEXT.dialogue.label,
      names: [TEXT.dialogue.continue, TEXT.dialogue.previous, TEXT.dialogue.skip],
      preview: !departure,
      role: "dialog",
    });
  },
);

it("holds a bark's panel hidden in a status region without controls", () => {
  const { panel, root } = createStatusPanel(document, "bark");
  expect(root.querySelector("[role=status]")?.contains(panel.element)).toBe(true);
  expect(panel.element.hidden).toBe(true);
  expect(root.querySelectorAll("button")).toHaveLength(0);
});

it("uses the painted panel and tab's half-open bounds while each is visible", () => {
  const { panel } = createStatusPanel(document, "bark");
  const box = new DOMRect(14.5, 60.25, 64.25, 20.5);
  const tab = new DOMRect(14.5, 50.25, 30, 10);
  const panelBounds = vi.spyOn(panel.element, "getBoundingClientRect").mockReturnValue(box);
  const tabBounds = vi.spyOn(panel.tab, "getBoundingClientRect").mockReturnValue(tab);
  try {
    expect(onPanel(panel, box.left, box.top)).toBe(false);
    panel.element.hidden = false;
    expect(onPanel(panel, box.left, box.top)).toBe(true);
    expect(onPanel(panel, box.right, box.top)).toBe(false);
    expect(onPanel(panel, box.left, box.bottom)).toBe(false);
    panel.tab.hidden = true;
    expect(onPanel(panel, tab.left, tab.top)).toBe(false);
    panel.tab.hidden = false;
    expect(onPanel(panel, tab.left, tab.top)).toBe(true);
  } finally {
    panelBounds.mockRestore();
    tabBounds.mockRestore();
  }
});

it.each([false, true])(
  "places Skip in the header's end slot and Previous and Next beside the lead column (Previous %s)",
  (shown) => {
    const view = createDialogueView(document, false, "dialogue", TEXT.dialogue);
    render(view);
    try {
      const { buttons } = view;
      buttons.previous.hidden = !shown;
      const placed = view.layout()!;
      const lead = DIALOGUE_SCREEN.text.width;
      const footer = CARD_WIDTH.large - 2 * CARD_CONTENT.padding - lead - CARD_CONTENT.gap;
      expect(placed.card.width).toBe(CARD_WIDTH.large);
      expect(placed.lead!.width).toBe(lead);
      expect(placed.footer!.x - placed.card.x).toBe(CARD_CONTENT.padding + lead + CARD_CONTENT.gap);
      expect(placed.footer!.width).toBe(footer);
      expect(buttons.skip.parentElement?.classList.contains("ui-modal-end")).toBe(true);
      // The focus order: Skip, then Previous when shown, then Next.
      expect([...view.dialog.querySelectorAll("button")]).toEqual([
        buttons.skip,
        buttons.previous,
        buttons.continue,
      ]);
      if (shown) {
        expect(value(buttons.previous, "--ui-action-x")).toBe(0);
      }
      expect(value(buttons.continue, "--ui-action-x")).toBe(footer - FACES.continue);
      // A hidden Skip leaves the header.
      buttons.skip.hidden = true;
      view.layout();
      expect(view.dialog.contains(buttons.skip)).toBe(false);
    } finally {
      vi.restoreAllMocks();
      view.root.remove();
    }
  },
);
