import { EventEmitter } from "node:events";

import { expect, it, vi } from "vitest";

const save = vi.hoisted(() => ({ flushStats: vi.fn() }));
vi.mock("phaser", () => ({ Input: {}, Scale: {}, Scene: class {}, Scenes: {} }));
vi.mock("../ui/input/frameTurn.ts", () => ({ frameTurn: () => ({}) }));
vi.mock("./save.ts", () => save);

import { ZoneScene } from "./ZoneScene.ts";

it("flushes once per pause and resets once per resume after the reused scene restarts", () => {
  const events = new EventEmitter();
  const scene = Object.assign(new ZoneScene(), { events }) as unknown as {
    clearDesktopInput(): void;
    watchPauses(): void;
  };
  const clearDesktopInput = vi.spyOn(scene, "clearDesktopInput");
  scene.watchPauses();
  events.emit("shutdown");
  scene.watchPauses();
  events.emit("pause");
  events.emit("resume");
  expect(save.flushStats).toHaveBeenCalledOnce();
  expect(clearDesktopInput).toHaveBeenCalledOnce();
});
