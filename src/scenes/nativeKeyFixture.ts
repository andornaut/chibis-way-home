// A browser's keyboard activation of a native button, which happy-dom does not perform: Enter
// clicks the button on its keydown, and Space clicks it on the keyup that follows a Space keydown
// on it, unless a listener prevented either key's default.
const spaceHeld = new WeakMap<EventTarget, boolean>();

// Dispatches event at target, then clicks target as a browser would. Returns whether the event's
// default proceeded, as dispatchEvent does.
export function dispatchNativeKey(event: KeyboardEvent, target: EventTarget): boolean {
  const proceeded = target.dispatchEvent(event);
  if (!(target instanceof HTMLButtonElement) || target.disabled) {
    return proceeded;
  }
  if (event.type === "keydown" && event.key === "Enter" && proceeded) {
    target.click();
  } else if (event.type === "keydown" && event.key === " " && !event.repeat) {
    spaceHeld.set(target, proceeded);
  } else if (event.type === "keyup" && event.key === " ") {
    const held = spaceHeld.get(target) === true;
    spaceHeld.delete(target);
    if (held && proceeded) {
      target.click();
    }
  }
  return proceeded;
}

// Releases key at target, the focused element by default, as a browser does. Returns the keyup.
export function releaseKey(
  key: string,
  target: EventTarget = document.activeElement ?? document.body,
): KeyboardEvent {
  const event = new KeyboardEvent("keyup", { bubbles: true, cancelable: true, key });
  dispatchNativeKey(event, target);
  return event;
}
