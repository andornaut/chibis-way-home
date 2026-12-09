import type { CARD_WIDTH } from "../../data/layout.ts";

// A modal card's width family. Every card declares one and takes its width, or the view's width
// less the kit's MODAL_FRAME.margin on each side where that is narrower (modalFrameRooms); its
// height follows its content up to the view's height less that margin above and below.
export type CardWidth = keyof typeof CARD_WIDTH;
