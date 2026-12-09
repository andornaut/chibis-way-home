import { describe, expect, it } from "vitest";

import { TOUCH } from "../../data/touch.ts";
import {
  combineIntents,
  type HeldTouch,
  type Intent,
  keyIntent,
  moveFromOffset,
  touchIntent,
} from "./intent.ts";

const NONE: Intent = { jump: false, move: 0, use: false };

describe("keyIntent", () => {
  it.each([
    [[], NONE],
    [["ArrowLeft"], { ...NONE, move: -1 }],
    [["KeyA"], { ...NONE, move: -1 }],
    [["KeyH"], { ...NONE, move: -1 }],
    [["ArrowRight"], { ...NONE, move: 1 }],
    [["KeyD"], { ...NONE, move: 1 }],
    [["KeyL"], { ...NONE, move: 1 }],
    [["KeyA", "KeyD"], NONE],
    [["KeyH", "KeyL"], NONE],
    [["Space"], { ...NONE, jump: true }],
    [["ArrowUp"], { ...NONE, jump: true }],
    [["KeyK"], { ...NONE, jump: true }],
    [["KeyW"], { ...NONE, jump: true }],
    [["KeyE"], { ...NONE, use: true }],
    [["KeyF"], { ...NONE, use: true }],
    [["Enter"], { ...NONE, use: true }],
    [["MouseLeft"], { ...NONE, jump: true }],
    [["MouseRight"], { ...NONE, use: true }],
    [["MouseLeft", "MouseRight"], { ...NONE, jump: true, use: true }],
    [["KeyA", "MouseRight"], { ...NONE, move: -1, use: true }],
    [["KeyD", "MouseLeft"], { ...NONE, jump: true, move: 1 }],
    [["ArrowDown", "KeyJ", "KeyS"], NONE],
    [["ArrowRight", "Space"], { ...NONE, jump: true, move: 1 }],
  ])("maps %j", (keys, intent) => {
    expect(keyIntent(new Set(keys))).toEqual(intent);
  });
});

describe("moveFromOffset", () => {
  const dead = TOUCH.moveDeadZone;
  it.each([
    [0, 0],
    [dead, 0],
    [-dead, 0],
    [dead + 1, 1],
    [-dead - 1, -1],
  ])("moves %i as %i", (dx, move) => {
    expect(moveFromOffset(TOUCH, dx)).toBe(move);
  });
});

describe("touchIntent", () => {
  const beyond = TOUCH.moveDeadZone + 1;
  const move = (startX: number, x: number): HeldTouch => ({ startX, startY: 200, x });
  const UP = { jump: false, use: false };
  it.each([
    ["nothing", UP, [], NONE],
    ["a drag right", UP, [move(300, 300 + beyond)], { ...NONE, move: 1 }],
    ["a drag left", UP, [move(100, 100 - beyond)], { ...NONE, move: -1 }],
    ["a drag back to its start", UP, [move(300, 300)], NONE],
    [
      "a drag left with Jump",
      { ...UP, jump: true },
      [move(300, 300 - beyond)],
      { ...NONE, jump: true, move: -1 },
    ],
    [
      "the later of two moves",
      UP,
      [move(100, 100 - beyond), move(400, 400 + beyond)],
      { ...NONE, move: 1 },
    ],
    ["the later move, still", UP, [move(100, 100 - beyond), move(400, 400)], NONE],
    ["Use", { ...UP, use: true }, [], { ...NONE, use: true }],
  ] as const)("reads %s", (_, buttons, touches, intent) => {
    expect(touchIntent(TOUCH, buttons, touches)).toEqual(intent);
  });
});

describe("combineIntents", () => {
  it.each([
    [{ ...NONE, move: 1 }, NONE, { ...NONE, move: 1 }],
    [{ ...NONE, move: 1 }, { ...NONE, move: -1 }, NONE],
    [
      { ...NONE, move: -1 },
      { ...NONE, jump: true, move: -1 },
      { ...NONE, jump: true, move: -1 },
    ],
    [{ ...NONE, use: true }, NONE, { ...NONE, use: true }],
  ] as const)("combines %j and %j", (a, b, intent) => {
    expect(combineIntents(a, b)).toEqual(intent);
  });
});
