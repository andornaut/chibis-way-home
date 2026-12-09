import { clampInto } from "@andornaut/game-kit/runtime/rect";
import { pageToGame } from "@andornaut/game-kit/runtime/view/pagePoint";
import {
  clientPoint,
  listenPagePresses,
  onPageControl,
  type PagePointerEvent,
  type PagePress,
} from "@andornaut/game-kit/runtime/web/input/dom/pagePresses";
import type { Scene } from "phaser";

import type { Point } from "../data/types/index.ts";
import { frameTurn, type HeldTouch } from "../ui/index.ts";
import { modalInput } from "./modalInput.ts";
import { canvasRect } from "./playCamera.ts";

// A touch takes the role it starts with and keeps it, wherever it moves, until it lifts. A new
// touch goes last in heldTouches, so the latest move touch is the last. Touches anywhere on the
// page count, the letterbox bars and safe-area margins beside the canvas included, except on
// the nav bar or a link or button (the HTML pause button and skill buttons among them), or while
// a modal covers play. A touch's role is read where it starts on the game's nearest edge pixel
// (clampInto), and a move touch's travel unclamped (pageToGame), so a drag within the bars still
// moves him. Both read through the page frame's turn (frameTurn).
export function watchZoneTouches(
  context: {
    // Touches the scene does not take, held until they lift.
    readonly buttonTouches: Set<number>;
    readonly heldTouches: Map<number, HeldTouch>;
    readonly playCovered: () => boolean;
    // The role a touch starting at a canvas point takes.
    readonly roleAt: (point: Point) => HeldTouch["role"];
  },
  scene: Scene,
): void {
  const { buttonTouches, heldTouches } = context;
  const unclamped = (event: PagePointerEvent) =>
    pageToGame(
      frameTurn().turn(),
      scene.game.canvas.getBoundingClientRect(),
      canvasRect(scene),
      clientPoint(event),
    );
  const onGame = (event: PagePointerEvent) => clampInto(canvasRect(scene), unclamped(event));
  const accepts = (event: PagePointerEvent) =>
    modalInput(scene).accepts() &&
    event.pointerType === "touch" &&
    !onPageControl(event.target) &&
    scene.scene.isActive() &&
    !context.playCovered();
  const release = ({ pointerId }: PagePress) => {
    heldTouches.delete(pointerId);
    buttonTouches.delete(pointerId);
  };
  const stopListening = listenPagePresses(
    (event) => event.pointerType === "touch",
    {
      cancel: release,
      down: ({ pointerId }, event) => {
        if (!accepts(event)) {
          buttonTouches.add(pointerId);
          return;
        }
        const { x, y } = unclamped(event);
        const role = context.roleAt(onGame(event));
        heldTouches.set(pointerId, { role, startX: x, startY: y, x });
      },
      move: ({ pointerId }, event) => {
        const touch = heldTouches.get(pointerId);
        if (touch) {
          heldTouches.set(pointerId, { ...touch, x: unclamped(event).x });
        }
      },
      up: release,
    },
    window,
  );
  scene.events.once("shutdown", () => {
    stopListening();
    heldTouches.clear();
    buttonTouches.clear();
  });
}
