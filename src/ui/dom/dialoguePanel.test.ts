// @vitest-environment happy-dom
import { expect, it } from "vitest";

import { SPEAKERS } from "../../data/dialogues.ts";
import { TEXT } from "../../data/text.ts";
import {
  createDialogueView,
  createStatusPanel,
  dialogueParagraphs,
  showConversationParagraph,
  showPanelParagraph,
} from "../index.ts";

const speakerParagraph = (speaker: string) =>
  dialogueParagraphs(SPEAKERS, TEXT, {
    lines: [{ line: Object.keys(TEXT.lines)[0]!, speaker }],
  })[0]!;

it("shows each speaker's paragraph at their side, their name in their colour as the heading", () => {
  const view = createDialogueView(document, false, "dialogue", TEXT.dialogue);
  const { lead, speaker } = view.panel;
  for (const key of Object.keys(SPEAKERS)) {
    const paragraph = speakerParagraph(key);
    showConversationParagraph(view, paragraph);
    expect(
      {
        colour: speaker.dataset.colour,
        heading: [speaker.getAttribute("role"), speaker.getAttribute("aria-level")],
        line: view.line.textContent,
        name: speaker.textContent,
        side: lead.dataset.uiDialogueSide,
        tab: speaker.classList.contains("dialogue-name-tab"),
      },
      key,
    ).toEqual({
      colour: SPEAKERS[key]!.colour,
      heading: ["heading", "2"],
      line: paragraph.text,
      name: TEXT.dialogue.speakers[key],
      side: SPEAKERS[key]!.side === "left" ? "start" : "end",
      tab: true,
    });
  }
  expect({
    label: view.dialog.getAttribute("aria-label"),
    live: view.panel.words.getAttribute("aria-live"),
    portrait: [view.portrait.alt, view.panel.portrait.contains(view.portrait)],
    role: view.dialog.getAttribute("role"),
    words: view.panel.words.contains(view.line),
  }).toEqual({
    label: TEXT.dialogue.label,
    live: "polite",
    portrait: ["", true],
    role: "dialog",
    words: true,
  });
});

it("shows a heading in place of a name tab, in a polite status region", () => {
  const { panel, root } = createStatusPanel(document, "notice");
  showPanelParagraph(panel, { heading: "Unlocked", name: null, side: "left", text: "Words" });
  expect({
    heading: [panel.heading.hidden, panel.heading.textContent],
    line: panel.line.textContent,
    side: panel.element.dataset.uiDialogueSide,
    status: root.querySelector("[role=status]")?.contains(panel.element),
    tab: panel.tab.hidden,
  }).toEqual({
    heading: [false, "Unlocked"],
    line: "Words",
    side: "start",
    status: true,
    tab: true,
  });
});
