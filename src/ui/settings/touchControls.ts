import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { decodeSwitch, encodeSwitch } from "@andornaut/game-kit/runtime/web/save/switchSetting";

import type { ControlAction } from "../../data/types/index.ts";

// The touch settings: whether the move hint shows (Move controls) and whether Use and Jump show
// (Action buttons), each Shown unless the player hides it. Hiding one hides only its drawing:
// movement and the button presses still work. Each is kept in localStorage under its own key as
// the kit's stored switch; where the browser blocks site data, a setting lasts only until the page
// reloads.
export type TouchSetting = "actionButtons" | "moveControls";

export const TOUCH_SETTINGS: readonly TouchSetting[] = ["moveControls", "actionButtons"];

// The controls each touch setting shows or hides, in the order its settings row draws them.
export const TOUCH_SETTING_ACTIONS: Readonly<Record<TouchSetting, readonly ControlAction[]>> = {
  actionButtons: ["use", "jump"],
  moveControls: ["move"],
};

const STORAGE_KEYS: Readonly<Record<TouchSetting, string>> = {
  actionButtons: "chibis-way-home.action-buttons",
  moveControls: "chibis-way-home.move-controls",
};
// CLEANUP (added 2026-12-08): the hidden value the settings stored before the kit's switch, so a
// player's hidden control stays hidden; remove once older stored values may read as shown.
const LEGACY_HIDDEN = "hidden";
const store = pageLocalStore(globalThis);

// A setting from its stored value: the stored switch, else shown for anything but the legacy
// hidden value, nothing stored included.
export function decodeTouchSetting(stored: string | null): boolean {
  return decodeSwitch(stored) ?? stored !== LEGACY_HIDDEN;
}

const shown = new Map<TouchSetting, boolean>();

export function touchSettingShown(setting: TouchSetting): boolean {
  let value = shown.get(setting);
  if (value === undefined) {
    value = decodeTouchSetting(store.read(STORAGE_KEYS[setting]));
    shown.set(setting, value);
  }
  return value;
}

// Every touch setting as it stands.
export function touchSettings(): Readonly<Record<TouchSetting, boolean>> {
  return {
    actionButtons: touchSettingShown("actionButtons"),
    moveControls: touchSettingShown("moveControls"),
  };
}

export function setTouchSettingShown(setting: TouchSetting, value: boolean): void {
  shown.set(setting, value);
  store.write(STORAGE_KEYS[setting], encodeSwitch(value));
}

// Whether the page's primary pointer is coarse (a touch screen): one query list per window,
// whose matches follows the device.
const coarseQueries = new WeakMap<Window, MediaQueryList>();
export function coarsePointer(host: Window): boolean {
  let query = coarseQueries.get(host);
  if (!query) {
    query = host.matchMedia("(pointer: coarse)");
    coarseQueries.set(host, query);
  }
  return query.matches;
}
