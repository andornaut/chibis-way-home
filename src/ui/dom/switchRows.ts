import { wrapWords } from "@andornaut/game-kit/runtime/lines";
import {
  FORM_ROW_MIN_TARGET_CSS_PX,
  FORM_ROW_SPACING,
  type FormRowLayout,
  formRowsGeometry,
} from "@andornaut/game-kit/runtime/ui/formRow";
import type { FormRowsView, FormRowView } from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { readUnit } from "@andornaut/game-kit/runtime/web/ui/dom/viewUnits";

import { UI_FONT_FAMILY } from "../chrome/uiFonts.ts";
import { TEXT_ROLE_STYLES, UI_FONT_FACE } from "../layout/index.ts";
import type { CardFrame } from "./cardFrame.ts";
import { registerLayout, rendered } from "./layout.ts";

interface SwitchList {
  readonly layout: FormRowLayout;
  readonly list: FormRowsView;
  readonly rows: readonly FormRowView[];
  readonly stateWords: readonly string[];
}

const { lineHeight, size, weight } = TEXT_ROLE_STYLES.body;
const { ascent, descent } = UI_FONT_FACE;
const BASELINE = (lineHeight + (ascent - descent) * size) / 2;
const MEASURE_SCALE = 16;

// These rows share the game's Regular label, supporting and state text roles.
function measureText(canvas: CanvasRenderingContext2D, text: string, width: number) {
  const advance = (line: string) => canvas.measureText(line).width / MEASURE_SCALE;
  const lines = wrapWords(advance, width, text);
  const ink = lines.map((line, index) => {
    const measured = canvas.measureText(line);
    const baseline = BASELINE + index * lineHeight;
    return {
      bottom: baseline + measured.actualBoundingBoxDescent / MEASURE_SCALE,
      top: baseline - measured.actualBoundingBoxAscent / MEASURE_SCALE,
    };
  });
  return {
    bottom: Math.max(0, ...ink.map((line) => line.bottom)),
    first: ink[0],
    height: lines.length * lineHeight,
    top: ink.length === 0 ? 0 : Math.min(...ink.map((line) => line.top)),
  };
}

function measureList(canvas: CanvasRenderingContext2D, unit: number, group: SwitchList) {
  const { layout, list, rows, stateWords } = group;
  const window = list.element.ownerDocument.defaultView!;
  const width = Math.floor(Number.parseFloat(window.getComputedStyle(list.element).width) / unit);
  const target = Math.ceil(FORM_ROW_MIN_TARGET_CSS_PX / unit);
  if (!Number.isFinite(width) || width < target) {
    return undefined;
  }
  const track = Math.ceil(
    Math.max(
      layout.switch!.width,
      ...stateWords.map((word) => canvas.measureText(word).width / MEASURE_SCALE),
    ),
  );
  const measuredLayout: FormRowLayout = {
    ...layout,
    align: "center",
    spacing: FORM_ROW_SPACING,
    value: { ...layout.value, track },
  };
  const projectEdge = (coordinate: number) => Math.round(coordinate * unit);
  const context = { project: { x: projectEdge, y: projectEdge }, width };
  const nominal = formRowsGeometry(measuredLayout, { ...context, rows: [{ switch: true }] });
  const across = nominal.rows[0]!.label.width / unit;
  if (across <= 0) {
    return undefined;
  }
  const pairGap = FORM_ROW_SPACING.pairGap;
  const measured = rows
    .filter(({ element }) => !element.hidden)
    .map((row) => {
      const label = measureText(canvas, row.label.textContent ?? "", across);
      const note = measureText(canvas, row.note.hidden ? "" : (row.note.textContent ?? ""), across);
      const state = measureText(canvas, row.state.textContent ?? "", track);
      const noteInset = note.first === undefined ? 0 : label.height - label.bottom + note.top;
      const noteTop = label.height + pairGap - noteInset;
      const textHeight = note.first === undefined ? label.height : noteTop + note.height;
      const switchHeight = layout.switch!.height;
      const stateTop = switchHeight + pairGap - state.top;
      const valueHeight = stateTop + state.height;
      const iconSlot = layout.icon?.slot ?? 0;
      const icon = row.element.querySelector<HTMLElement>(".ui-form-row-icon > *");
      const iconHeight = icon === null ? 0 : Math.max(iconSlot, icon.offsetHeight / unit);
      const firstLine = label.first;
      const iconTop =
        firstLine === undefined
          ? 0
          : Math.max(0, (firstLine.top + firstLine.bottom - iconSlot) / 2);
      const height = Math.ceil(
        Math.max(target, layout.height, textHeight, valueHeight, iconTop + iconHeight),
      );
      const textTop = layout.align === "start" ? 0 : (height - textHeight) / 2;
      const valueTop = (height - valueHeight) / 2;
      const top = Math.min(textTop + label.top, valueTop, icon === null ? Infinity : iconTop);
      const textBottom = note.first === undefined ? label.bottom : noteTop + note.bottom;
      const bottom = Math.max(
        textTop + textBottom,
        valueTop + stateTop + state.bottom,
        iconTop + iconHeight,
      );
      return {
        iconTop: icon === null ? undefined : iconTop,
        noteInset,
        placement: {
          element: row.element,
          height,
          painted: { bottom: Math.ceil(bottom), top: Math.floor(top) },
          valueHeight,
        },
        row,
        stateInset: state.top,
      };
    });
  // Compaction may use the clear room around paint, but keeps the hit boxes disjoint.
  const minimumGap = measured.reduce((gap, { placement }, index) => {
    const next = measured[index + 1]?.placement;
    return next === undefined
      ? gap
      : Math.max(gap, placement.height - placement.painted.bottom + next.painted.top);
  }, 0);
  return {
    minimumGap,
    place(rowGap: number) {
      list.setLayout({ ...measuredLayout, spacing: { ...FORM_ROW_SPACING, rowGap } });
      const { units } = list.place(
        context,
        measured.map(({ placement }) => placement),
      );
      measured.forEach(({ iconTop, noteInset, row, stateInset }, index) => {
        const y = units.rows[index]!.label.y;
        const compensation = projectEdge(y + pairGap) - projectEdge(y) - pairGap * unit;
        row.setInkSpacing({
          controlStateInsetPx: stateInset * unit + compensation,
          ...(iconTop === undefined ? {} : { iconTopPx: iconTop * unit }),
          labelNoteInsetPx: noteInset * unit + compensation,
        });
      });
    },
  };
}

// The scene layer reruns registered layouts after mounting, refitting, font load and state text
// changes. The Kit places these same buttons in place, so focus and bindings never move.
export function registerSwitchRows(frame: CardFrame, groups: readonly SwitchList[]): void {
  const document = frame.dialog.ownerDocument;
  let canvas: CanvasRenderingContext2D | null | undefined;
  registerLayout(() => {
    if (!rendered(frame.content)) {
      return;
    }
    if (canvas === undefined) {
      canvas = document.createElement("canvas").getContext("2d");
    }
    if (canvas === null) {
      return;
    }
    canvas.font = `${weight} ${size * MEASURE_SCALE}px "${UI_FONT_FAMILY}"`;
    const unit = readUnit(frame.content);
    const lists = groups.map((group) => measureList(canvas!, unit, group));
    if (lists.some((list) => list === undefined)) {
      return;
    }
    const measured = lists.flatMap((list) => list ?? []);
    const preferred = FORM_ROW_SPACING.rowGap;
    measured.forEach((list) => list.place(preferred));
    if (frame.layout()?.scrolls !== true) {
      return;
    }
    const body = frame.frame.body;
    const overflow = Math.ceil((body.scrollHeight - body.clientHeight) / unit);
    const minimum = Math.max(0, ...measured.map((list) => list.minimumGap));
    const compact = Math.max(minimum, preferred - overflow);
    if (compact < preferred) {
      measured.forEach((list) => list.place(compact));
      frame.layout();
    }
  }, frame.content);
}
