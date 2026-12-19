import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { ACTION_GAPS, arrangeActions } from "@andornaut/game-kit/runtime/ui/actionGroup";
import {
  FORM_ROW_ICON_TEXT_GAP,
  FORM_ROW_SPACING,
  type FormRowLayout,
  formRowPresentation,
} from "@andornaut/game-kit/runtime/ui/formRow";
import { HIT_RULE } from "@andornaut/game-kit/runtime/ui/hitAreas";
import {
  MODAL_FRAME,
  modalFrameRooms,
  placeModalFrame,
} from "@andornaut/game-kit/runtime/ui/modalFrame";
import { Blob, Buffer, Face, Font, shape } from "harfbuzzjs";
import { beforeAll, expect, it } from "vitest";

import { DEV_TEXT } from "../../data/dev.ts";
import { CARD_CONTENT, CARD_WIDTH, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import { FONT_METRICS, UI_FONT_FACE } from "./fontRoles.ts";
import { SETTINGS_LAYOUT, SETTINGS_ROWS, SWITCH_ROWS } from "./settingsCard.ts";

const WORDS = TEXT.settings;
const BODY = FONT_METRICS.body;

// The card frame's geometry for a titled card with a close X (src/ui/dom/cardFrame.ts).
const frame = (family: keyof typeof CARD_WIDTH) =>
  ({
    close: {
      face: {
        height: CARD_CONTENT.closeSize,
        width: CARD_CONTENT.closeSize,
        x: CARD_CONTENT.closeInset,
        y: CARD_CONTENT.closeInset,
      },
    },
    content: { height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 },
    families: CARD_WIDTH,
    family,
    gap: CARD_CONTENT.gap,
    margin: MODAL_FRAME.margin,
    padding: CARD_CONTENT.padding,
  }) as const;
// A text box trimmed to its cap height and baseline, in whole base px.
const trimmed = (size: number) => size * UI_FONT_FACE.capHeight;
const parts = (body: number) => ({
  body: Math.ceil(body - 1e-6),
  bodyOutset: 0,
  footer: TEXT_BUTTON.height,
  title: {
    height: Math.ceil(trimmed(FONT_METRICS.mainHeading.size)),
    inkOffset: CARD_CONTENT.frameBorder / 2 + 1,
    inset: CARD_CONTENT.padding - CARD_CONTENT.frameBorder / 2,
  },
});
// The tallest card that shows without scrolling.
const LIMIT = SCREEN.height - 2 * MODAL_FRAME.margin;

// The served Regular face sets switch text. Labeled action faces use Bold.
interface FontMetrics {
  readonly font: Font;
  readonly unitsPerEm: number;
}

let regular: FontMetrics;
let bold: FontMetrics;
beforeAll(async () => {
  const decompress = createRequire(import.meta.url)("wawoff2/decompress.js") as (
    font: Uint8Array,
  ) => Promise<Uint8Array>;
  const readFace = async (style: "Regular" | "Bold"): Promise<FontMetrics> => {
    const font = await decompress(
      new Uint8Array(readFileSync(`public/art/fonts/chibi-sans/ChibiSans-${style}.woff2`)),
    );
    const face = new Face(new Blob(new Uint8Array(font)));
    return { font: new Font(face), unitsPerEm: face.upem };
  };
  [regular, bold] = await Promise.all([readFace("Regular"), readFace("Bold")]);
});

// A line's advance in base px at the body size.
function advance(text: string, { font, unitsPerEm } = regular): number {
  const buffer = new Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  shape(font, buffer);
  const units = buffer.getGlyphPositions().reduce((sum, glyph) => sum + glyph.xAdvance, 0);
  return (units * BODY.size) / unitsPerEm;
}

// The lines text wraps to within width, breaking at spaces.
function lines(text: string, width: number): number {
  let count = 1;
  let line = "";
  for (const word of text.split(" ")) {
    const next = line === "" ? word : `${line} ${word}`;
    if (line !== "" && advance(next) > width) {
      count += 1;
      line = word;
    } else {
      line = next;
    }
  }
  return count;
}

// A placed row's label column: the value track is the switch's width.
function rowTextWidth(layout: FormRowLayout, width: number): number {
  const icon =
    layout.icon === undefined ? 0 : layout.icon.slot + (layout.iconTextGap ?? layout.columnGap);
  return width - icon - layout.columnGap - layout.switch!.width;
}

// A switch row fits its text block and value stack within its minimum height where possible.
function rowHeight(layout: FormRowLayout, width: number, label: string, note?: string): number {
  const text = rowTextWidth(layout, width);
  const count = lines(label, text) + (note === undefined ? 0 : lines(note, text));
  const noteGap = note === undefined ? 0 : FORM_ROW_SPACING.pairGap;
  const valueHeight = layout.switch!.height + FORM_ROW_SPACING.pairGap + BODY.lineHeight;
  return Math.max(layout.height, count * BODY.lineHeight + noteGap, valueHeight);
}

const stacked = (heights: readonly number[]) =>
  heights.reduce((sum, height) => sum + height, 0) + (heights.length - 1) * FORM_ROW_SPACING.rowGap;

it("top-aligns Settings labels and icons while keeping state words centred under switches", () => {
  const { attributes, properties } = formRowPresentation(SETTINGS_ROWS);
  expect(properties["--ui-form-rows-gap"]).toBe(ACTION_GAPS.standard.stack);
  expect(properties["--ui-form-row-height"]).toBe(HIT_RULE.minTarget);
  expect(properties["--ui-form-icon-slot"]).toBe(BODY.lineHeight);
  expect(properties["--ui-form-icon-text-gap"]).toBe(FORM_ROW_ICON_TEXT_GAP);
  expect(properties["--ui-form-row-column-gap"]).toBe(CARD_CONTENT.gap);
  expect(properties["--ui-form-value-gap"]).toBe(CARD_CONTENT.rowGap + 2);
  expect(properties["--ui-form-value-track"]).toBeUndefined();
  expect([attributes["data-ui-form-align"], attributes["data-ui-form-state"]]).toEqual([
    "start",
    "center",
  ]);
  const cheats = formRowPresentation(SWITCH_ROWS);
  expect(cheats.attributes["data-ui-form-align"]).toBe("center");
  expect(cheats.attributes["data-ui-form-icons"]).toBe("none");
  expect(cheats.properties["--ui-form-icon-text-gap"]).toBeUndefined();
  expect(cheats.properties["--ui-form-value-gap"]).toBe(CARD_CONTENT.rowGap);
});

it("fits Settings with Install even when the full painted gap is reserved between row boxes", () => {
  const context = frame("large");
  const column = (modalFrameRooms(context).body - ACTION_GAPS.standard.row) / 2;
  const fpsHeight = rowHeight(SETTINGS_ROWS, column, WORDS.fps, WORDS.descriptions.fps);
  expect(fpsHeight).toBe(rowHeight(SETTINGS_ROWS, column, WORDS.fps));
  expect(lines(WORDS.actionButtons, rowTextWidth(SETTINGS_ROWS, column))).toBe(1);
  expect(lines(WORDS.descriptions.reducedMotion, rowTextWidth(SETTINGS_ROWS, column))).toBe(2);
  const left = stacked([
    rowHeight(SETTINGS_ROWS, column, WORDS.moveControls, WORDS.descriptions.moveControls),
    rowHeight(SETTINGS_ROWS, column, WORDS.actionButtons, WORDS.descriptions.actionButtons),
  ]);
  const right = stacked([
    fpsHeight,
    rowHeight(SETTINGS_ROWS, column, WORDS.reducedMotion, WORDS.descriptions.reducedMotion),
  ]);
  const metadata = BODY.lineHeight + CARD_CONTENT.gap / 2;
  const clearance = SETTINGS_LAYOUT["--settings-footer-clearance"];
  const body = Math.max(left, right) + CARD_CONTENT.gap + metadata + clearance;
  const placed = placeModalFrame(context, parts(body));
  expect(placed.scrolls).toBe(false);
  expect(placed.card.height).toBeLessThanOrEqual(LIMIT);
});

it("keeps the projected Settings footer press area below the diagnostics action", () => {
  const edge = (value: number) => Math.round((value * 640) / SCREEN.width);
  const project = { x: edge, y: edge };
  // The narrow Settings capture's metadata ends at the bottom of the body before clearance.
  const body = 158;
  const clearance = SETTINGS_LAYOUT["--settings-footer-clearance"];
  const context = frame("large");
  const units = placeModalFrame(context, parts(body + clearance));
  const footer = units.footer!;
  const back = arrangeActions(
    { origin: { x: footer.x, y: footer.y }, project, width: footer.width },
    [{ key: "back", role: "primary", size: { height: TEXT_BUTTON.height, width: 72 } }],
  ).actions[0]!;
  expect(back.hidden).toBe(false);
  if (!back.hidden) {
    const diagnosticsBottom = edge(units.body.y + body);
    expect(back.press.y).toBeGreaterThanOrEqual(diagnosticsBottom);
  }
});

it("stacks both Cheats unlock buttons at one centred width in the small card", () => {
  const context = frame("small");
  const width = modalFrameRooms(context).body;
  const face = (label: string) => ({
    height: TEXT_BUTTON.height,
    width: Math.ceil(advance(label, bold) + 2 * TEXT_BUTTON.inset),
  });
  const powerUps = face(DEV_TEXT.unlockAllPowerUps);
  const zones = face(DEV_TEXT.unlockAllZones);
  const unlocks = arrangeActions({ axis: "stack", width }, [
    { key: "unlockAllPowerUps", role: "secondary", size: powerUps },
    { key: "unlockAllZones", role: "secondary", size: zones },
  ]);
  const shared = { height: TEXT_BUTTON.height, width: Math.max(powerUps.width, zones.width) };
  const x = Math.floor((width - shared.width) / 2);
  expect(x).toBeGreaterThanOrEqual(0);
  const faces = unlocks.actions.flatMap((action) => (action.hidden ? [] : [action.face]));
  expect(faces).toEqual([
    { ...shared, x, y: 0 },
    { ...shared, x, y: TEXT_BUTTON.height + ACTION_GAPS.standard.stack },
  ]);
  const backFace = face(TEXT.achievements.back);
  const footer = arrangeActions({ variant: "footer", width }, [
    { key: "back", role: "primary", size: backFace },
  ]);
  const back = footer.actions[0]!;
  expect(back.hidden ? undefined : back.face.x).toBe(Math.floor((width - backFace.width) / 2));
  // The switch row's label and note each keep one line beside the switch at full size.
  const text = rowTextWidth(SWITCH_ROWS, width);
  expect(lines(DEV_TEXT.invulnerable, text)).toBe(1);
  expect(lines(DEV_TEXT.invulnerableNote, text)).toBe(1);
  const row = rowHeight(SWITCH_ROWS, width, DEV_TEXT.invulnerable, DEV_TEXT.invulnerableNote);
  // The feedback line, one line at the small width, shows below the row after an unlock.
  expect(lines(DEV_TEXT.results.unlockAllPowerUps, width)).toBe(1);
  const body = unlocks.group.height + CARD_CONTENT.gap + row;
  for (const extra of [0, CARD_CONTENT.gap + BODY.lineHeight]) {
    const placed = placeModalFrame(context, parts(body + extra));
    expect(placed.scrolls).toBe(false);
    expect(placed.card.height).toBeLessThanOrEqual(LIMIT);
  }
});
