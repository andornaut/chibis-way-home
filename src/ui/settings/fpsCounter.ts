// The FPS counter tool's setting: off by default, a device setting kept in localStorage under its
// own key as the kit's stored switch, apart from the versioned save, so Reset save keeps it.
import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { decodeSwitch, encodeSwitch } from "@andornaut/game-kit/runtime/web/save/switchSetting";

const STORAGE_KEY = "chibis-way-home.fps-counter";
// Where the browser blocks site data, the setting lasts only until the page reloads.
const store = pageLocalStore(globalThis);

let shown: boolean | undefined;
const listeners = new Set<(on: boolean) => void>();

export function fpsCounterShown(): boolean {
  shown ??= decodeSwitch(store.read(STORAGE_KEY)) ?? false;
  return shown;
}

export function setFpsCounterShown(on: boolean): void {
  shown = on;
  store.write(STORAGE_KEY, encodeSwitch(on));
  listeners.forEach((listener) => listener(on));
}

// Calls listener with each change; returns its removal.
export function watchFpsCounter(listener: (on: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
