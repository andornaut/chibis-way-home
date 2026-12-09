import { progressBarMarkup } from "@andornaut/game-kit/runtime/web/progress/dom/progressBar";
import { describe, expect, it, vi } from "vitest";

import { LOADING_CSS, loadingPlugin } from "../build/loadingHtml.ts";
import { afterLoadingPaint, LOADING_HOST_CLASS } from "./progress.ts";
import { LOADING_TIMING, PROGRESS_RECT, stageProgressStyle } from "./style.ts";

// A page through the loading plugins' HTML transforms, in their order.
function loadingPage(html: string): string {
  return loadingPlugin().reduce((page, { transformIndexHtml }) => {
    const hook = transformIndexHtml as {
      handler: (html: string, context: { path: string }) => string;
    };
    return hook.handler(page, { path: "/play/index.html" });
  }, html);
}

describe("loading lifecycle", () => {
  it("does not run synchronous preparation until the pending frame can paint, and cancels shutdown work", () => {
    const frames: FrameRequestCallback[] = [];
    const schedule = (callback: FrameRequestCallback) => {
      frames.push(callback);
      return frames.length;
    };
    const work = vi.fn();
    afterLoadingPaint(work, schedule);
    frames.shift()!(0);
    expect(work).not.toHaveBeenCalled();
    frames.shift()!(16);
    expect(work).toHaveBeenCalledOnce();
    const cancel = afterLoadingPaint(work, schedule);
    frames.shift()!(32);
    cancel();
    frames.shift()!(48);
    expect(work).toHaveBeenCalledOnce();
  });
  it("renders the kit's pending bar before any script, labelled by the game, in its stylesheet", () => {
    const html = loadingPage('<head></head><div id="game">%GAME_LOADING%</div>');
    const { css, html: bar } = progressBarMarkup({
      frame: PROGRESS_RECT,
      id: "game-loading-bar",
      labelledBy: "game",
      style: stageProgressStyle(),
      timing: LOADING_TIMING,
    });
    expect(html).toContain(`<div id="game"><div id="game-loading">${bar}</div></div>`);
    expect(bar).toContain('aria-labelledby="game"');
    expect(LOADING_CSS).toContain(css);
    expect(LOADING_CSS).toContain("pointer-events: none; z-index: 1;");
    expect(LOADING_CSS).toContain(`.${LOADING_HOST_CLASS} { z-index: 1; }`);
    expect(html).not.toContain("style=");
    expect(html).toMatch(
      /<link rel="stylesheet" href="\/assets\/loading-[\w-]{8}\.css" \/><\/head>/u,
    );
    expect(html).not.toContain("%GAME_LOADING%");
  });
});
