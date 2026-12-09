import {
  type ShortcutEventOptions,
  type ShortcutTargetOptions,
  TEXT_ENTRY_RULES,
} from "@andornaut/game-kit/runtime/input/shortcutKeys";

type ShortcutKeyOptions = ShortcutEventOptions & ShortcutTargetOptions;

// Text entry (the kit's rules), a textbox and an open dialog own their keys while they or
// something in them has focus.
const OWNED_KEYS = "[role=textbox],dialog[open]";

// The gameplay keys held in play: text entry and buttons, native or by role, own their keys, so a
// button that takes the focus releases the keys held before it.
export const GAMEPLAY_SHORTCUT_KEYS = {
  activators: "reject",
  keyCode229: "admit",
} as const satisfies ShortcutKeyOptions;

// The page's P key, read even after an earlier listener handled it.
export const PAGE_SHORTCUT_KEYS = {
  contentEditable: "admit",
  defaultPrevented: "admit",
  rules: [...TEXT_ENTRY_RULES, { selector: OWNED_KEYS }],
} as const satisfies ShortcutKeyOptions;

// Focus navigation, which also leaves a focused slider's keys to the slider.
export const NAVIGATION_SHORTCUT_KEYS = {
  contentEditable: "admit",
  rules: [...TEXT_ENTRY_RULES, { selector: `${OWNED_KEYS},[role=slider]` }],
} as const satisfies ShortcutKeyOptions;
