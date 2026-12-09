// The Invincibility cheat (gameplay/cheats.md): off by default, a device setting kept in
// localStorage under its own key as the kit's stored switch, apart from the versioned save, so
// Restart and Reset save keep it.
import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { decodeSwitch, encodeSwitch } from "@andornaut/game-kit/runtime/web/save/switchSetting";

const STORAGE_KEY = "chibis-way-home.invincibility";
// Where the browser blocks site data, the setting lasts only until the page reloads.
const store = pageLocalStore(globalThis);

let invulnerable: boolean | undefined;

export function invulnerabilityEnabled(): boolean {
  invulnerable ??= decodeSwitch(store.read(STORAGE_KEY)) ?? false;
  return invulnerable;
}

export function setInvulnerability(enabled: boolean): void {
  invulnerable = enabled;
  store.write(STORAGE_KEY, encodeSwitch(enabled));
}
