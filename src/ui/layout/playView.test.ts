import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";
import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import {
  canvasSize,
  MAX_RENDER_SCALE,
  renderFit,
  renderScale,
} from "@andornaut/game-kit/runtime/view/renderScale";
import { type LayoutView, layoutViews } from "@andornaut/game-kit/runtime/web/view/layoutViews";
import { describe, expect, it } from "vitest";

import {
  CONTROL_BOTTOM,
  CONTROL_SIDE,
  TOUCH_CIRCLE_RADIUS,
  TOUCH_LAYOUT,
} from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { Point, Rect } from "../../data/types/index.ts";
import { SKILL_IDS } from "../../progress/index.ts";
import { pressRoleAt } from "../../testing/touchPress.ts";
import { PAUSE_BUTTON } from "./pauseCard.ts";
import { areaPoint, areaShift, gameArea, hudClearance, shifted } from "./playView.ts";
import { skillButton, skillHud } from "./skillHud.ts";
import { STAGE_PROGRESS_RECT } from "./stageProgress.ts";
import { touchLayout } from "./touchControls.ts";

// The two layout views: the plain 720x360 base view and the notched phone in landscape.
const VIEWS = layoutViews("landscape", SCREEN).map((view) => [view.name, view] as const);
const [BASE, PHONE] = layoutViews("landscape", SCREEN);

const fitOf = (view: LayoutView) =>
  renderFit(SCREEN, renderScale(MAX_RENDER_SCALE, view.devicePixelRatio), view.css);

const clearanceOf = (view: LayoutView) => hudClearance(view.insets, fitOf(view));

// The whole canvas in the game area's base pixels.
const canvasOf = (view: LayoutView) => {
  const fit = fitOf(view);
  const shift = areaShift(fit);
  return { ...canvasSize(fit), x: -shift.x, y: -shift.y };
};

// The touch controls clear of view's insets.
const touchOf = (view: LayoutView) => touchLayout(clearanceOf(view), canvasOf(view));

// Positions in base pixels can be fractional; whole to a billionth is whole.
const near = (value: number) => Math.round(value * 1e9) / 1e9;

// A frame's drawn rect: art draws each control 1px inside its frame.
const drawn = (frame: Rect) => ({
  bottom: frame.y + frame.height - 2,
  left: frame.x + 1,
  right: frame.x + frame.width - 2,
  top: frame.y + 1,
});

describe("the game area", () => {
  it.each(VIEWS)("in the %s view is the base view centred on whole device pixels", (_, view) => {
    const fit = fitOf(view);
    const area = gameArea(fit);
    const left = area.x;
    const right = fit.backing.width - (area.x + area.width);
    const top = area.y;
    const bottom = fit.backing.height - (area.y + area.height);
    expect({
      centred: [right - left, bottom - top].every((spare) => spare === 0 || spare === 1),
      size: { height: area.height, width: area.width },
      whole: [area.x, area.y, area.width, area.height].every(Number.isInteger),
    }).toEqual({ centred: true, size: fit.view, whole: true });
    expect(near(areaShift(fit).x * fit.zoom)).toBe(area.x);
    expect(near(canvasSize(fit).width * fit.zoom)).toBe(fit.backing.width);
  });

  it("fills the base view and leaves the notched phone's bands at its sides", () => {
    expect(gameArea(fitOf(BASE))).toEqual({ height: 360, width: 720, x: 0, y: 0 });
    const fit = fitOf(PHONE);
    expect(gameArea(fit)).toMatchObject({ y: 0 });
    expect(gameArea(fit).x).toBeGreaterThan(0);
  });
});

describe("the HUD clearance", () => {
  it("is nothing without insets", () => {
    expect(clearanceOf(BASE)).toEqual(NO_INSETS);
  });

  // The phone's 62px side insets reach past its side bands into the game area; both sides clear
  // the larger, on whole base pixels, and the bottom clears its 21px inset.
  it("on the notched phone clears both sides alike and the bottom inset", () => {
    const fit = fitOf(PHONE);
    const clearance = clearanceOf(PHONE);
    const band = gameArea(fit).x / fit.zoom;
    const side = PHONE.insets.left / fit.fit - band;
    expect(clearance.left).toBe(clearance.right);
    expect(clearance.top).toBe(0);
    expect(Number.isInteger(clearance.left)).toBe(true);
    expect(clearance.left).toBeGreaterThanOrEqual(side);
    expect(clearance.left - side).toBeLessThan(2);
    expect(clearance.bottom).toBe(Math.ceil(PHONE.insets.bottom / fit.fit));
  });
});

describe("the touch controls", () => {
  it("place themselves from the game area's edges", () => {
    const { buttons, moveHint } = touchOf(BASE);
    const jump = { x: 623, y: 283 };
    expect({
      hint: moveHint.centre,
      jump: buttons.jump.centre,
      use: buttons.use.centre,
    }).toEqual({
      hint: { x: 96, y: 283 },
      jump,
      use: { x: jump.x + TOUCH_LAYOUT.useFromJump.x, y: jump.y + TOUCH_LAYOUT.useFromJump.y },
    });
  });

  // Jump's and the move hint's drawn edges keep CONTROL_SIDE and CONTROL_BOTTOM from the game
  // area's edges, or the view's clearance where larger.
  it.each(VIEWS)("in the %s view keep their distances and the clearance", (_, view) => {
    const clearance = clearanceOf(view);
    const { buttons, moveHint } = touchOf(view);
    const jump = drawn(buttons.jump.art);
    const hint = drawn(moveHint.art);
    expect({
      hintBottom: SCREEN.height - 1 - hint.bottom,
      hintLeft: hint.left,
      jumpBottom: SCREEN.height - 1 - jump.bottom,
      jumpRight: SCREEN.width - 1 - jump.right,
    }).toEqual({
      hintBottom: Math.max(CONTROL_BOTTOM, clearance.bottom),
      hintLeft: Math.max(CONTROL_SIDE, clearance.left),
      jumpBottom: Math.max(CONTROL_BOTTOM, clearance.bottom),
      jumpRight: Math.max(CONTROL_SIDE, clearance.right),
    });
    expect(buttons.use.centre).toEqual({
      x: buttons.jump.centre.x + TOUCH_LAYOUT.useFromJump.x,
      y: buttons.jump.centre.y + TOUCH_LAYOUT.useFromJump.y,
    });
  });

  it.each(VIEWS)("in the %s view are all drawn inside the game area", (_, view) => {
    const { buttons, moveHint } = touchOf(view);
    const frames = [
      buttons.jump.art,
      buttons.use.art,
      moveHint.art,
      PAUSE_BUTTON.art,
      ...[...skillHud(SKILL_IDS).values()].map((at) => skillButton(at).hit),
    ];
    const outside = frames.filter(
      (rect) =>
        rect.x < 0 ||
        rect.y < 0 ||
        rect.x + rect.width > SCREEN.width ||
        rect.y + rect.height > SCREEN.height,
    );
    expect(outside).toEqual([]);
  });

  // A press on a control's drawn centre, as a device pixel on the canvas, maps back to the game
  // area through the fit's zoom and the area's shift and reads that control.
  it.each(VIEWS)("in the %s view take a press on Use and Jump where drawn", (_, view) => {
    const fit = fitOf(view);
    const shift = areaShift(fit);
    const { buttons } = touchOf(view);
    const roles = (["jump", "use"] as const).map((control) => {
      const at = shifted(shift, buttons[control].centre);
      const device = { x: Math.round(at.x * fit.zoom), y: Math.round(at.y * fit.zoom) };
      return pressRoleAt(
        buttons,
        areaPoint(fit, { x: device.x / fit.zoom, y: device.y / fit.zoom }),
      );
    });
    expect(roles).toEqual(["jump", "use"]);
  });

  // The press areas follow the drawn buttons: each reaches its reach from its own centre, cut at
  // the line midway between their faces, and Jump's into the canvas's bottom-right corner.
  it("press where the buttons are drawn", () => {
    const { buttons, moveHint } = touchOf(PHONE);
    const { jump, use } = buttons;
    const reach = TOUCH_CIRCLE_RADIUS + (moveHint.art.width - 1) / 2;
    const left = (centre: Point, distance: number) => ({ x: centre.x - distance, y: centre.y });
    // Probe Jump's top right of Use's area.
    const above = (centre: Point, distance: number) => ({
      x: use.press.area.x + use.press.area.width + 1,
      y: centre.y - distance,
    });
    // Midway between the faces' centres, where the kit cuts the areas.
    const midway = {
      x: (use.art.x + jump.art.x + jump.art.width) / 2,
      y: (use.art.y + jump.art.y + jump.art.height) / 2,
    };
    const roles = [
      jump.centre,
      above(jump.centre, reach - 0.1),
      above(jump.centre, reach + 0.1),
      use.centre,
      left(use.centre, reach - 0.1),
      left(use.centre, reach + 0.1),
      { ...midway, x: midway.x - 0.1 },
      { ...midway, x: midway.x + 0.1 },
      { x: SCREEN.width - 1, y: SCREEN.height - 1 },
    ].map((point) => pressRoleAt(buttons, point));
    expect(roles).toEqual(["jump", "jump", "move", "use", "use", "move", "use", "jump", "jump"]);
  });

  // Use's press area, the whole rect it is cut from, clears Pause's and every skill's press area
  // and the move hint at rest; Jump's is cut from it midway between their centres.
  it.each(VIEWS)("in the %s view keep Use's press area off the other controls", (_, view) => {
    const { buttons, moveHint } = touchOf(view);
    const { area } = buttons.use.press;
    const others = [
      moveHint.art,
      PAUSE_BUTTON.hit,
      ...[...skillHud(SKILL_IDS).values()].map((at) => skillButton(at).hit),
    ];
    expect(others.filter((rect) => rectsOverlap(area, rect))).toEqual([]);
  });
});

describe("the stage progress strip", () => {
  it("runs along the game area's bottom", () => {
    expect(STAGE_PROGRESS_RECT).toEqual({
      height: 4,
      width: SCREEN.width,
      x: 0,
      y: SCREEN.height - 4,
    });
  });
});
