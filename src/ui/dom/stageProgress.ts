import type { ProgressBarStyle } from "@andornaut/game-kit/runtime/progress";
import { createDomProgressBar } from "@andornaut/game-kit/runtime/web/progress/dom/progressBar";

import { STAGE_PROGRESS } from "../../data/stageProgress.ts";
import type { Rect } from "../../data/types/index.ts";

export interface StageProgressView {
  // The kit bar, available after the first placement and replaced only when its rect changes.
  readonly element: HTMLDivElement | undefined;
  // The full-layer scene root; its plane over the game area scales the kit's base-pixel geometry.
  readonly root: HTMLElement;
  // The strip's rect in the game area, in base pixels (STAGE_PROGRESS_RECT).
  place(rect: Rect): void;
  setVisible(shown: boolean): void;
  update(value: number): void;
}

function bindPalette(element: HTMLDivElement): void {
  element.style.backgroundColor = `var(--colour-${STAGE_PROGRESS.colours.frame})`;
  const [track, ...bands] = [...element.children] as HTMLElement[];
  track!.style.backgroundColor = `var(--colour-${STAGE_PROGRESS.colours.track})`;
  bands.forEach((band, index) => {
    (band.firstElementChild as HTMLElement).style.backgroundColor =
      `var(--colour-${STAGE_PROGRESS.colours.fill[index]})`;
  });
}

// A determinate strip: updates may move backwards and never start loading, hold or fade timing.
export function createStageProgress(
  document: Document,
  style: ProgressBarStyle,
  label: string,
): StageProgressView {
  const root = document.createElement("div");
  root.className = "stage-progress-scene";
  root.hidden = true;
  const plane = document.createElement("div");
  plane.className = "stage-progress-plane";
  root.append(plane);
  let bar: ReturnType<typeof createDomProgressBar> | undefined;
  let frame: Rect | undefined;
  let value = 0;
  return {
    get element() {
      return bar?.element;
    },
    place(rect) {
      if (
        frame !== undefined &&
        frame.height === rect.height &&
        frame.width === rect.width &&
        frame.x === rect.x &&
        frame.y === rect.y
      ) {
        return;
      }
      frame = { ...rect };
      bar?.remove();
      bar = createDomProgressBar({ frame: rect, style }, plane);
      bar.element.setAttribute("aria-label", label);
      bindPalette(bar.element);
      bar.update(value);
    },
    root,
    setVisible(shown) {
      root.hidden = !shown;
    },
    update(next) {
      if (!Number.isFinite(next)) {
        throw new RangeError("Stage progress must be finite");
      }
      value = next;
      bar?.update(value);
    },
  };
}
