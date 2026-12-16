import { MODAL_FRAME } from "@andornaut/game-kit/runtime/ui/modalFrame";
import type { LayoutValues } from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import { ACHIEVEMENTS_CARD, CARD_CONTENT, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { CARD_CLOSE } from "./cardClose.ts";
import { FONT_METRICS } from "./fontRoles.ts";

// The Achievements card's geometry in base px (src/ui/dom/achievements.css lays it out): on the
// card's frame, two columns of entries filled down each column then across, a page at a time,
// over a one-row footer: Previous, the page count and Next centred, and Back at its right edge.

// One entry's height: its title line and its description's lines, each a body line box.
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

// The list's height at rows rows.
export function achievementsListHeight(rows: number): number {
  return rows * ENTRY_HEIGHT + Math.max(0, rows - 1) * CARD_CONTENT.rowGap;
}

// How many entries one page holds: two columns of as many rows as fit a card no taller than the
// view less the screen margin above and below, between its header and its footer.
export function achievementsPerPage(): number {
  const { gap, rowGap } = CARD_CONTENT;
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

// The layout properties achievements.css reads for a card of count entries.
export function achievementsCardProperties(count: number): LayoutValues {
  const { gap, padding } = CARD_CONTENT;
  return {
    "--achievements-column-gap": padding,
    "--achievements-columns": ACHIEVEMENTS_CARD.columns,
    "--achievements-entry-height": ENTRY_HEIGHT,
    "--achievements-icon": ACHIEVEMENTS_CARD.icon,
    "--achievements-icon-gap": gap,
    "--achievements-row-gap": CARD_CONTENT.rowGap,
    "--achievements-rows": achievementsRows(count),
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
