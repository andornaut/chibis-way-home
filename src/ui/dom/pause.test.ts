// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";

import palette from "../../../public/art/palette.json" with { type: "json" };
import { DEV_TEXT } from "../../data/dev.ts";
import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { TEXT } from "../../data/text.ts";
import type { SkillId } from "../../data/types/index.ts";
import { SKILL_IDS } from "../../progress/index.ts";
import { createPauseView, showPauseEntry, showPauseMenu, showSkillButton } from "./pause.ts";

const colour = (key: keyof typeof palette.colours) => parseInt(palette.colours[key].slice(1), 16);
const COLOURS = {
  cream: colour("cream"),
  dslate: colour("dslate"),
  ink: colour("ink"),
  navy: colour("navy"),
  white: colour("white"),
  yellow: colour("yellow"),
};

function mount() {
  const view = createPauseView(document, COLOURS, "pause-card", {
    button: TEXT.pause.button,
    card: { ...TEXT.pause, achievements: TEXT.start.achievements, cheats: DEV_TEXT.openCheats },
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

it("centres the Menu stack and fits unequal labels in the two-column Pause grid", () => {
  const view = mount();
  const { buttons, menu, root } = view.card;
  root.hidden = false;
  const body = menu.element.parentElement!;
  const room = CARD_WIDTH.medium - 2 * CARD_CONTENT.padding;
  body.style.padding = "0px";
  vi.spyOn(body, "clientWidth", "get").mockReturnValue(room);
  vi.spyOn(body, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, room, 1));
  let widest = 142;
  const ordinary = 96;
  vi.spyOn(menu.group, "measure").mockImplementation((elements) =>
    elements.map((element) => ({
      height: TEXT_BUTTON.height,
      width: element === buttons.achievements ? widest : ordinary,
    })),
  );

  showPauseMenu(TEXT, "menu", false, view);
  const stack = menu.arrange();
  expect(stack?.axis).toBe("stack");
  const shown = stack?.actions.flatMap((action) => (action.hidden ? [] : [action.face]));
  expect(shown).toHaveLength(4);
  expect(shown?.map(({ width, x }) => [width, x])).toEqual(
    Array.from({ length: 4 }, () => [widest, (room - widest) / 2]),
  );

  widest = Math.floor(room / 2) + 20;
  showPauseMenu(TEXT, "pause", true, view);
  const grid = menu.arrange();
  expect(grid?.axis).toBe("grid");
  if (grid?.axis !== "grid") {
    throw new Error("Pause has a grid when Back to title shows");
  }
  expect(grid.columns).toBe(2);
  const faces = grid.actions.flatMap((action) => (action.hidden ? [] : [action.face]));
  expect(faces.slice(0, 2)).toEqual([
    { height: TEXT_BUTTON.height, width: widest, x: 0, y: 0 },
    {
      height: TEXT_BUTTON.height,
      width: room - widest - TEXT_BUTTON.gap,
      x: widest + TEXT_BUTTON.gap,
      y: 0,
    },
  ]);
  expect(faces.at(-1)).toMatchObject({ width: ordinary, x: (room - ordinary) / 2 });

  widest = room - ordinary - TEXT_BUTTON.gap + 1;
  const fallback = menu.arrange();
  if (fallback?.axis !== "grid") {
    throw new Error("An overfull pair falls back to a single column");
  }
  expect(fallback.columns).toBe(1);
  const primary = fallback.actions.find(({ key }) => key === buttons.resume);
  expect(primary?.hidden ? undefined : primary?.face).toMatchObject({
    width: ordinary,
    x: (room - ordinary) / 2,
  });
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
  const shown = () => [...entry.querySelectorAll<SVGElement>("svg[data-shown]")];
  const rest = shown();
  expect(rest).toHaveLength(1);
  showPauseEntry(COLOURS, { mode: "menu", reducedMotion: false }, entry);
  expect(shown()).toHaveLength(1);
  expect(shown()).not.toEqual(rest);
  showPauseEntry(COLOURS, { mode: "pause", reducedMotion: false }, entry);
  // Each mode keeps its own art, so a mode shown again is the same element.
  expect(shown()).toEqual(rest);
  expect(view.entry.contains(entry)).toBe(true);
});

it("presses the entry in its mode's strip once cut, its held frame at once under reduced motion", () => {
  const entry = mount().pauseButton;
  const pressed = () => ({
    art: entry.hasAttribute("data-pressed-art"),
    duration: entry.style.getPropertyValue("--ui-hud-disc-pressed-duration"),
    frames: entry.style.getPropertyValue("--ui-hud-disc-pressed-frames"),
    strip: entry.style.getPropertyValue("--ui-hud-disc-pressed-strip"),
  });
  const none = { art: false, duration: "", frames: "", strip: "" };
  // The kit plays only a disc made with pressedStrip.
  expect(entry.hasAttribute("data-ui-hud-disc-pressed-strip")).toBe(true);
  expect(pressed()).toEqual(none);
  const strip = { durationMs: 180, frames: 3, url: "blob:menu" };
  showPauseEntry(COLOURS, { mode: "menu", reducedMotion: false, strip }, entry);
  expect(pressed()).toEqual({
    art: true,
    duration: "180ms",
    frames: "3",
    strip: 'url("blob:menu")',
  });
  showPauseEntry(COLOURS, { mode: "menu", reducedMotion: true, strip }, entry);
  expect(pressed().duration).toBe("0ms");
  showPauseEntry(COLOURS, { mode: "pause", reducedMotion: false }, entry);
  expect(pressed()).toEqual(none);
});
