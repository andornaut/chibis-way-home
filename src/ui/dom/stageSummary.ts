import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";
import { createModalFrame } from "@andornaut/game-kit/runtime/web/ui/dom/modalFrame";
import { setTextRole } from "@andornaut/game-kit/runtime/web/ui/dom/uiTheme";

import { CARD_CONTENT, DEATH_CARD, STAGE_PREVIEW, STAGE_SUMMARY } from "../../data/layout.ts";
import type { DialogueSpeaker } from "../../data/types/index.ts";
import { FONT_METRICS, PAGE_FRAME, type StatsMetricRow, UI_FONT_FACE } from "../layout/index.ts";
import { measuredActions } from "./actions.ts";
import { textButton } from "./card.ts";
import { rendered, watchLayout } from "./refit.ts";
import { createRunStats } from "./runStats.ts";

// The full-page stage summary in the HTML UI (stageSummary.css, after runStats.css), a page on the
// kit's modal frame over a black view: the zone's name as its title, the stage and progress lines,
// the cleared stage's preview, the stage's metrics beside the totals and the antagonist's clear
// statement where there is one in its body, and Continue centred in its footer. The cutscene
// between stages and the departure from a zone show it.

const { body, compactMainHeading } = FONT_METRICS;
// How far a metric's cap height starts below its line box, and its baseline sits above the box's
// bottom: the statistics' line boxes are CARD_CONTENT.lineHeight tall.
const STAT_CAP_TOP = capTop(UI_FONT_FACE, { lineHeight: CARD_CONTENT.lineHeight, size: body.size });
const STAT_BELOW_BASELINE =
  CARD_CONTENT.lineHeight - STAT_CAP_TOP - UI_FONT_FACE.capHeight * body.size;

// The layout properties stageSummary.css reads, in base px, written on the summary's view with
// its rows' gaps (stageSummaryGaps).
export const STAGE_SUMMARY_LAYOUT: LayoutValues = {
  "--summary-preview-height": STAGE_SUMMARY.previewHeight,
  "--summary-preview-width":
    (STAGE_SUMMARY.previewHeight * STAGE_PREVIEW.width) / STAGE_PREVIEW.height,
  "--summary-stats-width": 2 * STAGE_SUMMARY.columnWidth + 2 * CARD_CONTENT.padding,
  "--summary-word-gap": CARD_CONTENT.gap,
};

// How far a line's ink rises above its role's cap height and falls below its baseline, in base px.
export interface LineInk {
  readonly fall: number;
  readonly rise: number;
}

// The ink of text set in the UI font at a type role. The scene supplies it from the loaded font
// (canvasInk), so the layout here stays a function of its words and their ink.
export type InkMeasure = (
  role: { readonly size: number; readonly weight: number },
  text: string,
) => LineInk;

const HEADING_ROLE = { size: compactMainHeading.size, weight: 700 };
const BODY_ROLE = { size: body.size, weight: 400 };

// The title's box trims to its cap height and baseline: its cap height sits the padding below the
// page's top and the body starts at its baseline, so the rows' ink gaps continue from the zone's.
export const STAGE_SUMMARY_TITLE = {
  inkOffset: CARD_CONTENT.padding / 2,
  inset: CARD_CONTENT.padding / 2,
} as const;

// The margins above each row that leave the rule's gaps between the rows' measured ink, each row
// box trimmed to its cap height and baseline: a row gap between the zone, stage and progress lines,
// the preview and the first metrics, and a group gap from the last metrics to the statement.
export function stageSummaryGaps(measure: InkMeasure, words: StageSummaryWords): LayoutValues {
  const row = (index: number) =>
    [words.stats[index], words.totals[index]].flatMap((entry) =>
      entry === undefined ? [] : [measure(BODY_ROLE, entry.label), measure(BODY_ROLE, entry.value)],
    );
  const zone = measure(HEADING_ROLE, words.zone);
  const stage = measure(BODY_ROLE, words.stage);
  const progress = measure(BODY_ROLE, words.progress);
  const first = Math.max(0, ...row(0).map(({ rise }) => rise));
  const last = Math.max(
    0,
    ...row(Math.max(words.stats.length, words.totals.length) - 1).map(({ fall }) => fall),
  );
  const statement =
    words.statement === undefined
      ? 0
      : Math.max(
          measure(BODY_ROLE, `${words.statement.name}:`).rise,
          measure(BODY_ROLE, words.statement.text).rise,
        );
  const { gap, rowGap } = CARD_CONTENT;
  return {
    "--summary-preview-gap": rowGap + progress.fall,
    "--summary-progress-gap": rowGap + stage.fall + progress.rise,
    "--summary-stage-gap": rowGap + zone.fall + stage.rise,
    "--summary-statement-gap": gap - STAT_BELOW_BASELINE + last + statement,
    "--summary-stats-gap": rowGap - STAT_CAP_TOP + first,
  };
}

export interface StageSummaryWords {
  readonly continue: string;
  readonly progress: string;
  readonly stage: string;
  // The current stage's metrics, in the column's order.
  readonly stats: readonly StatsMetricRow[];
  // The antagonist's clear statement: their name in their colour, then what they say.
  readonly statement?: {
    readonly colour: DialogueSpeaker["colour"];
    readonly name: string;
    readonly text: string;
  };
  readonly totals: readonly StatsMetricRow[];
  readonly zone: string;
}

export interface StageSummaryView {
  readonly continue: HTMLButtonElement;
  // The summary page: role dialog, named by the zone's name.
  readonly dialog: HTMLElement;
  // The preview, whose source the caller sets.
  readonly preview: HTMLImageElement;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  readonly statement?: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
}

// The summary for words, its rows spaced by their ink from measure, its dialog identified by id,
// which its parts' ids extend. Continue and the statement line are marked data-continue: a tap on
// either continues.
export function createStageSummary(
  document: Document,
  measure: InkMeasure,
  id: string,
  words: StageSummaryWords,
): StageSummaryView {
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
    const created = document.createElement(tag);
    created.className = className;
    return created;
  };
  const text = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    value: string,
  ) => {
    const created = element(tag, className);
    created.textContent = value;
    return created;
  };
  const root = element("div", "stage-summary-scene");
  const view = element("div", "ui-view stage-summary-view");
  writeLayoutProperties({ ...STAGE_SUMMARY_LAYOUT, ...stageSummaryGaps(measure, words) }, view);
  const page = createModalFrame(document, {
    cardClassName: "stage-summary",
    id,
    title: words.zone,
    titleClassName: "stage-summary-zone",
  });
  setTextRole("summaryZone", page.title);
  const rows = page.content;
  rows.classList.add("stage-summary-body");
  const preview = element("img", "stage-summary-preview");
  preview.alt = "";
  const stats = createRunStats(
    document,
    { columnGap: 0, divider: DEATH_CARD.dividerWidth, sizing: { mode: "equal" } },
    [words.stats, words.totals],
  );
  rows.append(
    text("p", "stage-summary-stage ui-text-body", words.stage),
    text("p", "stage-summary-progress ui-text-body", words.progress),
    preview,
    stats,
  );
  const statement =
    words.statement === undefined
      ? undefined
      : (() => {
          const line = element("p", "stage-summary-statement ui-text-body");
          line.dataset.continue = "";
          const name = text("span", "stage-summary-speaker", `${words.statement.name}:`);
          name.dataset.colour = words.statement.colour;
          // The space between them is read but not drawn: the gap is the said text's margin.
          line.append(
            name,
            text("span", "stage-summary-space", " "),
            text("span", "stage-summary-said", words.statement.text),
          );
          return line;
        })();
  if (statement !== undefined) {
    rows.append(statement);
  }
  const button = textButton(document, words.continue, true);
  button.dataset.continue = "";
  page.footer.element.append(button);
  view.append(page.element);
  root.append(view);
  const stopLayout = watchLayout(() => {
    if (rendered(page.element)) {
      page.layout(PAGE_FRAME, {
        footer: { actions: measuredActions(page.footer, [button]) },
        title: STAGE_SUMMARY_TITLE,
      });
    }
  }, page.card);
  return {
    continue: button,
    dialog: page.card,
    dispose() {
      stopLayout();
      page.dispose();
    },
    preview,
    root,
    ...(statement && { statement }),
  };
}
