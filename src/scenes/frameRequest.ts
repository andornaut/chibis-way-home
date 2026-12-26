import type { Game } from "phaser";

export const FRAME_REQUEST_EVENT = "framerequest";

// Asks for a frame that shows a change no page, scale or renderer event reports, waking a game loop
// that sleeps on a still screen (frameDemand.ts).
export function requestFrame(game: Pick<Game, "events">): void {
  game.events?.emit(FRAME_REQUEST_EVENT);
}
