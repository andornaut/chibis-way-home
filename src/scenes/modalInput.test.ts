import { EventEmitter } from "node:events";

import type { Scene } from "phaser";
import { describe, expect, it, vi } from "vitest";

import { modalInput } from "./modalInput.ts";

const scene = (game: object) =>
  ({ events: new EventEmitter(), game, input: new EventEmitter() }) as unknown as Scene;

describe("modal input routes", () => {
  it("accepts only the top scope, clears held controls and rejects gestures spanning a stack change", () => {
    const game = {};
    const world = scene(game);
    const pause = scene(game);
    const settings = scene(game);
    const clear = vi.fn();
    modalInput(world).subscribe(clear);
    const oldWorldPress = modalInput(world).capture();
    modalInput(pause).open();
    const oldPausePress = modalInput(pause).capture();
    modalInput(settings).open();
    expect([
      modalInput(world).accepts(),
      modalInput(pause).accepts(),
      modalInput(settings).accepts(),
    ]).toEqual([false, false, true]);
    settings.events.emit("shutdown");
    expect(modalInput(pause).accepts()).toBe(true);
    expect(oldPausePress()).toBe(false);
    pause.events.emit("shutdown");
    expect(modalInput(world).accepts()).toBe(true);
    expect(oldWorldPress()).toBe(false);
    expect(clear).toHaveBeenCalledTimes(5);
  });

  it("keeps a pinned scope on top of scopes opened after it, through an invalidation", () => {
    const game = {};
    const update = scene(game);
    const pause = scene(game);
    modalInput(update).open();
    modalInput(update).open({ pinned: true });
    modalInput(pause).open();
    expect([modalInput(update).accepts(), modalInput(pause).accepts()]).toEqual([true, false]);
    modalInput(update).invalidate();
    expect([modalInput(update).accepts(), modalInput(pause).accepts()]).toEqual([true, false]);
    update.events.emit("shutdown");
    expect(modalInput(pause).accepts()).toBe(true);
    pause.events.emit("shutdown");
  });

  it("notifies a subscriber at once and on each stack change until its stop", () => {
    const game = {};
    const card = scene(game);
    const above = scene(game);
    const listener = vi.fn();
    const stop = modalInput(card).subscribe(listener);
    modalInput(above).open();
    above.events.emit("shutdown");
    stop();
    modalInput(above).open();
    expect(listener).toHaveBeenCalledTimes(3);
    above.events.emit("shutdown");
    card.events.emit("shutdown");
  });

  it("keeps a sibling subscription owned by the scene after repeated disposal", () => {
    const game = {};
    const card = scene(game);
    const cover = scene(game);
    const input = modalInput(card);
    const first = vi.fn();
    const sibling = vi.fn();
    const stop = input.subscribe(first);
    const stopSibling = input.subscribe(sibling);

    stop();
    stop();
    modalInput(cover).open();
    expect(first).toHaveBeenCalledTimes(1);
    expect(sibling).toHaveBeenCalledTimes(2);

    card.events.emit("shutdown");
    cover.events.emit("shutdown");
    expect(sibling).toHaveBeenCalledTimes(2);

    modalInput(card).subscribe(sibling);
    stop();
    stopSibling();
    modalInput(cover).open();
    expect(sibling).toHaveBeenCalledTimes(4);
    card.events.emit("shutdown");
    cover.events.emit("shutdown");
  });

  it("marks the game element modal-open until the final close and cleans up on game destruction", () => {
    const host = { removeAttribute: vi.fn(), toggleAttribute: vi.fn() };
    const events = new EventEmitter();
    const game = { canvas: { parentElement: host }, events };
    const pause = scene(game);
    const settings = scene(game);
    const pauseInput = modalInput(pause);
    expect(host.toggleAttribute).toHaveBeenLastCalledWith("data-modal-open", false);
    pauseInput.open();
    expect(host.toggleAttribute).toHaveBeenLastCalledWith("data-modal-open", true);
    modalInput(settings).open();
    settings.events.emit("shutdown");
    expect(host.toggleAttribute).toHaveBeenLastCalledWith("data-modal-open", true);
    pauseInput.close();
    expect(host.toggleAttribute).toHaveBeenLastCalledWith("data-modal-open", false);
    pauseInput.open();
    events.emit("destroy");
    expect(host.removeAttribute).toHaveBeenCalledWith("data-modal-open");
    host.toggleAttribute.mockClear();
    pause.events.emit("shutdown");
    expect(host.toggleAttribute).not.toHaveBeenCalled();
  });

  it("unsubscribes disposed card controls before closing its scope on scene shutdown", () => {
    const game = {};
    const world = scene(game);
    const card = scene(game);
    const clearWorld = vi.fn();
    let disposed = false;
    modalInput(world).subscribe(clearWorld);
    modalInput(card).open();
    modalInput(card).subscribe(() => {
      if (disposed) {
        throw new Error("Cannot redraw destroyed card sprites");
      }
    });
    const beforeClose = clearWorld.mock.calls.length;
    disposed = true;
    expect(() => card.events.emit("shutdown")).not.toThrow();
    expect(modalInput(world).accepts()).toBe(true);
    expect(clearWorld).toHaveBeenCalledTimes(beforeClose + 1);
  });

  it("does not deliver the dismissing window/key event to an underlying control", () => {
    const game = {};
    const world = scene(game);
    const card = scene(game);
    const event = {};
    expect(modalInput(world).accepts(event)).toBe(true);
    expect(modalInput(card).accepts(event)).toBe(true);
    modalInput(card).open();
    expect(modalInput(card).accepts(event)).toBe(true);
    modalInput(card).close();
    expect(modalInput(world).accepts(event)).toBe(false);
    expect(modalInput(world).accepts({})).toBe(true);
  });
});
