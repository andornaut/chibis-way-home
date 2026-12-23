import type {
  DialogueChoice,
  DialoguePlan,
  DialogueSpeaker,
  GameText,
} from "../../data/types/index.ts";

export interface DialogueParagraph {
  readonly colour: DialogueSpeaker["colour"];
  readonly name: string;
  readonly portrait: string | null;
  readonly side: DialogueSpeaker["side"];
  readonly text: string;
}

// Resolve one linear conversation before showing it, so missing words or speakers fail together.
export function dialogueParagraphs(
  speakers: Readonly<Record<string, DialogueSpeaker>>,
  text: Pick<GameText, "dialogue" | "lines">,
  plan: DialoguePlan,
): readonly DialogueParagraph[] {
  if (plan.lines.length === 0) {
    throw new Error("A dialogue needs at least one paragraph");
  }
  return plan.lines.map(({ line, speaker }) => {
    const who = speakers[speaker];
    const name = text.dialogue.speakers[speaker];
    const paragraph = text.lines[line];
    if (!who || !name?.trim() || !paragraph?.trim()) {
      throw new Error(`Incomplete dialogue paragraph ${line} by ${speaker}`);
    }
    return { ...who, name, text: paragraph };
  });
}

export type DialogueControl = "continue" | "previous" | "skip";
export type DialogueAction = "advance" | "nextFocus" | "previous" | "previousFocus" | "skip";

export interface ResolvedDialogueChoice {
  readonly options: readonly { readonly id: string; readonly label: string }[];
  readonly prompt: string;
}

// A terminal choice has two or three explicit answers, with no default or implicit effects.
export function dialogueChoice(
  lines: Readonly<Record<string, string>>,
  choice: DialogueChoice,
): ResolvedDialogueChoice {
  const prompt = lines[choice.prompt];
  const ids = choice.options.map(({ id }) => id);
  if (
    !prompt?.trim() ||
    choice.options.length < 2 ||
    choice.options.length > 3 ||
    ids.some((id) => !id.trim()) ||
    new Set(ids).size !== ids.length
  ) {
    throw new Error(`Invalid terminal dialogue choice ${choice.prompt}`);
  }
  return {
    options: choice.options.map(({ id, label }) => {
      const words = lines[label];
      if (!words?.trim()) {
        throw new Error(`Missing dialogue choice label ${label}`);
      }
      return { id, label: words };
    }),
    prompt,
  };
}

// Every paragraph has one Next action. The immediate next page must also have Next for Skip.
export function dialogueSkipAvailable(paragraphCount: number, index: number): boolean {
  return index >= 0 && index + 1 < paragraphCount;
}

// Eligible Skip and the last Next reach the same terminal state. A required choice is displayed,
// never converted into an answer or a completed conversation.
export function dialogueProgress(
  choice: DialogueChoice | undefined,
  paragraphCount: number,
  index: number,
  action: "advance" | "previous" | "skip",
):
  | { readonly kind: "paragraph"; readonly index: number }
  | { readonly kind: "choice"; readonly choice: DialogueChoice }
  | { readonly kind: "complete" } {
  if (action === "previous") {
    return { index: Math.max(0, index - 1), kind: "paragraph" };
  }
  if (action === "skip" && !dialogueSkipAvailable(paragraphCount, index)) {
    return { index, kind: "paragraph" };
  }
  if (action === "advance" && index + 1 < paragraphCount) {
    return { index: index + 1, kind: "paragraph" };
  }
  return choice === undefined ? { kind: "complete" } : { choice, kind: "choice" };
}
