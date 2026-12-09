// The Reduced motion setting, on when motion is reduced: refusal feedback holds steady red with
// no shake or flash, the hazard contact cue holds steady without the world shake and a defeated
// boss's puff holds its first frame. Until the player sets it on a device it follows the device's
// reduced-motion preference, changes included; once set, the player's choice is kept in
// localStorage under its own key as the kit's stored switch, apart from the versioned save. Where
// the browser blocks site data, a choice lasts only until the page reloads.
import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { decodeSwitch, encodeSwitch } from "@andornaut/game-kit/runtime/web/save/switchSetting";
import { prefersReducedMotion } from "@andornaut/game-kit/runtime/web/ui/dom/reducedMotion";

const STORAGE_KEY = "chibis-way-home.reduced-motion";

// The player's choice per window, null when none is stored.
const choices = new WeakMap<Window, boolean | null>();

export function reducedMotion(host: Window): boolean {
  let choice = choices.get(host);
  if (choice === undefined) {
    choice = decodeSwitch(pageLocalStore(host).read(STORAGE_KEY)) ?? null;
    choices.set(host, choice);
  }
  return choice ?? prefersReducedMotion(host);
}

export function setReducedMotion(host: Window, on: boolean): void {
  choices.set(host, on);
  pageLocalStore(host).write(STORAGE_KEY, encodeSwitch(on));
}
