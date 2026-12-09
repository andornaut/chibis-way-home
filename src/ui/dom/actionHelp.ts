import { TOUCH_RING_FRAME } from "@andornaut/game-kit/runtime/ui/touchChrome";
import {
  type LayoutValues,
  writeLayoutProperties,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutProperties";

import type { ControlAction } from "../../data/types/index.ts";
import { actionHelpParts } from "../chrome/actionHelp.ts";
import { helpChromeLayers } from "../chrome/helpChrome.ts";
import { ACTION_HELP } from "../layout/index.ts";
import { createPaletteSvg } from "./chrome.ts";

// Text with inline control illustrations in the HTML UI (actionHelp.css): each {move}, {use} or
// {jump} token becomes the action's label in the action weight, then its help illustration, the
// live control's geometry with an opaque face, as inline SVG one body line high with its bottom on
// the line's baseline. The label and its illustration wrap as one.

// The layout properties actionHelp.css reads, in base px.
export const ACTION_HELP_PROPERTIES: LayoutValues = { "--action-help-gap": ACTION_HELP.gap };

export interface ActionHelpWords {
  // Each action's label, shown before its illustration.
  readonly actions: Readonly<Record<ControlAction, string>>;
  // Each illustration's accessible name.
  readonly icons: Readonly<Record<ControlAction, string>>;
}

// One action's illustration, in colours (0xrrggbb), named name, or, for an undefined name,
// decorative and hidden from assistive technology.
export function createActionIcon(
  document: Document,
  colours: Parameters<typeof helpChromeLayers>[0],
  name: string | undefined,
  action: ControlAction,
): HTMLElement {
  const icon = document.createElement("span");
  icon.className = "ui-action-help-icon";
  icon.dataset.helpAction = action;
  if (name === undefined) {
    icon.setAttribute("aria-hidden", "true");
  } else {
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", name);
  }
  icon.append(
    createPaletteSvg(
      document,
      colours,
      { height: TOUCH_RING_FRAME, width: TOUCH_RING_FRAME },
      helpChromeLayers(colours, action),
    ),
  );
  return icon;
}

// text's runs and actions as nodes for a paragraph: text nodes, and a span holding each action's
// label and illustration.
export function createActionHelp(
  document: Document,
  colours: Parameters<typeof helpChromeLayers>[0],
  words: ActionHelpWords,
  text: string,
): Node[] {
  return actionHelpParts(text).map((part) => {
    if (part.kind === "text") {
      return document.createTextNode(part.text);
    }
    const unit = document.createElement("span");
    unit.className = "ui-action-help-action";
    writeLayoutProperties(ACTION_HELP_PROPERTIES, unit);
    const label = document.createElement("span");
    label.className = "ui-action-help-label";
    label.textContent = words.actions[part.action];
    unit.append(label, createActionIcon(document, colours, words.icons[part.action], part.action));
    return unit;
  });
}

// text's nodes as createActionHelp gives them, with each {skill} token the skill's label in the
// action weight, then its glyph: an image one body line high, decorative beside the label, whose
// source the caller sets. A {skill} token needs a skill label.
export function createSkillActionHelp(
  document: Document,
  colours: Parameters<typeof helpChromeLayers>[0],
  words: ActionHelpWords,
  skill: string | undefined,
  text: string,
): { readonly glyphs: readonly HTMLImageElement[]; readonly nodes: readonly Node[] } {
  const glyphs: HTMLImageElement[] = [];
  const nodes = text.split("{skill}").flatMap((run, index) => {
    const parts = createActionHelp(document, colours, words, run);
    if (index === 0) {
      return parts;
    }
    if (skill === undefined) {
      throw new Error(`No skill for the {skill} token in ${text}`);
    }
    const unit = document.createElement("span");
    unit.className = "ui-action-help-action";
    writeLayoutProperties(ACTION_HELP_PROPERTIES, unit);
    const label = document.createElement("span");
    label.className = "ui-action-help-label";
    label.textContent = skill;
    const glyph = document.createElement("img");
    glyph.className = "ui-action-help-icon ui-action-help-glyph";
    glyph.alt = "";
    glyphs.push(glyph);
    unit.append(label, glyph);
    return [unit, ...parts];
  });
  return { glyphs, nodes };
}
