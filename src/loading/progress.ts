import {
  createLayeredProgress,
  createProgressState,
  type ProgressHandle,
} from "@andornaut/game-kit/runtime/progressState";
import { mountTopProgressBar } from "@andornaut/game-kit/runtime/web/progress/dom/topProgressBar";

import { SCREEN } from "../data/screen.ts";
import { LOADING_TIMING, modalProgressStyle, PROGRESS_RECT, stageProgressStyle } from "./style.ts";

// The game element's attribute that marks a modal window open (src/scenes/modalInput.ts).
const MODAL_OPEN = "data-modal-open";
// The script-mounted bar's host class, which the loading stylesheet stacks over the canvas.
export const LOADING_HOST_CLASS = "game-loading";

// The bar shows only loads the player waits for, each through its own entry point: boot (the
// pre-script startupLoading, which a first install's progress drives, then BootScene's file load,
// which its loader watch measures as waited, then beginStartupChecks; launch.ts joins the first
// two into one value) and entering a zone (beginStageLoading) in the foreground; a forced update
// (beginRequiredUpdate) in the background, which shows while no foreground load runs (the kit's
// createLayeredProgress). Loads in the background during play, such as an update's staging or a
// loader retry round, have no entry point and never show it.
export const loadingProgress = createProgressState();
export const backgroundProgress = createProgressState();
// The page's own load before Phaser's loader runs: unknown work, measured while a first install
// runs, which the boot's waited file load replaces as it starts.
export const startupLoading = loadingProgress.begin();
let refreshStyle: (stage: string) => void = () => undefined;

// The startup load's second phase, after the measured file load: the startup checks (reading the
// save and preparing the HTML UI, never an install) are unknown work of their own, which cut
// the file load's full hold short.
export function beginStartupChecks(): ProgressHandle {
  return loadingProgress.begin();
}

export function beginStageLoading(stage: string): ProgressHandle {
  refreshStyle(stage);
  return loadingProgress.begin();
}

// A forced update for a save a newer version wrote: unknown work in the background, shown once
// the boot's startup checks have ended.
export function beginRequiredUpdate(): ProgressHandle {
  return backgroundProgress.begin();
}

// Replaces the pre-script bar with the kit's top progress bar over parent, which follows the
// foreground over the background, scales with parent's width and fit height, and is named by
// parent's accessible name.
export function mountLoading(parent: HTMLElement): () => void {
  parent.ownerDocument.getElementById("game-loading")?.remove();
  // The foreground over the background, each finished measured load held full and faded before
  // the other shows, unless a foreground load begins meanwhile.
  const layered = createLayeredProgress(window, LOADING_TIMING, {
    background: backgroundProgress,
    foreground: loadingProgress,
  });
  // Under a modal window the bar stays painted over the canvas, inert, in the modal dim's colours.
  const top = mountTopProgressBar(
    {
      className: LOADING_HOST_CLASS,
      dim: { active: () => parent.hasAttribute(MODAL_OPEN), colours: modalProgressStyle },
      frame: PROGRESS_RECT,
      position: "absolute",
      scale: "both",
      style: stageProgressStyle(),
      timing: LOADING_TIMING,
      viewHeight: SCREEN.height,
    },
    layered,
    parent,
  );
  const modal = new MutationObserver(top.repaint);
  modal.observe(parent, { attributeFilter: [MODAL_OPEN], attributes: true });
  refreshStyle = (stage) => top.setColours(stageProgressStyle(stage));
  return () => {
    modal.disconnect();
    top.dispose();
    layered.dispose();
    refreshStyle = () => undefined;
  };
}

// Two animation-frame callbacks allow the pending strip to paint before synchronous preparation.
export function afterLoadingPaint(
  work: () => void,
  schedule: (callback: FrameRequestCallback) => number = requestAnimationFrame,
): () => void {
  let cancelled = false;
  schedule(() =>
    schedule(() => {
      if (!cancelled) {
        work();
      }
    }),
  );
  return () => {
    cancelled = true;
  };
}
