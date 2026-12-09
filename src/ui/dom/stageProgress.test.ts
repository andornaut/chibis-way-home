// @vitest-environment happy-dom
import { progressBarLayout } from "@andornaut/game-kit/runtime/progress";
import { expect, it } from "vitest";

import { STAGE_PROGRESS } from "../../data/stageProgress.ts";
import { STAGE_PROGRESS_STYLE } from "../../presentation/index.ts";
import { STAGE_PROGRESS_RECT } from "../layout/index.ts";
import { createStageProgress } from "./stageProgress.ts";

it("keeps progress determinate through backward movement and refit while naming the strip", () => {
  const view = createStageProgress(document, STAGE_PROGRESS_STYLE, "Stage distance");
  const frame = { height: 4, width: 720, x: 0, y: 356 };
  expect(view.root.hidden).toBe(true);
  view.update(0.8);
  view.place(frame);
  const first = view.element!;
  expect(first.getAttribute("role")).toBe("progressbar");
  expect(first.getAttribute("aria-label")).toBe("Stage distance");
  expect(first.getAttribute("aria-valuenow")).toBe("0.8");
  view.setVisible(true);
  view.update(0.3);
  expect(view.root.hidden).toBe(false);
  expect(first.dataset.state).toBe("determinate");
  expect(first.getAttribute("aria-valuenow")).toBe("0.3");
  const expected = progressBarLayout(STAGE_PROGRESS_STYLE, frame, 0.3);
  expect((first.children[1] as HTMLElement).style.width).toBe(`${expected.fills[0]!.width}px`);
  view.place({ ...frame });
  expect(view.element).toBe(first);
  view.place({ ...frame, y: 400 });
  expect(view.element).not.toBe(first);
  expect(view.element!.getAttribute("aria-valuenow")).toBe("0.3");
  view.update(1);
  expect(view.element!.dataset.state).toBe("determinate");
  expect(view.element!.getAttribute("style")).not.toContain("progress-bar-full");
  view.setVisible(false);
  expect(view.root.hidden).toBe(true);
});

it("binds every native bar colour to the inherited modal palette", () => {
  const view = createStageProgress(document, STAGE_PROGRESS_STYLE, "Stage distance");
  view.place({ height: 4, width: 720, x: 0, y: 356 });
  const element = view.element!;
  expect(element.style.backgroundColor).toBe(`var(--colour-${STAGE_PROGRESS.colours.frame})`);
  const [track, ...bands] = [...element.children] as HTMLElement[];
  expect(track!.style.backgroundColor).toBe(`var(--colour-${STAGE_PROGRESS.colours.track})`);
  expect(
    bands.map((band) => (band.firstElementChild as HTMLElement).style.backgroundColor),
  ).toEqual(STAGE_PROGRESS.colours.fill.map((colour) => `var(--colour-${colour})`));
});

it("draws the game area's rect on one plane in the game area", () => {
  const view = createStageProgress(document, STAGE_PROGRESS_STYLE, "Stage distance");
  view.place(STAGE_PROGRESS_RECT);
  const plane = view.root.querySelector(".stage-progress-plane")!;
  expect(plane.parentElement).toBe(view.root);
  expect(view.element!.parentElement).toBe(plane);
  expect(parseFloat(view.element!.style.left)).toBe(STAGE_PROGRESS_RECT.x);
  expect(parseFloat(view.element!.style.top)).toBe(STAGE_PROGRESS_RECT.y);
  expect(parseFloat(view.element!.style.width)).toBe(STAGE_PROGRESS_RECT.width);
  expect(parseFloat(view.element!.style.height)).toBe(STAGE_PROGRESS_RECT.height);
});
