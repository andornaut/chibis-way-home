// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";

import { DEV_TEXT } from "../../data/dev.ts";
import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import type { SkillId } from "../../data/types/index.ts";
import { SKILL_IDS } from "../../progress/index.ts";
import { HUD_DISC_SIZES, PAUSE_DISC } from "../layout/index.ts";
import { createPauseView, showPauseMenu, showSkillButton } from "./pause.ts";

function mount() {
  const view = createPauseView(document, "pause-card", {
    button: TEXT.pause.button,
    card: { ...TEXT.pause, achievements: TEXT.start.achievements, cheats: DEV_TEXT.openCheats },
    menu: TEXT.menu.button,
    ready: TEXT.skillHud.ready,
    recharging: TEXT.skillHud.recharging,
    skills: Object.fromEntries(
      SKILL_IDS.map((skill) => [skill, TEXT.skills[skill].title]),
    ) as Record<SkillId, string>,
  });
  document.body.append(view.root);
  return view;
}

// What a skill button is described by, as assistive technology reads it.
const description = (button: HTMLElement) => {
  const id = button.getAttribute("aria-describedby");
  return id === null ? undefined : document.getElementById(id)?.textContent;
};

afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

it("keeps the title stack and gives the centred footer row priority over its grid", () => {
  const view = mount();
  const { buttons, close, dialog, frame, menu, root } = view.card;
  root.hidden = false;
  const body = menu.element.parentElement!;
  const room = CARD_WIDTH.medium - 2 * CARD_CONTENT.padding;
  // The kit takes the group's room from its parent's layout width.
  body.style.padding = "0px";
  body.style.width = `${room}px`;
  vi.spyOn(body, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, room, 1));
  const widest = 142;
  const ordinary = 96;
  vi.spyOn(menu.group, "measure").mockImplementation((elements) =>
    elements.map((element) => ({
      height: TEXT_BUTTON.height,
      width: element === buttons.achievements ? widest : ordinary,
    })),
  );

  showPauseMenu(TEXT, "menu", false, view);
  expect(dialog.querySelector("[data-start-menu-settings]")).toBe(buttons.settings);
  const stack = menu.arrange();
  expect(stack?.axis).toBe("stack");
  const shown = stack?.actions.flatMap((action) => (action.hidden ? [] : [action.face]));
  expect(shown).toHaveLength(4);
  expect(shown?.map(({ width, x }) => [width, x])).toEqual(
    Array.from({ length: 4 }, () => [widest, (room - widest) / 2]),
  );

  const footer = frame.frame.footer;
  vi.spyOn(frame.frame.element, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, SCREEN.width, SCREEN.height),
  );
  let width = 64;
  vi.spyOn(footer, "measure").mockImplementation((elements) =>
    elements.map(() => ({ height: TEXT_BUTTON.height, width })),
  );
  // Start's stack reads Achievements, Cheats, Settings; the grid's rows read Achievements and
  // Settings, then Cheats and Back to title. The primary is last in both.
  const { achievements, cheats, home, resume, settings } = buttons;
  const stackOrder = [achievements, cheats, settings, home, resume];
  const order = [achievements, settings, cheats, home, resume];
  const offset = (button: HTMLElement, axis: "x" | "y") =>
    Number(button.style.getPropertyValue(`--ui-action-${axis}`));
  showPauseMenu(TEXT, "pause", true, view);
  expect(dialog.querySelector("[data-start-menu-settings]")).toBeNull();
  expect([...dialog.querySelectorAll("button")]).toEqual([...order, close]);
  expect([...footer.element.querySelectorAll("button")]).toEqual(order);
  const placed = frame.layout()?.footer;
  expect(placed?.height).toBe(TEXT_BUTTON.height);
  // The row is centred as one group, the gap apart, the primary rightmost.
  const xs = order.map((button) => offset(button, "x"));
  const left = Math.floor((placed!.width - order.length * width - 4 * TEXT_BUTTON.gap) / 2);
  expect(xs).toEqual(order.map((_, index) => left + index * (width + TEXT_BUTTON.gap)));

  width = 115;
  showPauseMenu(TEXT, "menu", true, view);
  expect(dialog.querySelector("[data-start-menu-settings]")).toBeNull();
  expect(frame.layout()?.footer?.height).toBeGreaterThan(3 * TEXT_BUTTON.height);
  const [first, second, third, fourth, primary] = order.map((button) => offset(button, "y"));
  expect(first).toBe(second);
  expect(third).toBe(fourth);
  expect(first).toBeLessThan(third!);
  expect(third).toBeLessThan(primary!);
  expect(offset(settings, "x")).toBeGreaterThan(offset(achievements, "x"));
  expect(offset(home, "x")).toBeGreaterThan(offset(cheats, "x"));
  expect(buttons.resume.textContent).toBe(TEXT.pause.close);

  showPauseMenu(TEXT, "menu", false, view);
  expect(dialog.querySelector("[data-start-menu-settings]")).toBe(buttons.settings);
  expect([...menu.element.querySelectorAll("button")]).toEqual(stackOrder);
  expect(footer.element.querySelector("button")).toBeNull();
});

it("names the entry and each skill from the game's text, one button each, hidden until shown", () => {
  const view = mount();
  const discs = [view.pauseButton, ...SKILL_IDS.map((skill) => view.skills[skill].button)];
  expect(discs.map((disc) => [disc.tagName, disc.type, disc.getAttribute("aria-label")])).toEqual([
    ["BUTTON", "button", TEXT.pause.button],
    ...SKILL_IDS.map((skill) => ["BUTTON", "button", TEXT.skills[skill].title]),
  ]);
  expect(discs.map((disc) => [disc.hidden, disc.tabIndex])).toEqual(discs.map(() => [true, -1]));
  // Art inside a disc adds no name of its own.
  for (const disc of discs) {
    expect(
      [...disc.querySelectorAll("svg, img")].every((art) => art.closest("[aria-hidden='true']")),
    ).toBe(true);
  }
});

it("keeps the entry alone in its group and the skills together in theirs, in focus order", () => {
  const view = mount();
  const skills = SKILL_IDS.map((skill) => view.skills[skill].button);
  expect([...view.entry.querySelectorAll("button")]).toEqual([view.pauseButton]);
  expect([...view.hud.querySelectorAll("button")]).toEqual(skills);
  expect(skills.map((button) => button.dataset.skill)).toEqual([...SKILL_IDS]);
  const hud = view.entry.parentElement!;
  expect([...hud.querySelectorAll("button")]).toEqual([view.pauseButton, ...skills]);
});

it("shows the selected skill pressed and described by its readiness, and the others not", () => {
  const view = mount();
  const [selected, other] = SKILL_IDS as readonly [SkillId, SkillId];
  const show = (skill: SkillId, state: { ready: boolean; selected: boolean; shown: boolean }) =>
    showSkillButton(view.readiness, { ...state, tabbable: true }, view.skills[skill]);
  show(selected, { ready: true, selected: true, shown: true });
  show(other, { ready: false, selected: false, shown: true });
  const state = (skill: SkillId) => {
    const { button } = view.skills[skill];
    return {
      described: description(button),
      hidden: button.hidden,
      pressed: button.getAttribute("aria-pressed"),
      tabIndex: button.tabIndex,
    };
  };
  expect(state(selected)).toEqual({
    described: TEXT.skillHud.ready,
    hidden: false,
    pressed: "true",
    tabIndex: 0,
  });
  expect(state(other)).toEqual({
    described: undefined,
    hidden: false,
    pressed: "false",
    tabIndex: 0,
  });
  show(selected, { ready: false, selected: true, shown: true });
  expect(state(selected).described).toBe(TEXT.skillHud.recharging);
  show(selected, { ready: false, selected: false, shown: false });
  expect(state(selected)).toMatchObject({ described: undefined, hidden: true, pressed: "false" });
});

it("marks a skill's disc ready and changes the entry's mode without replacing either button", () => {
  const view = mount();
  const [skill] = SKILL_IDS as readonly [SkillId];
  const { button, glyph } = view.skills[skill];
  const look = { selected: true, shown: true, tabbable: false };
  showSkillButton(view.readiness, { ...look, ready: false }, view.skills[skill]);
  expect(button.hasAttribute("data-ready")).toBe(false);
  showSkillButton(view.readiness, { ...look, ready: true }, view.skills[skill]);
  expect(button.hasAttribute("data-ready")).toBe(true);
  // The kit's fill layer draws the disc; the button holds only its glyph.
  expect(button.querySelector("svg")).toBeNull();
  expect([view.skills[skill].button, button.contains(glyph)]).toEqual([button, true]);

  const entry = view.pauseButton;
  const shown = () =>
    [...entry.querySelectorAll("[data-ui-navigation-glyph]")].filter(
      (glyph) => !glyph.hasAttribute("hidden"),
    );
  const rest = shown();
  expect(rest).toHaveLength(1);
  view.showEntry("menu");
  expect(shown()).toHaveLength(1);
  expect(shown()).not.toEqual(rest);
  expect(entry.getAttribute("aria-label")).toBe(TEXT.menu.button);
  view.showEntry("pause");
  // Each mode keeps its own glyph, so a mode shown again is the same element.
  expect(shown()).toEqual(rest);
  expect(entry.getAttribute("aria-label")).toBe(TEXT.pause.button);
  expect(view.entry.contains(entry)).toBe(true);
});

it("draws the entry as the kit's navigation disc with its control glyph centred on art's frame", () => {
  const view = mount();
  const entry = view.pauseButton;
  expect(PAUSE_DISC).toEqual({ frame: 35, inset: 1, restDiameter: 33 });
  expect(HUD_DISC_SIZES.entry).toEqual({ face: PAUSE_DISC.frame, icon: 21 });
  const offset = (PAUSE_DISC.frame - HUD_DISC_SIZES.entry.icon) / 2;
  expect(
    [
      "--ui-hud-disc-face",
      "--ui-hud-disc-icon",
      "--ui-hud-disc-icon-x",
      "--ui-hud-disc-icon-y",
    ].map((name) => Number(entry.style.getPropertyValue(name))),
  ).toEqual([PAUSE_DISC.frame, HUD_DISC_SIZES.entry.icon, offset, offset]);
  for (const mode of ["menu", "pause"] as const) {
    view.showEntry(mode);
    expect(entry.getAttribute("data-ui-navigation")).toBe(mode);
    const glyph = entry.querySelector(`.ui-hud-disc-icon [data-ui-navigation-glyph="${mode}"]`);
    expect(glyph?.getAttribute("data-ui-control-glyph")).toBe(mode);
  }
});

it("presses the entry in the kit's pressed face in each mode, with no art strip or faces", () => {
  const view = mount();
  const entry = view.pauseButton;
  const art = [
    "--ui-hud-disc-image",
    "--ui-hud-disc-pressed-image",
    "--ui-hud-disc-pressed-strip",
    "--ui-hud-disc-pressed-frames",
    "--ui-hud-disc-pressed-duration",
  ];
  for (const mode of ["menu", "pause"] as const) {
    view.showEntry(mode);
    expect(entry.hasAttribute("data-ui-hud-disc-pressed-strip")).toBe(false);
    expect(art.map((name) => entry.style.getPropertyValue(name))).toEqual(art.map(() => ""));
  }
});
