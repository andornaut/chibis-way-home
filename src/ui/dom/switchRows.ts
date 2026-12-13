import {
  fitFormRowGap,
  FORM_ROW_MIN_TARGET_CSS_PX,
  FORM_ROW_SPACING,
  type FormRowLayout,
} from "@andornaut/game-kit/runtime/ui/formRow";
import {
  createSwitchGlyph,
  FORM_ROW_ICON_CLASS,
  FORM_ROW_TEXT_CLASS,
  type FormRowsView,
  type FormRowView,
  type PlacedFormRowEntry,
} from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import {
  balanceFormRowLeading,
  type FormRowInkContext,
  measureFormRowPaint,
} from "@andornaut/game-kit/runtime/web/ui/dom/formRowInk";
import { readUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";
import {
  type FrameAxes,
  frameBox,
  readFrameAxes,
} from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import { createGameFormRow } from "../binding/index.ts";
import { UI_FONT_FACE } from "../layout/index.ts";
import type { CardFrame } from "./cardFrame.ts";
import { rendered, watchLayout } from "./refit.ts";

interface SwitchList {
  readonly layout: FormRowLayout;
  readonly list: FormRowsView;
  readonly rows: readonly FormRowView[];
  // Every state word the list's rows can show.
  readonly states: readonly string[];
}

// The value column's width in base px: the switch's, or the widest state word's in the state's
// computed font where that is wider, so each word, centred under its switch, stays inside its
// row's box and so inside the row's focus ring.
function valueTrack(ink: FormRowInkContext, group: SwitchList): number {
  const { measure, unit } = ink;
  const switchWidth = group.layout.switch!.width;
  const state = group.rows[0]?.state;
  if (state === undefined) {
    return switchWidth;
  }
  measure.font = state.ownerDocument.defaultView!.getComputedStyle(state).font;
  const widths = group.states
    .map((word) => measure.measureText(word).width / unit)
    .filter((width) => Number.isFinite(width));
  return Math.max(switchWidth, ...widths.map((width) => Math.ceil(width - 1e-6)));
}

// Places a list's shown rows at the preferred row gap from their rendered boxes and computed
// fonts: first at the layout's height so their text wraps at its placed width, then each at its
// parts' height with its ink spacing and value stack, then with its painted bounds. A
// start-aligned list centres each value stack on its row.
function placeList(axes: FrameAxes, ink: FormRowInkContext, group: SwitchList) {
  const { layout, list } = group;
  const { unit } = ink;
  const window = list.element.ownerDocument.defaultView!;
  const width = Math.floor(Number.parseFloat(window.getComputedStyle(list.element).width) / unit);
  const target = Math.ceil(FORM_ROW_MIN_TARGET_CSS_PX / unit);
  if (!Number.isFinite(width) || width < target) {
    return undefined;
  }
  const projectEdge = (coordinate: number) => Math.round(coordinate * unit);
  const context = { project: { x: projectEdge, y: projectEdge }, width };
  const track = valueTrack(ink, group);
  const placedLayout = (rowGap: number): FormRowLayout => ({
    ...layout,
    spacing: { ...FORM_ROW_SPACING, rowGap },
    value: { ...layout.value, track },
  });
  const rows = group.rows.filter(({ element }) => !element.hidden);
  const place = (entries: readonly PlacedFormRowEntry[]) => {
    list.setLayout(placedLayout(FORM_ROW_SPACING.rowGap));
    return list.place(context, entries);
  };
  place(rows.map(({ element }) => ({ element })));
  const spacing = rows.map((row) => {
    const { ink: pairInsets } = measureFormRowPaint(ink, row);
    row.setInkSpacing(pairInsets);
    return pairInsets;
  });
  const boxHeight = (element: Element | null) =>
    element === null ? 0 : frameBox(axes, element).height / unit;
  const sized = rows.map((row) => {
    const { valueHeight = 0 } = measureFormRowPaint(ink, row);
    const parts = [FORM_ROW_ICON_CLASS, FORM_ROW_TEXT_CLASS].map((name) =>
      boxHeight(row.element.querySelector(`:scope > .${name}`)),
    );
    const height = Math.ceil(Math.max(target, layout.height, valueHeight, ...parts) - 1e-6);
    return {
      element: row.element,
      height,
      valueHeight,
      ...(layout.align === "start"
        ? { valueOffset: Math.max(0, Math.round((height - valueHeight) / 2)) }
        : {}),
    };
  });
  place(sized);
  // The paint is measured against the row's projected box, which rounding can make a unit taller
  // than its height.
  const entries = rows.map((row, index) => {
    const entry = sized[index]!;
    const { bottom, top } = measureFormRowPaint(ink, row).painted;
    const within = (edge: number) => Math.min(entry.height, edge);
    return { ...entry, painted: { bottom: within(bottom), top: within(top) } };
  });
  const { units } = place(entries);
  return {
    balanceLeading(rowGap: number) {
      const result = balanceFormRowLeading(ink, rowGap, rows);
      rows.forEach((row, index) => {
        const { leadingOffsetPx } = result.paints[index]!.ink;
        row.setInkSpacing({
          ...spacing[index],
          ...(leadingOffsetPx === undefined ? {} : { leadingOffsetPx }),
        });
      });
    },
    extent: units.list.height,
    rows: entries,
    setGap(rowGap: number) {
      list.setLayout(placedLayout(rowGap));
    },
  };
}

// A row's opaque face covers the card when pressed. For a clear row, the settings-card
// nine-slice has the same solid centre colour as the skin's theme fill.
function switchStatusBackdrop(frame: CardFrame, row: HTMLElement | undefined): string | undefined {
  const window = row?.ownerDocument.defaultView;
  if (!row || !window) {
    return undefined;
  }
  const face = window.getComputedStyle(row).backgroundColor;
  return face === "rgba(0, 0, 0, 0)" || face === "transparent"
    ? window.getComputedStyle(frame.frame.skin).backgroundColor
    : face;
}

export function createSwitchRow(
  document: Document,
  frame: CardFrame,
  options: Parameters<typeof createGameFormRow>[1],
): FormRowView {
  const mounted: { element?: HTMLElement } = {};
  const view = createGameFormRow(document, {
    ...options,
    switch: true,
    switchGlyph: createSwitchGlyph(document),
    switchStatusCanvas: { backdrop: () => switchStatusBackdrop(frame, mounted.element) },
  });
  mounted.element = view.element;
  return view;
}

// Places the lists now and on each of the kit's refits of the card's content (watchLayout), such
// as after mounting, a font load or a state text change, until the returned removal. The Kit
// places these same buttons in place, so focus and bindings never move. Where the card's body
// scrolls, every list takes the one row gap that fits it (fitFormRowGap).
export function watchSwitchRows(frame: CardFrame, groups: readonly SwitchList[]): () => void {
  const document = frame.dialog.ownerDocument;
  let canvas: CanvasRenderingContext2D | null | undefined;
  return watchLayout(() => {
    if (!rendered(frame.content)) {
      return;
    }
    if (canvas === undefined) {
      canvas = document.createElement("canvas").getContext("2d");
    }
    if (canvas === null) {
      return;
    }
    const unit = readUnit(frame.content);
    const ink = { fontFace: UI_FONT_FACE, measure: canvas, unit };
    const axes = readFrameAxes(document);
    const lists = groups.map((group) => placeList(axes, ink, group));
    if (lists.some((list) => list === undefined)) {
      return;
    }
    const placed = lists.flatMap((list) => list ?? []);
    let rowGap: number = FORM_ROW_SPACING.rowGap;
    if (frame.layout()?.scrolls === true) {
      const body = frame.frame.body;
      const overflow = Math.ceil((body.scrollHeight - body.clientHeight) / unit);
      const room = Math.max(0, ...placed.map(({ extent }) => extent)) - overflow;
      rowGap = fitFormRowGap(
        { room: Math.max(0, room) },
        placed.map(({ rows }) => rows),
      );
      if (rowGap < FORM_ROW_SPACING.rowGap) {
        placed.forEach((list) => list.setGap(rowGap));
        frame.layout();
      }
    }
    placed.forEach((list) => list.balanceLeading(rowGap));
    groups.forEach(({ rows }) => rows.forEach((row) => row.refreshSwitchStatusCanvas?.()));
  }, frame.content);
}
