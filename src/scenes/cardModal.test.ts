import { EventEmitter } from "node:events";

import type { Scene } from "phaser";
import { expect, it, vi } from "vitest";

vi.mock("./domUi.ts", () => ({ sceneDomUi: () => undefined }));

import { frameInput } from "./cardModal.ts";
import { modalInput } from "./modalInput.ts";

const scene = (game: object) =>
  ({ events: new EventEmitter(), game, input: new EventEmitter() }) as unknown as Scene;

it("tells a card frame when its scene's input accepts again, never when it is covered", () => {
  const game = {};
  const card = scene(game);
  const above = scene(game);
  modalInput(card).open();
  const listener = vi.fn();
  const stop = frameInput(modalInput(card)).subscribe(listener);
  modalInput(above).open();
  expect(listener).toHaveBeenCalledTimes(1);
  above.events.emit("shutdown");
  expect(listener).toHaveBeenCalledTimes(2);
  stop();
  modalInput(above).open();
  above.events.emit("shutdown");
  expect(listener).toHaveBeenCalledTimes(2);
  card.events.emit("shutdown");
});
