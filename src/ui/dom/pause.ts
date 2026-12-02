import { createActionGroup } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { HUD_DISC_ART_CLASS } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { HUD_EDGE } from "../../data/layout.ts";
import type { GameText, SkillId } from "../../data/types/index.ts";
import { SKILL_IDS } from "../../progress/index.ts";
import { createGameHudDisc } from "../binding/index.ts";
import {
  ENTRY_ORIGIN,
  ENTRY_WIDTH,
  HUD_DISC_SIZES,
  SKILL_HUD_GROUP,
  SKILL_HUD_TOP,
  skillHudItems,
  skillHudWidth,
} from "../layout/index.ts";
import {
  type ActionsContext,
  type ActionsGridContext,
  type ActionsView,
  createActions,
} from "./actions.ts";
import { type CardFrame, createCardFrame, setTextButtonLabel, textButton } from "./card.ts";
import { UI_COVERED } from "./layer.ts";
import { registerLayout } from "./layout.ts";
import { createNavigationDisc } from "./navigationDisc.ts";
import type { SkillDiscLook } from "./skillDisc.ts";
import type { PressedStrip } from "./skin.ts";

// The pause scene's view in the HTML UI (pause.css, on ui.css and skillDisc.css): the pause card,
// the entry disc at the view's top-left corner and the skill HUD along its top-right. The entry
// and each skill are the kit's HUD discs, each one's box its face, in two action groups that own
// the gaps and the press areas: the entry alone, and the skills in a row of small buttons. While
// the card is open the entry and the HUD stay painted over its backdrop, dimmed and inert, so a
// press on them passes to the backdrop: a tap outside the card, which closes it. A card under this
// view (a conversation, its choice or a summary) covers the HUD and entry the same way: they stay
// painted but dim and take no presses beneath the top card.

// The entry group's corner and the skill row's top and right insets, in base px.
export const PAUSE_LAYOUT: LayoutValues = {
  "--pause-entry-x": ENTRY_ORIGIN.x,
  "--pause-entry-y": ENTRY_ORIGIN.y,
  "--skill-hud-right": HUD_EDGE,
  "--skill-hud-y": SKILL_HUD_TOP,
};

// The palette colours the pause button and the skill discs are drawn in, as 0xrrggbb.
export interface PauseColours {
  readonly cream: number;
  readonly dslate: number;
  readonly ink: number;
  readonly navy: number;
  readonly white: number;
  readonly yellow: number;
}

// Each entry mode's art, whose press and held frames (PAUSE_ENTRY_PRESSED_TAGS) are its disc's
// pressed strip.
export const PAUSE_ENTRY_ART = { menu: "ui-menu", pause: "ui-pause" } as const;
export const PAUSE_ENTRY_PRESSED_TAGS = ["press", "held"] as const;

// How the entry shows: its mode's glyph and, once cut, its mode's pressed strip, which shows its
// held frame at once under reduced motion.
export interface PauseEntry {
  readonly mode: "menu" | "pause";
  readonly reducedMotion: boolean;
  readonly strip?: PressedStrip | undefined;
}

export interface PauseWords {
  readonly card: {
    readonly achievements: string;
    readonly cheats: string;
    readonly close: string;
    readonly home: string;
    readonly resume: string;
    readonly settings: string;
    readonly title: string;
  };
  // The pause button's accessible name.
  readonly button: string;
  // The selected skill's readiness, which its button is described by.
  readonly ready: string;
  readonly recharging: string;
  // Each skill button's accessible name.
  readonly skills: Readonly<Record<SkillId, string>>;
}

export type PauseCardButton = "achievements" | "cheats" | "home" | "resume" | "settings";

export interface PauseCardView {
  readonly backdrop: HTMLElement;
  readonly buttons: Readonly<Record<PauseCardButton, HTMLButtonElement>>;
  readonly close: HTMLButtonElement;
  readonly dialog: HTMLElement;
  readonly frame: CardFrame;
  // The menu's action group: one stack, or a grid of two columns above the centred primary.
  readonly menu: ActionsView;
  readonly root: HTMLElement;
}
export interface SkillButtonView {
  readonly button: HTMLButtonElement;
  // The skill's glyph, the button's icon, whose source the caller sets.
  readonly glyph: HTMLImageElement;
}

export interface PauseView {
  // The card in its own wrapper, hidden while the card is closed: the backdrop that takes taps
  // outside the card, and the dialog.
  readonly card: PauseCardView;
  // The entry's action group, which holds pauseButton alone and is what the UI layer mounts as
  // the global menu entry.
  readonly entry: HTMLElement;
  // The skill HUD, the skills' action group, remains painted while modal cover disables its
  // controls.
  readonly hud: HTMLElement;
  readonly pauseButton: HTMLButtonElement;
  // The descriptions of the selected skill's readiness, by whether it is ready.
  readonly readiness: Readonly<Record<"ready" | "recharging", HTMLElement>>;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  readonly skills: Readonly<Record<SkillId, SkillButtonView>>;
  // Places the shown discs in their groups. The UI layer runs it when a disc shows or hides; call
  // it to place them at once.
  arrange(): void;
}

// The view, with the card's dialog identified by id, which its parts' ids extend. Everything
// starts hidden.
export function createPauseView(
  document: Document,
  colours: PauseColours,
  id: string,
  words: PauseWords,
): PauseView {
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
    const created = document.createElement(tag);
    created.className = className;
    return created;
  };
  const root = element("div", "pause-scene");
  writeLayoutProperties(PAUSE_LAYOUT, root);
  const frame = createCardFrame(document, {
    className: "pause-card",
    close: words.card.close,
    id,
    title: words.card.title,
    width: "medium",
  });
  const buttons = Object.fromEntries(
    pauseMenuActions(words.card).map(({ key, label, primary }) => [
      key,
      textButton(document, label, primary),
    ]),
  ) as Record<PauseCardButton, HTMLButtonElement>;
  const menu = createActions(document, [], {
    className: "ui-card-actions",
    context: STACK,
    grid: () =>
      buttons.home.hidden ? undefined : { ...GRID, locked: (button) => button === buttons.resume },
  });
  frame.content.append(menu.element);
  const card: PauseCardView = {
    backdrop: frame.backdrop,
    buttons,
    close: frame.close!,
    dialog: frame.dialog,
    frame,
    menu,
    root: frame.root,
  };
  card.root.hidden = true;
  const view = element("div", "ui-view pause-hud-view");
  const { element: pauseButton } = createGameHudDisc(document, {
    art: element("span", "pause-disc-glyphs"),
    className: "pause-button ui-button-reset",
    name: words.button,
    pressedStrip: true,
    size: "entry",
    sizes: HUD_DISC_SIZES,
  });
  pauseButton.tabIndex = -1;
  pauseButton.hidden = true;
  showPauseEntry(colours, { mode: "pause", reducedMotion: false }, pauseButton);
  const entry = createActionGroup(document, { className: "pause-entry" });
  writeLayoutProperties(PAUSE_LAYOUT, entry.element);
  entry.element.append(pauseButton);
  const face = { height: HUD_DISC_SIZES.entry.face, width: HUD_DISC_SIZES.entry.face };
  const hudGroup = createActionGroup(document, { className: "skill-hud" });
  const hud = hudGroup.element;
  writeLayoutProperties(PAUSE_LAYOUT, hud);
  hud.toggleAttribute(UI_COVERED, true);
  const readiness = {
    ready: element("span", "skill-hud-readiness"),
    recharging: element("span", "skill-hud-readiness"),
  };
  for (const [state, description] of Object.entries(readiness)) {
    description.id = `${id}-skill-${state}`;
    description.hidden = true;
    description.textContent = words[state as keyof typeof readiness];
  }
  const skills = Object.fromEntries(
    SKILL_IDS.map((skill) => {
      const glyph = element("img", "ui-skill-disc-glyph");
      glyph.alt = "";
      const { element: button } = createGameHudDisc(document, {
        className: "skill-button ui-button-reset",
        icon: glyph,
        name: words.skills[skill],
        size: "skill",
        sizes: HUD_DISC_SIZES,
      });
      button.tabIndex = -1;
      button.hidden = true;
      button.dataset.skill = skill;
      button.setAttribute("aria-pressed", "false");
      return [skill, { button, glyph }];
    }),
  ) as Record<SkillId, SkillButtonView>;
  hud.append(...SKILL_IDS.map((skill) => skills[skill].button));
  view.append(entry.element, hud, ...Object.values(readiness));
  root.append(card.root, view);
  // A hidden disc has no place, so each group is arranged again when one shows or hides. The
  // skill row is as wide as its shown discs and their gaps, and pause.css holds its right edge
  // HUD_EDGE in from the view's right, so the discs pack against it.
  const arrange = () => {
    entry.arrange({ axis: "row", width: ENTRY_WIDTH }, [
      { element: pauseButton, role: "navigation", size: face },
    ]);
    const items = skillHudItems(SKILL_IDS.filter((skill) => !skills[skill].button.hidden));
    hudGroup.arrange(
      { ...SKILL_HUD_GROUP, width: skillHudWidth(items.filter((item) => !item.hidden).length) },
      items.map(({ key, role, size }) => ({ element: skills[key].button, role, size })),
    );
  };
  registerLayout(arrange, entry.element);
  registerLayout(arrange, hud);
  return {
    arrange,
    card,
    entry: entry.element,
    hud,
    pauseButton,
    readiness,
    root,
    skills,
  };
}

// Shows entry on the entry's button. Each mode's glyph is its own SVG in the disc's face art,
// drawn the first time it shows and kept, so a mode change never replaces the element a press is
// on. Until its strip is cut the entry presses in the theme's pressed fill (pause.css).
export function showPauseEntry(
  colours: PauseColours,
  entry: PauseEntry,
  button: HTMLButtonElement,
): void {
  const art = button.querySelector(`.${HUD_DISC_ART_CLASS}`)!;
  const glyphs = [...art.querySelectorAll<SVGSVGElement>(".pause-disc")];
  let shown = glyphs.find((svg) => svg.dataset.mode === entry.mode);
  if (shown === undefined) {
    shown = createNavigationDisc(button.ownerDocument, colours, entry.mode);
    shown.classList.add("pause-disc");
    shown.dataset.mode = entry.mode;
    art.append(shown);
  }
  for (const svg of [...glyphs, shown]) {
    svg.toggleAttribute("data-shown", svg === shown);
  }
  const { strip } = entry;
  button.toggleAttribute("data-pressed-art", strip !== undefined);
  if (strip === undefined) {
    for (const name of PRESSED_STRIP_PROPERTIES) {
      button.style.removeProperty(name);
    }
    return;
  }
  writeLayoutProperties(
    {
      "--ui-hud-disc-pressed-duration": `${entry.reducedMotion ? 0 : strip.durationMs}ms`,
      "--ui-hud-disc-pressed-frames": strip.frames,
      "--ui-hud-disc-pressed-strip": `url("${strip.url}")`,
    },
    button,
  );
}

const PRESSED_STRIP_PROPERTIES = [
  "--ui-hud-disc-pressed-duration",
  "--ui-hud-disc-pressed-frames",
  "--ui-hud-disc-pressed-strip",
] as const;

// How a skill button shows: whether it has a slot in the row, its disc's look, and whether the
// keyboard's focus may reach it.
export interface SkillButtonState extends SkillDiscLook {
  readonly selected: boolean;
  readonly shown: boolean;
  readonly tabbable: boolean;
}

// Shows a skill button in state: its disc yellow while ready, pressed while selected, and the
// selected one described by its readiness.
export function showSkillButton(
  readiness: PauseView["readiness"],
  state: SkillButtonState,
  view: SkillButtonView,
): void {
  const { button } = view;
  button.hidden = !state.shown;
  button.tabIndex = state.tabbable ? 0 : -1;
  button.setAttribute("aria-pressed", String(state.selected));
  if (state.selected) {
    button.setAttribute(
      "aria-describedby",
      (state.ready ? readiness.ready : readiness.recharging).id,
    );
  } else {
    button.removeAttribute("aria-describedby");
  }
  button.toggleAttribute("data-ready", state.ready);
}

// The four-action menu is one stack of full-width faces. With Back to title shown, the five
// actions are a grid of two equal columns, the primary last in a centred row of its own.
const STACK: ActionsContext = { axis: "stack", stackWidth: "fill" };
const GRID: ActionsGridContext = { cellWidth: "fill", columns: 2 };

// Vertical menu actions keep the primary last in both reading and visual order.
export function pauseMenuActions(words: PauseWords["card"]): readonly {
  readonly key: PauseCardButton;
  readonly label: string;
  readonly primary?: boolean;
}[] {
  return [
    { key: "achievements", label: words.achievements },
    { key: "cheats", label: words.cheats },
    { key: "settings", label: words.settings },
    { key: "home", label: words.home },
    { key: "resume", label: words.resume, primary: true },
  ];
}

export function showPauseMenu(
  words: Pick<GameText, "menu" | "pause">,
  mode: "menu" | "pause",
  homeShown: boolean,
  view: PauseView,
): void {
  const { buttons, frame, menu } = view.card;
  frame.frame.setTitle(mode === "pause" ? words.pause.title : words.menu.title);
  setTextButtonLabel(mode === "pause" ? words.pause.resume : words.pause.close, buttons.resume);
  buttons.home.hidden = !homeShown;
  buttons.achievements.hidden = false;
  const { achievements, cheats, home, resume, settings } = buttons;
  const order =
    mode === "pause"
      ? [achievements, settings, cheats, home]
      : [achievements, cheats, settings, home];
  menu.element.append(...order, resume);
  // The frame gives the group its room, then takes its height.
  frame.layout();
  menu.arrange();
  frame.layout();
}
