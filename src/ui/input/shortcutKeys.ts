import type {
  ShortcutEventOptions,
  ShortcutTargetOptions,
} from "@andornaut/game-kit/runtime/input/shortcutKeys";

type ShortcutKeyOptions = ShortcutEventOptions & ShortcutTargetOptions;

// Text entry, a textbox and an open dialog own their keys while they or something in them has
// focus. The contenteditable attribute alone marks editable content.
const OWNED_KEYS = "input,textarea,select,[contenteditable],[role=textbox],dialog[open]";

// The page's P key, read even after an earlier listener handled it.
export const PAGE_SHORTCUT_KEYS = {
  contentEditable: "admit",
  defaultPrevented: "admit",
  rules: [{ selector: OWNED_KEYS }],
} as const satisfies ShortcutKeyOptions;

// Focus navigation, which also leaves a focused slider's keys to the slider.
export const NAVIGATION_SHORTCUT_KEYS = {
  contentEditable: "admit",
  rules: [{ selector: `${OWNED_KEYS},[role=slider]` }],
} as const satisfies ShortcutKeyOptions;
