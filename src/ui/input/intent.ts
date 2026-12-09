import type { TouchTuning } from "../../data/types/index.ts";
import type { TouchControl } from "../layout/index.ts";
import { MOUSE_KEYS } from "./mouseActions.ts";

// What the player is asking for, from the keyboard, mouse and touch controls together.
export interface Intent {
  readonly jump: boolean;
  readonly move: -1 | 0 | 1;
  readonly use: boolean;
}

const LEFT_KEYS = ["ArrowLeft", "KeyA", "KeyH"];
const RIGHT_KEYS = ["ArrowRight", "KeyD", "KeyL"];
const JUMP_KEYS = ["ArrowUp", "KeyK", "KeyW", "Space"];
const USE_KEYS = ["Enter", "KeyE", "KeyF"];
// The KeyboardEvent codes that move, jump and use in play.
export const GAMEPLAY_KEYS: ReadonlySet<string> = new Set([
  ...LEFT_KEYS,
  ...RIGHT_KEYS,
  ...JUMP_KEYS,
  ...USE_KEYS,
]);

// KeyboardEvent codes and eligible mouse-button controls held, in any of the sets. Left and right
// together cancel.
export function keyIntent(...sets: readonly ReadonlySet<string>[]): Intent {
  const held = (key: string) => sets.some((set) => set.has(key));
  const left = LEFT_KEYS.some(held);
  const right = RIGHT_KEYS.some(held);
  return {
    jump: held(MOUSE_KEYS.jump) || JUMP_KEYS.some(held),
    move: left === right ? 0 : left ? -1 : 1,
    use: held(MOUSE_KEYS.use) || USE_KEYS.some(held),
  };
}

// A move touch's direction from its x offset to where it started.
export function moveFromOffset(tuning: TouchTuning, dx: number): -1 | 0 | 1 {
  if (dx > tuning.moveDeadZone) {
    return 1;
  }
  return dx < -tuning.moveDeadZone ? -1 : 0;
}

// Each held move touch, in the order they started: the point it started at (where the move hint
// centres on a drag) and its x now.
export interface HeldTouch {
  readonly startX: number;
  readonly startY: number;
  readonly x: number;
}

// The touch buttons held (Jump and Use) and the move touches. Of two move touches, the later one
// moves him.
export function touchIntent(
  tuning: TouchTuning,
  buttons: Readonly<Record<TouchControl, boolean>>,
  touches: readonly HeldTouch[],
): Intent {
  const mover = touches.at(-1);
  return {
    jump: buttons.jump,
    move: mover ? moveFromOffset(tuning, mover.x - mover.startX) : 0,
    use: buttons.use,
  };
}

// Either source asking counts. Opposite moves cancel.
export function combineIntents(a: Intent, b: Intent): Intent {
  const sum = a.move + b.move;
  return {
    jump: a.jump || b.jump,
    move: sum > 0 ? 1 : sum < 0 ? -1 : 0,
    use: a.use || b.use,
  };
}
