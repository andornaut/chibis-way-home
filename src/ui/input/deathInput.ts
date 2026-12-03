import { focusKeyAction, stepFocus } from "../focus/index.ts";

export type DeathAction = "home" | "retry";
// In screen order, left to right: the keyboard's focus order.
export const DEATH_ACTIONS: readonly DeathAction[] = ["home", "retry"];

// Retry is the safe default. Back, Escape and P cannot dismiss this required card.
export function deathKeyAction(
  focus: DeathAction | undefined,
  event: Pick<KeyboardEvent, "key" | "repeat" | "shiftKey">,
): { readonly focus: DeathAction | undefined; readonly action: DeathAction | undefined } {
  const action = focusKeyAction(event.key, event.shiftKey, event.repeat);
  if (action === "next" || action === "previous") {
    return { action: undefined, focus: stepFocus(DEATH_ACTIONS, focus, action) };
  }
  return { action: action === "press" ? (focus ?? "retry") : undefined, focus };
}
