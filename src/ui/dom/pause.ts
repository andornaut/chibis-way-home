import { BUTTON_RESET_CLASS } from "@andornaut/game-kit/runtime/ui/uiTheme";
import { createActionGroup } from "@andornaut/game-kit/runtime/web/ui/dom/actionGroup";
import { createControlGlyph } from "@andornaut/game-kit/runtime/web/ui/dom/controlGlyph";
import type { HudDiscView } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { HUD_EDGE } from "../../data/layout.ts";
import type { GameText, SkillId } from "../../data/types/index.ts";
import { SKILL_IDS } from "../../progress/index.ts";
import { createGameHudDisc, createGameNavigationDisc } from "../binding/index.ts";
import {
  ENTRY_ORIGIN,
  ENTRY_WIDTH,
  HUD_DISC_SIZES,
  PAUSE_DISC,
  SKILL_HUD_GROUP,
  SKILL_HUD_TOP,
  skillHudItems,
  skillHudWidth,
} from "../layout/index.ts";
import { type ActionsView, createActions } from "./actions.ts";
import { type CardFrame, createCardFrame, setTextButtonLabel, textButton } from "./card.ts";
import { UI_COVERED } from "./layer.ts";
import { watchLayout } from "./refit.ts";
import type { SkillDiscLook } from "./skillDisc.ts";

// The pause scene's view in the HTML UI (pause.css, on ui.css and skillDisc.css): the pause card,
// the entry disc at the view's top-left corner and the skill HUD along its top-right. The entry
// and each skill are the kit's HUD discs, each one's box its face, in two action groups that own
// the gaps and the press areas: the entry alone, and the skills in a row of small buttons. While
// the card is open the entry and the HUD stay painted over its backdrop, dimmed and inert, so a
// press on them passes to the backdrop: a tap outside the card, which closes it. A card under this
// view (a conversation, its choice or a summary) covers the HUD and entry the same way: they stay
// painted but dim and take no presses beneath the top card.

// The entry group's corner, its disc's inset in its face, and the skill row's top and right
// insets, in base px. pause.css moves each in to clear the safe-area insets (ui.css).
export const PAUSE_LAYOUT: LayoutValues = {
  "--pause-entry-inset": PAUSE_DISC.inset,
  "--pause-entry-x": ENTRY_ORIGIN.x,
  "--pause-entry-y": ENTRY_ORIGIN.y,
  "--skill-hud-right": HUD_EDGE,
  "--skill-hud-y": SKILL_HUD_TOP,
};

// The entry's modes: Pause in play, Menu elsewhere.
export type PauseEntryMode = "menu" | "pause";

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
  // The entry's accessible name in each mode: Pause, and Menu.
  readonly button: string;
  readonly menu: string;
  // The selected skill's readiness, which its button is described by.
  readonly ready: string;
  readonly recharging: string;
  // Each skill button's accessible name.
  readonly skills: Readonly<Record<SkillId, string>>;
}

export type PauseCardButton = "achievements" | "cheats" | "home" | "resume" | "settings";

export interface PauseCardView {
  readonly buttons: Readonly<Record<PauseCardButton, HTMLButtonElement>>;
  readonly close: HTMLButtonElement;
  readonly dialog: HTMLElement;
  readonly frame: CardFrame;
  // The title Menu keeps its navigation stack in the body.
  readonly menu: ActionsView;
  readonly root: HTMLElement;
}
export interface SkillButtonView {
  readonly button: HTMLButtonElement;
  readonly disc: HudDiscView;
  // The skill's glyph, the button's icon, whose source the caller sets.
  readonly glyph: HTMLImageElement;
  // The disc's state, which showSkillButton sets: whether it shows and whether it is selected.
  readonly state: { selected: boolean; shown: boolean };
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
  // Places the shown discs in their groups. The kit's refits run it when a disc shows or hides;
  // call it to place them at once.
  arrange(): void;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;

  // Shows mode on the entry's disc (the kit's navigation disc): its name and glyph, each mode's
  // glyph made once and kept, so a mode change never replaces the element a press is on.
  showEntry(mode: PauseEntryMode): void;
}

// The view, with the card's dialog identified by id, which its parts' ids extend. Everything
// starts hidden.
export function createPauseView(document: Document, id: string, words: PauseWords): PauseView {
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
    context: { axis: "stack" },
  });
  frame.content.append(menu.element);
  const card: PauseCardView = {
    buttons,
    close: frame.close!,
    dialog: frame.dialog,
    frame,
    menu,
    root: frame.root,
  };
  card.root.hidden = true;
  const view = element("div", "ui-view pause-hud-view");
  // The entry presses in the kit's pressed face; it has no art faces, so no strip plays and
  // reduced motion changes nothing.
  const look = (mode: PauseEntryMode, name: string) => ({
    glyph: createControlGlyph(document, mode),
    name,
  });
  const entryDisc = createGameNavigationDisc(document, {
    className: `pause-button ${BUTTON_RESET_CLASS}`,
    looks: { menu: look("menu", words.menu), pause: look("pause", words.button) },
    mode: "pause",
    reducedMotion: () => false,
    size: "entry",
    sizes: HUD_DISC_SIZES,
  });
  const pauseButton = entryDisc.element;
  pauseButton.tabIndex = -1;
  pauseButton.hidden = true;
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
      const state = { selected: false, shown: false };
      const disc = createGameHudDisc(document, {
        className: `skill-button ${BUTTON_RESET_CLASS}`,
        getState: () => ({
          availability: { kind: state.shown ? "available" : "omitted" },
          toggled: state.selected,
        }),
        icon: glyph,
        name: words.skills[skill],
        size: "skill",
        sizes: HUD_DISC_SIZES,
      });
      const button = disc.element;
      button.tabIndex = -1;
      button.dataset.skill = skill;
      return [skill, { button, disc, glyph, state }];
    }),
  ) as Record<SkillId, SkillButtonView>;
  hud.append(...SKILL_IDS.map((skill) => skills[skill].button));
  view.append(entry.element, hud, ...Object.values(readiness));
  root.append(card.root, view);
  // A hidden disc has no place, so each group is arranged again when one shows or hides. The
  // skill row is as wide as its shown discs and their gaps, and pause.css holds its right edge
  // HUD_EDGE in from the game area's right, or the side clearance, so the discs pack against it.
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
  const stops = [watchLayout(arrange, entry.element), watchLayout(arrange, hud)];
  return {
    arrange,
    card,
    dispose() {
      stops.forEach((stop) => stop());
      menu.dispose();
      frame.dispose();
    },
    entry: entry.element,
    hud,
    pauseButton,
    readiness,
    root,
    showEntry: (mode) => entryDisc.setMode(mode),
    skills,
  };
}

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
  view.state.selected = state.selected;
  view.state.shown = state.shown;
  view.disc.refresh();
  button.tabIndex = state.tabbable ? 0 : -1;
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

// The primary is last in reading and visual order.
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
  settings.toggleAttribute("data-start-menu-settings", mode === "menu" && !homeShown);
  menu.element.hidden = homeShown;
  if (homeShown) {
    if (!frame.frame.footer.element.contains(achievements)) {
      // The grid's rows read Achievements and Settings, then Cheats and Back to title.
      frame.setFooter([achievements, settings, cheats, home, resume], undefined, {
        cellWidth: "row-fill",
        columns: 2,
      });
    }
  } else {
    if (!menu.element.contains(achievements)) {
      // Start's stack reads Achievements, Cheats and Settings.
      menu.element.append(achievements, cheats, settings, home, resume);
      frame.setFooter([]);
    }
    // The frame gives the title stack its room, then takes its height.
    frame.layout();
    menu.arrange();
  }
  frame.layout();
}
