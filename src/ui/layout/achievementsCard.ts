import { fitFormRowGap } from "@andornaut/game-kit/runtime/ui/formRow";
import { MODAL_FRAME } from "@andornaut/game-kit/runtime/ui/modalFrame";
import type { LayoutValues } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { ACHIEVEMENTS_CARD, CARD_CONTENT, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { CARD_CLOSE } from "./cardClose.ts";
import { FONT_METRICS } from "./fontRoles.ts";

// The Achievements card's geometry in base px (src/ui/dom/achievements.css lays it out): on the
// card's frame, two columns of entries filled down each column then across, a page at a time,
// over a one-row footer: Previous, the page count and Next centred, and Back at its right edge.
// Each row is as tall as its taller entry, and one gap separates every row (the form stack's).

// The tallest entry: its title line and its description's most lines, each a body line box.
const ENTRY_HEIGHT = FONT_METRICS.body.lineHeight * (1 + ACHIEVEMENTS_CARD.descriptionLines);

// The card's header (cardFrame.ts): it ends the gap below the close X's press target, where the
// list starts.
const HEADER = CARD_CLOSE.hit.y + CARD_CLOSE.hit.height + CARD_CONTENT.gap;
export const ACHIEVEMENTS_FRAME_SPACING = {
  bottomInset: CARD_CONTENT.padding - CARD_CONTENT.rowGap,
  titleInset: CARD_CONTENT.padding - CARD_CONTENT.frameBorder / 2 - CARD_CONTENT.rowGap,
};

// The footer: the pager and Back in one row, a text button's height.
export const ACHIEVEMENTS_FOOTER_HEIGHT = TEXT_BUTTON.height;

// How many entries one page holds: two columns of as many rows of the tallest entries, the least
// entry gap apart, as fit a card no taller than the view less the screen margin above and below,
// between its header and its footer.
export function achievementsPerPage(): number {
  const { gap } = CARD_CONTENT;
  const rowGap = ACHIEVEMENTS_CARD.entryGap.least;
  const room =
    SCREEN.height -
    2 * MODAL_FRAME.margin -
    HEADER -
    gap -
    ACHIEVEMENTS_FOOTER_HEIGHT -
    ACHIEVEMENTS_FRAME_SPACING.bottomInset;
  const rows = Math.floor((room + rowGap) / (ENTRY_HEIGHT + rowGap));
  if (rows < 1) {
    throw new Error("No achievement row fits the view");
  }
  return rows * ACHIEVEMENTS_CARD.columns;
}

// The rows a card of count entries shows: every page keeps the rows the first page fills, so the
// card keeps its size from page to page.
export function achievementsRows(count: number): number {
  return Math.ceil(Math.min(achievementsPerPage(), count) / ACHIEVEMENTS_CARD.columns);
}

// Each page's row heights, from the entries' measured heights in whole base px in entry order,
// perPage to a page. In columns of rows rows, entries fill down each column then across, each row
// is as tall as its tallest entry and a row no entry fills is empty, its height 0. Without rows,
// in one column, each entry is its own row.
export function achievementsPageRows(
  page: { readonly perPage: number; readonly rows?: number },
  heights: readonly number[],
): number[][] {
  const pages: number[][] = [];
  for (let start = 0; start < heights.length; start += page.perPage) {
    const shown = heights.slice(start, start + page.perPage);
    const { rows = shown.length } = page;
    const tallest = new Array<number>(rows).fill(0);
    shown.forEach((height, index) => {
      tallest[index % rows] = Math.max(tallest[index % rows]!, height);
    });
    pages.push(tallest);
  }
  return pages;
}

// The list's height at gap: its tallest page's rows, gap apart.
export function achievementsListHeight(gap: number, pages: readonly (readonly number[])[]): number {
  return Math.max(
    0,
    ...pages.map(
      (rows) => rows.reduce((sum, height) => sum + height, 0) + Math.max(0, rows.length - 1) * gap,
    ),
  );
}

// The one entry gap for every page (the kit's fitFormRowGap): the preferred gap where every page
// fits room, reduced uniformly until the tallest page fits, to no less than the least gap.
export function achievementsEntryGap(room: number, pages: readonly (readonly number[])[]): number {
  const { least, preferred } = ACHIEVEMENTS_CARD.entryGap;
  return fitFormRowGap(
    { minimum: least, preferred, room },
    pages.map((rows) => rows.map((height) => ({ height }))),
  );
}

// The list's layout properties at gap: the gap between its rows and its least height, its
// tallest page's up to room, so the card keeps its size from page to page and only a page taller
// than room scrolls the card's body.
export function achievementsListProperties(
  context: { readonly gap: number; readonly room?: number },
  pages: readonly (readonly number[])[],
): LayoutValues {
  const { gap, room = Number.POSITIVE_INFINITY } = context;
  return {
    "--achievements-list-height": Math.min(achievementsListHeight(gap, pages), room),
    "--achievements-row-gap": gap,
  };
}

// The layout properties achievements.css reads for a card of count entries, its list at the least
// gap and as tall as its rows of the tallest entries until the card measures its entries.
export function achievementsCardProperties(count: number): LayoutValues {
  const { gap, padding } = CARD_CONTENT;
  const rows = achievementsRows(count);
  return {
    "--achievements-column-gap": padding,
    "--achievements-columns": ACHIEVEMENTS_CARD.columns,
    "--achievements-icon": ACHIEVEMENTS_CARD.icon,
    "--achievements-icon-gap": gap,
    "--achievements-rows": rows,
    ...achievementsListProperties({ gap: ACHIEVEMENTS_CARD.entryGap.least }, [
      new Array<number>(rows).fill(ENTRY_HEIGHT),
    ]),
  };
}

export function achievementsSingleColumn(bodyWidth: number): boolean {
  const { columns, minColumnWidth } = ACHIEVEMENTS_CARD;
  return bodyWidth < columns * minColumnWidth + CARD_CONTENT.padding;
}

export function achievementsSummaryNeedsLine(
  footerWidth: number,
  pagerWidth: number,
  summaryWidth: number,
): boolean {
  return summaryWidth + CARD_CONTENT.gap > (footerWidth - pagerWidth) / 2;
}
