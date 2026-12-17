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
  achievementsCardProperties,
  achievementsEntryGap,
  achievementsListHeight,
  achievementsListProperties,
  achievementsPageRows,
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
// An entry's height with a one-line description and with its description's most lines.
const LINE = FONT_METRICS.body.lineHeight;
const SHORT = 2 * LINE;
const TALLEST = LINE * (1 + ACHIEVEMENTS_CARD.descriptionLines);
const { least: LEAST, preferred: PREFERRED } = ACHIEVEMENTS_CARD.entryGap;

// A page of rows rows of the tallest entries.
const tallestPage = (rows: number) => new Array<number>(rows).fill(TALLEST);

const ROOM = modalFrameRooms({
  content: { height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 },
  families: CARD_WIDTH,
  family: "large",
}).body;

// The card's frame with rows rows of the tallest entries the least gap apart, or a list body tall,
// as the card frame places a closeable, titled card.
function frame(rows: number, content: Rect = { ...SCREEN, x: 0, y: 0 }, body?: number) {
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
      body: body ?? achievementsListHeight(LEAST, [tallestPage(rows)]),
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

// The tallest list that fits content without the card's body scrolling.
function listRoom(content: Rect = { ...SCREEN, x: 0, y: 0 }): number {
  let room = 0;
  while (!frame(0, content, room + 1).scrolls) {
    room += 1;
  }
  return room;
}

it("sizes each row to its taller entry, filling down each column then across", () => {
  const perPage = achievementsPerPage();
  const rows = perPage / ACHIEVEMENTS_CARD.columns;
  // The first page's second entry and the next page's first entry wrap; the next page is short.
  const heights = Array.from({ length: perPage + 2 }, (_, index) =>
    index === 1 || index === perPage ? TALLEST : SHORT,
  );
  expect(achievementsPageRows({ perPage, rows }, heights)).toEqual([
    [SHORT, TALLEST, ...new Array<number>(rows - 2).fill(SHORT)],
    [TALLEST, SHORT, ...new Array<number>(rows - 2).fill(0)],
  ]);
  expect(achievementsPageRows({ perPage }, heights.slice(0, 3))).toEqual([[SHORT, TALLEST, SHORT]]);
});

it("keeps the form stack's preferred gap between every row where the pages fit", () => {
  const rows = achievementsRows(ACHIEVEMENT_IDS.length);
  // A wrapped description in one row of each page.
  const pages = [
    [TALLEST, SHORT, SHORT],
    [SHORT, SHORT, TALLEST],
  ].map((page) => page.slice(0, rows));
  const gap = achievementsEntryGap(listRoom(), pages);
  expect(gap).toBe(PREFERRED);
  expect(achievementsListProperties({ gap }, pages)).toEqual({
    "--achievements-list-height": TALLEST + (rows - 1) * SHORT + (rows - 1) * PREFERRED,
    "--achievements-row-gap": PREFERRED,
  });
});

it("reduces the one gap uniformly to fit, keeping the least clearance after a wrapped entry", () => {
  const rows = achievementsRows(ACHIEVEMENT_IDS.length);
  const room = listRoom();
  const pages = [tallestPage(rows), [SHORT, ...tallestPage(rows - 1)]];
  const gap = achievementsEntryGap(room, pages);
  expect(gap).toBeLessThan(PREFERRED);
  expect(gap).toBeGreaterThanOrEqual(LEAST);
  // The tallest page fits at the gap and not at the next larger one.
  expect(achievementsListHeight(gap, pages)).toBeLessThanOrEqual(room);
  expect(achievementsListHeight(gap + 1, pages)).toBeGreaterThan(room);
  // No room at all keeps the least gap, and the body scrolls.
  expect(achievementsEntryGap(0, pages)).toBe(LEAST);
});

it("holds the list to the room where its tallest page overflows at the least gap", () => {
  const pages = [tallestPage(3), [SHORT, SHORT, SHORT]];
  const room = achievementsListHeight(LEAST, pages) - 1;
  const gap = achievementsEntryGap(room, pages);
  expect({ gap, ...achievementsListProperties({ gap, room }, pages) }).toEqual({
    "--achievements-list-height": room,
    "--achievements-row-gap": LEAST,
    gap: LEAST,
  });
});

it("starts a card at the least gap and its rows of the tallest entries", () => {
  const rows = achievementsRows(ACHIEVEMENT_IDS.length);
  expect(achievementsCardProperties(ACHIEVEMENT_IDS.length)).toMatchObject({
    "--achievements-list-height": rows * TALLEST + (rows - 1) * LEAST,
    "--achievements-row-gap": LEAST,
    "--achievements-rows": rows,
  });
});

it("keeps a short card's rows to its entries", () => {
  expect(achievementsRows(1)).toBe(1);
});

// On the notched landscape view, the safe area leaves room for three rows the least gap apart when
// at most two of them hold a wrapped description; a page of three such rows scrolls its body.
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
  const room = listRoom(content);
  expect(achievementsListHeight(LEAST, [[TALLEST, TALLEST, SHORT]])).toBeLessThanOrEqual(room);
  const placed = frame(3, content, room);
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
