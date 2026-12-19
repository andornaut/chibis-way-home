// @vitest-environment happy-dom
import { ACTION_GAPS } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { STACK_BUTTON_GAP } from "@andornaut/game-kit/runtime/ui/spacing";
import { refitWithin } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import {
  FORM_ROW_STATE_CLASS,
  FORM_ROWS_PROJECTED_ATTRIBUTE,
} from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { expect, it, vi } from "vitest";

import { DEV_TEXT } from "../../data/dev.ts";
import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import { TOUCH_SETTINGS } from "../settings/touchControls.ts";
import { type CheatsCardWords, createCheatsCard } from "./cheats.ts";
import { createSettingsCard, type SettingsSwitch, showSteps } from "./settings.ts";

const WORDS = TEXT.settings;
const SWITCHES: readonly SettingsSwitch[] = [...TOUCH_SETTINGS, "fps", "reducedMotion"];
const CHEATS: CheatsCardWords = {
  back: TEXT.achievements.back,
  close: DEV_TEXT.cheats.close,
  invulnerable: DEV_TEXT.invulnerable,
  invulnerableNote: DEV_TEXT.invulnerableNote,
  state: WORDS.state,
  title: DEV_TEXT.cheats.title,
  unlockAllPowerUps: DEV_TEXT.unlockAllPowerUps,
  unlockAllZones: DEV_TEXT.unlockAllZones,
};
// The small Cheats card's content width.
const ROOM = CARD_WIDTH.small - 2 * CARD_CONTENT.padding;

// An element's accessible name: its label, or its text without the parts hidden from assistive
// technology.
function name(element: Element): string {
  const label = element.getAttribute("aria-label");
  if (label !== null) {
    return label;
  }
  const labelled = element.getAttribute("aria-labelledby");
  if (labelled !== null) {
    return element.ownerDocument.getElementById(labelled)?.textContent ?? "";
  }
  const shown = element.cloneNode(true) as Element;
  shown.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return shown.textContent ?? "";
}

function description(element: Element): string | undefined {
  const id = element.getAttribute("aria-describedby");
  return id === null ? undefined : (element.ownerDocument.getElementById(id)?.textContent ?? "");
}

// The names of a card's buttons in the order the keyboard's focus moves through them.
function focusOrder(dialog: Element): string[] {
  return [...dialog.querySelectorAll("button")]
    .filter((button) => !button.disabled && button.closest("[hidden]") === null)
    .map(name);
}

function settingsCard(install: boolean) {
  const view = createSettingsCard(
    document,
    { cream: 0, ink: 0, navy: 0, white: 0 },
    "settings",
    WORDS,
    { build: "build", install, switches: SWITCHES },
  );
  document.body.replaceChildren(view.root);
  return view;
}

it.each([true, false])(
  "moves the Settings focus through the rows, Install (%s), Back and the close X last",
  (install) => {
    const view = settingsCard(install);
    expect([view.dialog.getAttribute("role"), name(view.dialog)]).toEqual(["dialog", WORDS.title]);
    const closeArt = view.close.querySelector(".ui-close-face svg");
    expect(closeArt?.getAttribute("data-ui-control-glyph")).toBe("close");
    expect(closeArt?.getAttribute("aria-hidden")).toBe("true");
    expect(focusOrder(view.dialog)).toEqual([
      WORDS.moveControls,
      WORDS.actionButtons,
      WORDS.fps,
      WORDS.reducedMotion,
      ...(install ? [WORDS.install] : []),
      WORDS.back,
      WORDS.close,
    ]);
  },
);

it("centres the Settings footer on the notched phone even with odd measured face widths", () => {
  const view = settingsCard(true);
  const install = view.install!;
  const back = view.back;
  const group = back.parentElement!;
  // The notched phone's 874x402 frame: 402 / 360 CSS px per base pixel.
  const unit = 402 / SCREEN.height;
  const frame = view.dialog.parentElement!;
  const box = new DOMRect(0, 0, 874, SCREEN.height * unit);
  vi.spyOn(frame, "getBoundingClientRect").mockReturnValue(box);
  group.style.setProperty("--ui-unit", String(unit));
  for (const [button, width] of [
    [install, 100],
    [back, 73],
  ] as const) {
    button.style.width = `${width * unit}px`;
    button.style.height = `${TEXT_BUTTON.height * unit}px`;
    vi.spyOn(button, "getClientRects").mockReturnValue([box] as unknown as DOMRectList);
  }
  const value = (element: HTMLElement, property: string) =>
    Number(element.style.getPropertyValue(property));
  const left = (button: HTMLElement) => value(button, "--ui-action-x");
  const width = (button: HTMLElement) => value(button, "--ui-action-width");
  const midpoint = () =>
    value(view.dialog, "--ui-modal-card-width") / 2 - value(view.dialog, "--ui-modal-footer-x");
  refitWithin(view.root);
  expect([width(install), width(back)]).toEqual([100, 73]);
  expect((left(install) + left(back) + width(back)) / 2).toBe(midpoint());
  expect(left(back) - left(install) - width(install)).toBe(ACTION_GAPS.standard.row);
  expect(value(back, "--ui-action-height") * unit).toBeGreaterThanOrEqual(24);
  expect(view.dialog.hasAttribute("data-ui-modal-scrolls")).toBe(false);

  back.focus();
  install.hidden = true;
  refitWithin(view.root);
  expect(left(back) + width(back) / 2).toBe(midpoint());
  expect(document.activeElement).toBe(back);
});

it("names each Settings switch by its label and describes it by its note", () => {
  const view = settingsCard(false);
  expect(
    SWITCHES.map((setting) => {
      const row = view.switches[setting];
      return [row.getAttribute("role"), name(row), description(row)];
    }),
  ).toEqual([
    ["switch", WORDS.moveControls, WORDS.descriptions.moveControls],
    ["switch", WORDS.actionButtons, WORDS.descriptions.actionButtons],
    ["switch", WORDS.fps, WORDS.descriptions.fps],
    ["switch", WORDS.reducedMotion, WORDS.descriptions.reducedMotion],
  ]);
});

it("shows each Settings switch's state as aria-checked and its decorative state word", () => {
  const view = settingsCard(false);
  for (const setting of SWITCHES) {
    const list = view.switches[setting].closest(".ui-form-rows")!;
    expect(list.hasAttribute("data-ui-form-flow-value-center")).toBe(true);
    expect(list.getAttribute("data-ui-form-state")).toBe("center");
  }
  const switchArt = (setting: SettingsSwitch) =>
    view.switches[setting].querySelector(".ui-switch > svg");
  const glyphs = SWITCHES.map(switchArt);
  for (const glyph of glyphs) {
    expect(glyph?.getAttribute("viewBox")).toBe("0 0 32 16");
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
  }
  const states = () =>
    SWITCHES.map((setting) => {
      const row = view.switches[setting];
      const word = row.querySelector(`.${FORM_ROW_STATE_CLASS}`)!;
      return [
        row.getAttribute("aria-checked"),
        word.textContent,
        word.closest('[aria-hidden="true"]') !== null,
      ];
    });
  view.showSwitches(() => true);
  expect(states()).toEqual([
    ["true", WORDS.state.shown, true],
    ["true", WORDS.state.shown, true],
    ["true", WORDS.state.on, true],
    ["true", WORDS.state.on, true],
  ]);
  view.showSwitches((setting) => setting === "fps");
  expect(states()).toEqual([
    ["false", WORDS.state.hidden, true],
    ["false", WORDS.state.hidden, true],
    ["true", WORDS.state.on, true],
    ["false", WORDS.state.off, true],
  ]);
  expect(SWITCHES.map(switchArt)).toEqual(glyphs);
});

it.each([0, 90, -90])("places Settings and Cheats switch rows in frame axes at %i°", (turn) => {
  const view = settingsCard(false);
  const cheats = createCheatsCard(document, "cheats", CHEATS);
  const toClient = (width: number, height: number) => {
    if (turn === 90) {
      return new DOMRect(SCREEN.height - height, 0, height, width);
    }
    if (turn === -90) {
      return new DOMRect(0, SCREEN.width - width, height, width);
    }
    return new DOMRect(0, 0, width, height);
  };
  const oldTransform = document.body.style.transform;
  document.body.style.transform =
    turn === 0 ? "none" : `matrix(0, ${turn / 90}, ${-turn / 90}, 0, 0, 0)`;
  const placeRows = (content: HTMLElement) => {
    const lists = [...content.querySelectorAll<HTMLElement>(".ui-form-rows")];
    lists.forEach((list) => {
      list.style.width = "320px";
    });
    refitWithin(content);
    expect(lists.every((list) => list.hasAttribute(FORM_ROWS_PROJECTED_ATTRIBUTE))).toBe(true);
  };
  const context = {
    font: "",
    measureText(text: string) {
      return {
        actualBoundingBoxAscent: text === WORDS.state.on ? 14 : 10,
        actualBoundingBoxDescent: 3,
      };
    },
  } as unknown as CanvasRenderingContext2D;
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
  // Synthetic boxes exercise wrapped text height, and the ink inset still changes the value
  // stack's height when the state word changes.
  const length = (element: Element, property: string) =>
    Number.parseFloat((element as HTMLElement).style.getPropertyValue(property)) || 0;
  const rendered = Element.prototype.getBoundingClientRect;
  const boxes = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
    this: Element,
  ) {
    if (this === document.body) {
      return toClient(SCREEN.width, SCREEN.height);
    }
    if (this.matches(".ui-card-content")) {
      return toClient(656, 140);
    }
    const row = this.closest(".ui-form-row");
    if (row === null) {
      return rendered.call(this);
    }
    const height =
      this === row
        ? length(row, "--ui-form-row-height")
        : this.matches(".ui-form-row-value")
          ? 42 - length(row, "--ui-form-state-inset-px")
          : this.matches(".ui-form-row-text")
            ? 64
            : 20;
    return toClient(100, height);
  });
  try {
    const fps = view.switches.fps;
    view.showSwitches(() => false);
    placeRows(view.frame.content);
    expect(length(fps, "--ui-form-row-height")).toBe(64);
    const before = fps.style.getPropertyValue("--ui-form-value-offset");
    expect(before).not.toBe("");
    fps.focus();
    view.showSwitches((setting) => setting === "fps");
    refitWithin(view.frame.content);
    expect(fps.style.getPropertyValue("--ui-form-value-offset")).not.toBe(before);
    expect(document.activeElement).toBe(fps);
    expect(fps.getAttribute("aria-checked")).toBe("true");
    expect(description(fps)).toBe(WORDS.descriptions.fps);

    document.body.replaceChildren(cheats.root);
    placeRows(cheats.frame.content);
    expect(length(cheats.invincibility, "--ui-form-row-height")).toBe(64);
  } finally {
    view.dispose();
    cheats.dispose();
    document.body.style.transform = oldTransform;
    boxes.mockRestore();
    getContext.mockRestore();
  }
});

it("shows the install steps card named by its title and described by its steps, with or without a glyph", () => {
  const view = settingsCard(true);
  const { steps } = view;
  expect(steps.root.hidden).toBe(true);
  const { steps: text, title } = WORDS.installSteps.ios;
  showSteps({ glyph: true, steps: text, title }, view);
  expect({
    described: description(steps.dialog),
    focus: focusOrder(steps.dialog),
    glyph: steps.glyph.hidden,
    name: name(steps.dialog),
    role: steps.dialog.getAttribute("role"),
    shown: !steps.root.hidden,
  }).toEqual({
    described: text,
    focus: [WORDS.close],
    glyph: false,
    name: title,
    role: "dialog",
    shown: true,
  });
  const firefox = WORDS.installSteps.firefoxDesktop;
  showSteps({ glyph: false, ...firefox }, view);
  expect([steps.glyph.hidden, name(steps.dialog), description(steps.dialog)]).toEqual([
    true,
    firefox.title,
    firefox.steps,
  ]);
  showSteps(undefined, view);
  expect(steps.root.hidden).toBe(true);
});

it("moves the Cheats focus through the unlocks, the switch, Back and the close X last", () => {
  const view = createCheatsCard(document, "cheats", CHEATS);
  document.body.replaceChildren(view.root);
  expect([view.dialog.getAttribute("role"), name(view.dialog)]).toEqual(["dialog", CHEATS.title]);
  expect(focusOrder(view.dialog)).toEqual([
    CHEATS.unlockAllPowerUps,
    CHEATS.unlockAllZones,
    CHEATS.invulnerable,
    CHEATS.back,
    CHEATS.close,
  ]);
  expect(view.dialog.querySelectorAll("button:disabled")).toHaveLength(0);
});

it("stacks the Cheats unlocks top to bottom, centred at the widest face, the stack gap apart", () => {
  const view = createCheatsCard(document, "cheats", CHEATS);
  document.body.replaceChildren(view.root);
  const { unlocks } = view;
  expect([...unlocks.element.children]).toEqual([
    view.actions.unlockAllPowerUps,
    view.actions.unlockAllZones,
  ]);
  const room = unlocks.element.parentElement!;
  // The kit takes the group's room from its parent's layout width.
  room.style.padding = "0px";
  room.style.width = `${ROOM}px`;
  const bounds = vi
    .spyOn(room, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 0, ROOM, 1));
  const natural = [
    { height: TEXT_BUTTON.height, width: 160 },
    { height: TEXT_BUTTON.height, width: 136 },
  ];
  const measure = vi.spyOn(unlocks.group, "measure").mockReturnValue(natural);
  try {
    const arranged = unlocks.arrange();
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
    view.dispose();
  }
});

it("shows Invincibility as a switch described by its note, with a polite empty feedback line", () => {
  const view = createCheatsCard(document, "cheats", CHEATS);
  document.body.replaceChildren(view.root);
  const row = view.invincibility;
  const state = () => [
    row.getAttribute("aria-checked"),
    row.querySelector(`.${FORM_ROW_STATE_CLASS}`)?.textContent,
  ];
  expect([row.getAttribute("role"), name(row), description(row)]).toEqual([
    "switch",
    CHEATS.invulnerable,
    CHEATS.invulnerableNote,
  ]);
  expect(state()).toEqual(["false", CHEATS.state.off]);
  const glyph = row.querySelector(".ui-switch > svg");
  expect(glyph?.getAttribute("viewBox")).toBe("0 0 32 16");
  view.showInvincibility(true);
  expect(state()).toEqual(["true", CHEATS.state.on]);
  expect(row.querySelector(".ui-switch > svg")).toBe(glyph);
  expect([
    view.status.getAttribute("role"),
    view.status.getAttribute("aria-live"),
    view.status.textContent,
  ]).toEqual(["status", "polite", ""]);
});
