import { type ActionsView, createActions } from "./actions.ts";
import { type CardFrame, createCardFrame } from "./cardFrame.ts";
import { textButton } from "./textButton.ts";

// A conversation's required choice in the HTML UI (cardFrame.ts): the prompt, one centred line
// that describes the card, over its answers, stacked to the width of the widest padded label,
// each in art's ui-button. It has no title, close X or default answer: only an answer leaves it.

export interface ChoiceWords {
  // Each answer's id and label, in the order the keyboard's focus moves through them.
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly prompt: string;
}

export interface ChoiceCardView {
  // The answers' group.
  readonly actions: ActionsView;
  // Each answer's button, by its id.
  readonly buttons: ReadonlyMap<string, HTMLButtonElement>;
  // The card itself: role alertdialog, named and described by its prompt.
  readonly dialog: HTMLElement;
  readonly frame: CardFrame;
  // The scene's view, which the UI layer mounts.
  readonly root: HTMLElement;
  // Releases its fits and frames; the scene calls it at shutdown.
  dispose(): void;
}

// The card for words, its dialog identified by id and named and described by its prompt.
export function createChoiceCard(
  document: Document,
  id: string,
  words: ChoiceWords,
): ChoiceCardView {
  // A prompt over stacked answers.
  const frame = createCardFrame(document, {
    alert: true,
    className: "dialogue-choice",
    description: words.prompt,
    id,
    label: words.prompt,
    width: "small",
  });
  const buttons = new Map(
    words.options.map(({ id: answer, label }) => {
      const button = textButton(document, label);
      button.dataset.answer = answer;
      return [answer, button] as const;
    }),
  );
  const actions = createActions(document, [...buttons.values()], {
    className: "ui-card-actions",
    context: { axis: "stack" },
  });
  frame.content.append(actions.element);
  return {
    actions,
    buttons,
    dialog: frame.dialog,
    dispose() {
      actions.dispose();
      frame.dispose();
    },
    frame,
    root: frame.root,
  };
}
