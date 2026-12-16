import { ACTION_GAPS, arrangeActions } from "@andornaut/game-kit/runtime/ui/actionGroup";
import {
  MODAL_FRAME,
  modalFrameRooms,
  placeModalFrame,
} from "@andornaut/game-kit/runtime/ui/modalFrame";
import { arrangePager, pagerSize } from "@andornaut/game-kit/runtime/ui/pager";
import {
  MAX_RENDER_SCALE,
  renderFit,
  renderScale,
} from "@andornaut/game-kit/runtime/view/renderScale";
import { layoutViews } from "@andornaut/game-kit/runtime/web/view/layoutViews";
import { expect, it } from "vitest";

import { ACHIEVEMENTS_CARD, CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Rect } from "../../data/types/index.ts";
import { ACHIEVEMENT_IDS } from "../../progress/index.ts";
import {
  ACHIEVEMENTS_FOOTER_HEIGHT,
  ACHIEVEMENTS_FRAME_SPACING,
  achievementsListHeight,
  achievementsPerPage,
  achievementsRows,
  achievementsSingleColumn,
  achievementsSummaryNeedsLine,
} from "./achievementsCard.ts";
import { FONT_METRICS } from "./fontRoles.ts";
import { hudClearance } from "./playView.ts";

// The pager's parts as the page measures them: two text buttons and a body line of count.
const PAGER = {
  count: { height: FONT_METRICS.body.lineHeight, width: 86 },
  next: { height: TEXT_BUTTON.height, width: 68 },
  previous: { height: TEXT_BUTTON.height, width: 102 },
};
const BACK = { height: TEXT_BUTTON.height, width: 70 };
const ROOM = modalFrameRooms({
  content: { height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 },
  families: CARD_WIDTH,
  family: "large",
}).body;

// The card's frame with rows rows of entries, as the card frame places a closeable, titled card.
function frame(rows: number, content: Rect = { ...SCREEN, x: 0, y: 0 }) {
  const { closeInset, closeSize, gap, padding } = CARD_CONTENT;
  return placeModalFrame(
    {
      close: { face: { height: closeSize, width: closeSize, x: closeInset, y: closeInset } },
      content,
      families: CARD_WIDTH,
      family: "large",
      gap,
      insets: { bottom: ACHIEVEMENTS_FRAME_SPACING.bottomInset },
      margin: MODAL_FRAME.margin,
      padding,
    },
    {
      body: achievementsListHeight(rows),
      bodyOutset: 0,
      footer: ACHIEVEMENTS_FOOTER_HEIGHT,
      title: {
        height: FONT_METRICS.mainHeading.lineHeight,
        inset: ACHIEVEMENTS_FRAME_SPACING.titleInset,
      },
    },
  );
}

it("keeps the page count the card gap from Previous's and Next's faces", () => {
  const { count, next, previous } = arrangePager({ width: pagerSize(PAGER).width }, PAGER);
  expect({
    afterCount: next.face.x - (count.x + count.width),
    beforeCount: count.x - (previous.face.x + previous.face.width),
    // Each button's press area stops halfway to the count.
    nextPress: next.outset.left,
    previousPress: previous.outset.right,
  }).toEqual({
    afterCount: CARD_CONTENT.gap,
    beforeCount: CARD_CONTENT.gap,
    nextPress: CARD_CONTENT.gap / 2,
    previousPress: CARD_CONTENT.gap / 2,
  });
});

it("centres the pager in the one-row footer with Back at its right edge", () => {
  const pager = pagerSize(PAGER);
  const footer = arrangeActions({ middle: pager, variant: "footer", width: ROOM }, [
    { key: "back", role: "primary", size: BACK },
  ]);
  const [back] = footer.actions;
  if (back === undefined || back.hidden || footer.middle === undefined) {
    throw new Error("The footer places the pager and Back");
  }
  expect({
    axis: footer.axis,
    backRight: back.face.x + back.face.width,
    height: footer.group.height,
    pager: footer.middle.x + footer.middle.width / 2,
  }).toEqual({ axis: "row", backRight: ROOM, height: ACHIEVEMENTS_FOOTER_HEIGHT, pager: ROOM / 2 });
  expect(back.face.x - (footer.middle.x + footer.middle.width)).toBeGreaterThanOrEqual(
    ACTION_GAPS.standard.row,
  );
});

it("shows as many rows as fit the view less the screen margin, without scrolling", () => {
  const rows = achievementsRows(ACHIEVEMENT_IDS.length);
  const most = SCREEN.height - 2 * MODAL_FRAME.margin;
  expect({
    fits: frame(rows).card.height <= most,
    perPage: achievementsPerPage(),
    rows,
    scrolls: frame(rows).scrolls,
    tallerScrolls: frame(rows + 1).scrolls,
  }).toEqual({
    fits: true,
    perPage: rows * ACHIEVEMENTS_CARD.columns,
    // The one-row footer leaves room for three rows of entries.
    rows: 3,
    scrolls: false,
    tallerScrolls: true,
  });
});

it("keeps a short card's rows to its entries", () => {
  expect(achievementsRows(1)).toBe(1);
});

it("fits three rows and the three footer regions within the notched landscape view", () => {
  const phone = layoutViews("landscape", SCREEN)[1]!;
  const safe = hudClearance(
    phone.insets,
    renderFit(SCREEN, renderScale(MAX_RENDER_SCALE, phone.devicePixelRatio), phone.css),
  );
  const content = {
    height: SCREEN.height - Math.ceil(safe.top) - Math.ceil(safe.bottom),
    width: SCREEN.width - Math.ceil(safe.left) - Math.ceil(safe.right),
    x: Math.ceil(safe.left),
    y: Math.ceil(safe.top),
  };
  const placed = frame(3, content);
  expect(placed.scrolls).toBe(false);
  expect(placed.card.x).toBeGreaterThanOrEqual(content.x);
  expect(placed.card.x + placed.card.width).toBeLessThanOrEqual(content.x + content.width);
  expect(achievementsSingleColumn(placed.body.width)).toBe(false);
  expect(achievementsSummaryNeedsLine(placed.footer!.width, pagerSize(PAGER).width, 120)).toBe(
    false,
  );
});

it("falls back to one entry column and gives a crowded summary its own line", () => {
  const placed = frame(3, { height: SCREEN.height, width: 440, x: 140, y: 0 });
  expect(achievementsSingleColumn(placed.body.width)).toBe(true);
  expect(achievementsSummaryNeedsLine(placed.footer!.width, pagerSize(PAGER).width, 120)).toBe(
    true,
  );
});
