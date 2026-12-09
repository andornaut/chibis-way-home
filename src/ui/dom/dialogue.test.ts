// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";

import { CARD_CONTENT, DIALOGUE_LAYOUT, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import { DIALOGUE_SCREEN, hitMargin } from "../layout/index.ts";
import {
  createDialogueView,
  createStatusPanel,
  DIALOGUE_FOOTER_LAYOUT,
  onPanel,
} from "./dialogue.ts";

const HIT = hitMargin({ height: TEXT_BUTTON.height, width: TEXT_BUTTON.height, x: 0, y: 0 });
const face = (width: number) => ({ height: TEXT_BUTTON.height, width });
// The paging row across the view, the card padding in from each side.
const PAGING_WIDTH = SCREEN.width - 2 * CARD_CONTENT.padding;

it.each([false, true])(
  "separates top-right Skip from paragraph navigation (departure %s)",
  (departure) => {
    const view = createDialogueView(document, departure, "dialogue", TEXT.dialogue);
    const buttons = [...view.dialog.querySelectorAll("button")];
    expect(view.buttons.skip.closest(".dialogue-top-actions")).not.toBeNull();
    expect(view.buttons.continue.classList.contains("ui-text-button-primary")).toBe(true);
    expect(view.buttons.continue.querySelector("svg, img")).toBeNull();
    expect({
      controls: buttons.map(({ dataset }) => dataset.control),
      disabled: buttons.map(({ disabled }) => disabled),
      footer:
        view.footer.contains(view.buttons.continue) &&
        view.footer.contains(view.buttons.previous) &&
        !view.footer.contains(view.buttons.skip),
      hidden: buttons.map(({ hidden }) => hidden),
      label: view.dialog.getAttribute("aria-label"),
      names: buttons.map(({ textContent }) => textContent),
      preview: view.preview.hidden,
      role: view.dialog.getAttribute("role"),
    }).toEqual({
      controls: ["previous", "continue", "skip"],
      disabled: [false, false, false],
      footer: true,
      hidden: [true, false, false],
      label: TEXT.dialogue.label,
      names: [TEXT.dialogue.previous, TEXT.dialogue.continue, TEXT.dialogue.skip],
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

it("keeps the bottom row's full-height faces clear of the dialogue panel", () => {
  const { box } = DIALOGUE_SCREEN;
  const footer = DIALOGUE_FOOTER_LAYOUT as Readonly<Record<string, number>>;
  const top = SCREEN.height - footer["--dialogue-footer-bottom"]! - TEXT_BUTTON.height;
  expect(footer["--dialogue-footer-bottom"]).toBe(DIALOGUE_LAYOUT.departureInset);
  expect(top).toBeGreaterThanOrEqual(box.y + box.height + DIALOGUE_LAYOUT.footer.gap);
});

it.each([
  { departure: false, shown: true },
  { departure: true, shown: true },
  { departure: false, shown: false },
])(
  "pins Previous to the paging row's left edge and Next to its right (%o)",
  ({ departure, shown }) => {
    const view = createDialogueView(document, departure, "dialogue", TEXT.dialogue);
    document.body.append(view.root);
    try {
      vi.spyOn(view.dialog, "getBoundingClientRect").mockReturnValue(
        new DOMRect(0, 0, SCREEN.width, SCREEN.height),
      );
      // The kit measures only the shown actions.
      vi.spyOn(view.panel.paging, "measure").mockImplementation((elements) =>
        elements.map((element) => face(element === view.buttons.previous ? 70 : 106)),
      );
      view.buttons.previous.hidden = !shown;
      const row = view.layout()!;
      const placed = new Map(
        row.actions.flatMap((action) => (action.hidden ? [] : [[action.key, action]])),
      );
      expect(row.group.width).toBe(PAGING_WIDTH);
      expect(placed.get(view.buttons.previous)).toEqual(
        shown
          ? expect.objectContaining({
              face: { ...face(70), x: 0, y: 0 },
              outset: expect.objectContaining({ left: HIT, right: HIT }),
            })
          : undefined,
      );
      expect(placed.get(view.buttons.continue)).toMatchObject({
        face: { ...face(106), x: PAGING_WIDTH - 106, y: 0 },
        outset: { left: HIT, right: HIT },
      });
      expect([...view.footer.children]).toEqual([view.panel.paging.element]);
      expect([...view.panel.paging.element.children]).toEqual([
        view.buttons.previous,
        view.buttons.continue,
      ]);
    } finally {
      vi.restoreAllMocks();
      view.root.remove();
    }
  },
);
