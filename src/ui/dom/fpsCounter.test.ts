// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";

import palette from "../../../public/art/palette.json" with { type: "json" };
import { THEME_TEXT } from "../../data/layout.ts";
import { fpsCounterShown, setFpsCounterShown } from "../settings/fpsCounter.ts";
import { mountFpsCounter } from "./fpsCounter.ts";

afterEach(() => {
  vi.useRealTimers();
  setFpsCounterShown(false);
  document.querySelector(".ui-fps-readout")?.remove();
});

it("is off by default, then shows the rounded frame rate after <body> in the palette and label role", () => {
  const counterMount = mountFpsCounter(document, () => 59.6);
  const counter = document.querySelector<HTMLElement>(".ui-fps-readout")!;
  expect([fpsCounterShown(), counter.hidden]).toEqual([false, true]);
  setFpsCounterShown(true);
  const property = (name: string) => counter.style.getPropertyValue(name);
  expect({
    afterBody: counter.parentElement === document.documentElement,
    hidden: counter.hidden,
    panel: property("--ui-fps-readout-panel"),
    size: property("--ui-text-label-size"),
    text: counter.textContent,
    textColour: property("--ui-fps-readout-text"),
    weight: property("--ui-text-label-weight"),
  }).toEqual({
    afterBody: true,
    hidden: false,
    panel: palette.colours.ink,
    size: String(THEME_TEXT.label.size),
    text: "60",
    textColour: palette.colours.cream,
    weight: String(THEME_TEXT.label.weight),
  });
  counterMount.dispose();
  expect(document.querySelector(".ui-fps-readout")).toBeNull();
});

it("follows the frame rate while shown and stops when turned off", () => {
  vi.useFakeTimers();
  let fps = 30.2;
  const sample = vi.fn(() => fps);
  const counterMount = mountFpsCounter(document, sample);
  const counter = document.querySelector<HTMLElement>(".ui-fps-readout")!;
  expect(sample).not.toHaveBeenCalled();
  setFpsCounterShown(true);
  expect(counter.textContent).toBe("30");
  fps = 58.5;
  vi.advanceTimersByTime(499);
  expect(counter.textContent).toBe("30");
  vi.advanceTimersByTime(1);
  expect(counter.textContent).toBe("59");
  setFpsCounterShown(false);
  fps = 12;
  vi.advanceTimersByTime(1000);
  expect([counter.hidden, counter.textContent]).toEqual([true, "59"]);
  setFpsCounterShown(true);
  expect(counter.textContent).toBe("12");
  counterMount.dispose();
  setFpsCounterShown(true);
  vi.advanceTimersByTime(1000);
  expect(sample).toHaveBeenCalledTimes(3);
});

it("shows Idle while the game loop sleeps and samples again once it runs", () => {
  const sample = vi.fn(() => 60);
  const { dispose, setLoopState } = mountFpsCounter(document, sample);
  setFpsCounterShown(true);
  const counter = document.querySelector<HTMLElement>(".ui-fps-readout")!;
  setLoopState("idle");
  expect([counter.textContent, sample.mock.calls.length]).toEqual(["Idle", 1]);
  setLoopState("running");
  expect([counter.textContent, sample.mock.calls.length]).toEqual(["60", 2]);
  dispose();
});
