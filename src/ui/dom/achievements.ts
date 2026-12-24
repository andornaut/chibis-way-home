import { fillNames } from "@andornaut/game-kit/runtime/lines";
import type { ButtonSize } from "@andornaut/game-kit/runtime/ui/buttonLayout";
import { modalFrameRooms } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { pagerSize, type PagerState } from "@andornaut/game-kit/runtime/ui/pager";
import { writeLayoutProperties } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";
import type { PagerView } from "@andornaut/game-kit/runtime/web/ui/dom/pager";
import { readUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

import { ACHIEVEMENTS_CARD, CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { createGamePager, type GameAction } from "../binding/index.ts";
import {
  ACHIEVEMENTS_FRAME_SPACING,
  achievementsCardProperties,
  achievementsEntryGap,
  achievementsListHeight,
  achievementsListProperties,
  achievementsPageRows,
  achievementsPerPage,
  achievementsRows,
  achievementsSingleColumn,
  achievementsSummaryNeedsLine,
  FONT_METRICS,
} from "../layout/index.ts";
import { setTextButtonRole } from "./buttonLayout.ts";
import { type CardFrame, createCardFrame } from "./cardFrame.ts";
import { elementsOf } from "./element.ts";
import { rendered, watchLayout } from "./refit.ts";
import { REFUSAL_CUE } from "./refusal.ts";
import { TEXT_BUTTON_APPEARANCE, textButton } from "./textButton.ts";

// The Achievements card in the HTML UI (achievements.css) on the card frame: its title, a list
// of every entry, a page at a time, and a footer with the catalogue total at the left, pager in
// the centre and Back at the right. The close X follows the footer controls in focus order. Each
// row of entries is as tall as its taller entry, every row one gap apart: the form stack's
// preferred gap, or the largest smaller one with which every page fits (achievementsEntryGap).

// One entry's words and state: its progress is a locked entry's count, where it has one.
export interface AchievementsCardEntry {
  readonly description: string;
  readonly earned: boolean;
  readonly progress?: string;
  readonly title: string;
}

export interface AchievementsCardWords {
  readonly back: string;
  readonly locked: string;
  readonly next: string;
  readonly previous: string;
  readonly summary: string;
  readonly title: string;
  readonly unlocked: string;
}

// The pager's page, its count's words, its guard and its step, from the scene.
export interface AchievementsPager {
  readonly active: () => boolean;
  readonly countText: (state: PagerState) => string;
  readonly reducedMotion: () => boolean;
  readonly state: () => PagerState;
  readonly step: (direction: -1 | 1) => void;
}

export type AchievementsTarget = "back" | "close" | "next" | "previous";

export interface AchievementsCardView {
  readonly buttons: Readonly<Record<AchievementsTarget, HTMLButtonElement>>;
  // The card itself: role dialog, named by its title.
  readonly dialog: HTMLElement;
  readonly frame: CardFrame;
  // Each entry's list item and icon, in entry order.
  readonly entries: readonly { readonly icon: HTMLImageElement; readonly item: HTMLElement }[];
  readonly pager: PagerView;
  // Previous and Next as the actions the scene binds.
  readonly pagerActions: readonly GameAction[];
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
}

// The card for words and entries, its dialog identified by id, which its title's id extends. An
// entry's icon states whether it is earned, as its text alternative; the caller sets its source.
export function createAchievementsCard(
  document: Document,
  id: string,
  words: AchievementsCardWords,
  paging: AchievementsPager,
  entries: readonly AchievementsCardEntry[],
): AchievementsCardView {
  const element = elementsOf(document);
  const text = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    value: string,
  ) => {
    const created = element(tag, className);
    created.textContent = value;
    return created;
  };
  const safeArea = element("div", "achievements-safe-area");
  safeArea.setAttribute("aria-hidden", "true");
  const content = () => {
    const unit = readUnit(safeArea);
    const style = document.defaultView!.getComputedStyle(safeArea);
    const inset = (value: string) => Math.ceil((Number.parseFloat(value) || 0) / unit);
    const x = inset(style.left);
    const y = inset(style.top);
    return {
      height: SCREEN.height - y - inset(style.bottom),
      width: SCREEN.width - x - inset(style.right),
      x,
      y,
    };
  };
  const frame = createCardFrame(document, {
    ...ACHIEVEMENTS_FRAME_SPACING,
    bodyOutset: 0,
    className: "achievements-card",
    close: words.back,
    content,
    id,
    title: words.title,
    width: "large",
  });
  frame.frame.element.before(safeArea);
  writeLayoutProperties(achievementsCardProperties(entries.length), frame.root);
  const list = element("ul", "achievements-list ui-text-body");
  const shown = entries.map((entry) => {
    const item = element("li", "achievements-entry");
    item.toggleAttribute("data-earned", entry.earned);
    const icon = element("img", "achievements-icon");
    icon.alt = entry.earned ? words.unlocked : words.locked;
    const heading = element("p", "achievements-heading");
    heading.append(text("span", "achievements-title ui-text-label", entry.title));
    if (entry.progress !== undefined) {
      heading.append(text("span", "achievements-progress", entry.progress));
    }
    const body = element("div", "achievements-text");
    body.append(heading, text("p", "achievements-description", entry.description));
    item.append(icon, body);
    return { icon, item };
  });
  list.append(...shown.map(({ item }) => item));
  frame.content.append(list);
  const { actions, view: pager } = createGamePager(document, {
    active: paging.active,
    appearance: TEXT_BUTTON_APPEARANCE,
    className: "achievements-pager",
    countText: paging.countText,
    labels: { next: words.next, previous: words.previous },
    refusal: { cue: REFUSAL_CUE, reducedMotion: paging.reducedMotion },
    state: paging.state,
    step: paging.step,
  });
  pager.count.classList.add("ui-text-body");
  setTextButtonRole(false, pager.previous.element);
  setTextButtonRole(false, pager.next.element);
  const back = textButton(document, words.back, true);
  const percent = entries.length
    ? Math.round((100 * entries.filter(({ earned }) => earned).length) / entries.length)
    : 0;
  const summary = text(
    "p",
    "achievements-summary ui-text-body",
    fillNames(words.summary, { percent: String(percent) }),
  );
  frame.frame.footerSlot.prepend(summary);
  const pagerSlot = element("div", "achievements-pager-slot");
  pagerSlot.append(pager.element);
  const footer: {
    middle: { readonly element: HTMLElement; readonly size: ButtonSize };
  } = {
    middle: { element: pagerSlot, size: { height: TEXT_BUTTON.height, width: 1 } },
  };
  frame.frame.footer.element.append(pagerSlot);
  frame.setFooter([back], footer);
  const entryRows = { perPage: achievementsPerPage(), rows: achievementsRows(entries.length) };
  const stopPager = watchLayout(() => {
    if (!rendered(frame.frame.element)) {
      return;
    }
    const sizes = pager.measure();
    const size = pagerSize(sizes);
    const room = modalFrameRooms({ content: content(), families: CARD_WIDTH, family: "large" });
    const single = achievementsSingleColumn(room.body);
    list.toggleAttribute("data-single-column", single);
    const summaryWidth = layoutBorderBoxSize(summary).width / readUnit(summary);
    const separateLine = achievementsSummaryNeedsLine(room.footer, size.width, summaryWidth);
    summary.toggleAttribute("data-separate-line", separateLine);
    pager.arrange({ sizes, width: size.width });
    footer.middle = {
      element: pagerSlot,
      size: {
        height: size.height + (separateLine ? FONT_METRICS.body.lineHeight + CARD_CONTENT.gap : 0),
        width: size.width,
      },
    };
    frame.layout();
    fitEntryGap(
      { frame, list, page: single ? { perPage: entryRows.perPage } : entryRows },
      shown.map(({ item }) => item),
    );
  }, frame.frame.card);
  return {
    buttons: {
      back,
      close: frame.close!,
      next: pager.next.element,
      previous: pager.previous.element,
    },
    dialog: frame.dialog,
    dispose() {
      stopPager();
      frame.dispose();
    },
    entries: shown,
    frame,
    pager,
    pagerActions: actions,
    root: frame.root,
  };
}

// Places items, the list's entries, in rows the one entry gap apart: every page's rows from each
// entry's height, measured with every entry shown at its column's width, then the preferred gap,
// or where the card's body would scroll, the gap with which its rows fit the room the body has,
// the list no taller than that room. Only a page whose rows overflow it at the least gap scrolls.
// Without page.rows, in one column, each entry is its own row.
function fitEntryGap(
  context: {
    readonly frame: CardFrame;
    readonly list: HTMLElement;
    readonly page: { readonly perPage: number; readonly rows?: number };
  },
  items: readonly HTMLElement[],
): void {
  const { frame, list } = context;
  const unit = readUnit(list);
  list.toggleAttribute("data-measuring", true);
  const heights = items.map((item) => Math.ceil(layoutBorderBoxSize(item).height / unit - 1e-3));
  list.toggleAttribute("data-measuring", false);
  const pages = achievementsPageRows(context.page, heights);
  const place = (list: { readonly gap: number; readonly room?: number }) => {
    writeLayoutProperties(achievementsListProperties(list, pages), frame.root);
    return frame.layout();
  };
  const { preferred } = ACHIEVEMENTS_CARD.entryGap;
  if (place({ gap: preferred })?.scrolls !== true) {
    return;
  }
  const body = frame.frame.body;
  const overflow = Math.ceil((body.scrollHeight - body.clientHeight) / unit - 1e-3);
  const room = Math.max(0, achievementsListHeight(preferred, pages) - overflow);
  place({ gap: achievementsEntryGap(room, pages), room });
}

// Shows page's entries, perPage to a page, and the pager as the page leaves it. No button keeps
// a pressed look across the change.
export function showAchievementsPage(
  page: { readonly page: number; readonly perPage: number },
  view: AchievementsCardView,
): void {
  view.entries.forEach(({ item }, index) => {
    item.hidden = Math.floor(index / page.perPage) !== page.page;
  });
  view.frame.frame.body.scrollTop = 0;
  view.pager.refresh();
  for (const button of Object.values(view.buttons)) {
    delete button.dataset.pressed;
  }
}
