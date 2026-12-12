// @vitest-environment happy-dom
import { TOUCH_KNOB_FRAME, TOUCH_RING_FRAME } from "@andornaut/game-kit/runtime/ui/touchChrome";
import { NO_INSETS } from "@andornaut/game-kit/runtime/view/playView";
import {
  canvasSize,
  MAX_RENDER_SCALE,
  renderFit,
  renderScale,
} from "@andornaut/game-kit/runtime/view/renderScale";
import { HUD_DISC_HELD_ATTRIBUTE } from "@andornaut/game-kit/runtime/web/ui/dom/hudDisc";
import { layoutViews } from "@andornaut/game-kit/runtime/web/view/layoutViews";
import { expect, it } from "vitest";

import palette from "../../../public/art/palette.json" with { type: "json" };
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import { svgLayers } from "../../testing/chromeSvg.ts";
import { touchChromeLayers, type TouchChromePose } from "../chrome/touchChrome.ts";
import { areaShift, pressReach, shifted, touchLayout } from "../layout/index.ts";
import {
  createTouchControls,
  type TouchControlsState,
  type TouchHintKind,
} from "./touchControls.ts";

const COLOURS = {
  cream: Number.parseInt(palette.colours.cream.slice(1), 16),
  ink: Number.parseInt(palette.colours.ink.slice(1), 16),
  white: Number.parseInt(palette.colours.white.slice(1), 16),
};
const CANVAS = { ...SCREEN, x: 0, y: 0 };

function state(): TouchControlsState {
  const rest = { centre: { x: 100, y: 100 }, expanded: false, pose: "rest", shown: true } as const;
  return {
    buttons: {
      layout: touchLayout(NO_INSETS, CANVAS).buttons,
      pressable: true,
      shown: true,
    },
    canvas: SCREEN,
    controls: { knob: rest, move: rest },
    viewShift: { x: 0, y: 0 },
  };
}

it("hides its drawings from screen readers and keeps Jump and Use out of the focus order", () => {
  const view = createTouchControls(document, COLOURS, TEXT.buttons);
  expect(view.root.getAttribute("aria-hidden")).toBe("true");
  expect(Object.values(view.parts).every((part) => part.hidden)).toBe(true);
  expect(Object.values(view.discs).every(({ element }) => element.hidden)).toBe(true);
  expect(view.root.querySelector("input, [tabindex]:not([tabindex='-1'])")).toBeNull();
  view.render(state());
  expect(view.root.style.getPropertyValue("--touch-control-opacity")).toBe("0.85");
  expect(view.parts.knob.style.getPropertyValue("--touch-control-size")).toBe(
    String(TOUCH_KNOB_FRAME),
  );
  expect(view.discs.jump.element.hidden).toBe(false);
  expect(view.discs.jump.element.getAttribute("aria-label")).toBe(TEXT.buttons.jump);
});

// A mouse press on a disc is the playfield's, so the disc never takes focus from the game keys.
it("keeps a mouse press from focusing Jump or Use", () => {
  const view = createTouchControls(document, COLOURS, TEXT.buttons);
  for (const { element } of Object.values(view.discs)) {
    const press = new MouseEvent("mousedown", { bubbles: true, button: 0, cancelable: true });
    element.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
  }
});

it.each<[TouchHintKind, TouchChromePose, boolean]>([
  ["move", "held-left", false],
  ["move", "held-right", false],
  ["move", "held", true],
  ["knob", "held", false],
])(
  "draws the move hint's %s %s expanded=%s with the existing chrome geometry and palette",
  (kind, pose, expanded) => {
    const view = createTouchControls(document, COLOURS, TEXT.buttons);
    const initial = state();
    view.render(initial);
    const visual = { ...initial.controls[kind], expanded, pose };
    view.render({ ...initial, controls: { ...initial.controls, [kind]: visual } });
    const svg = view.parts[kind].querySelector("svg")!;
    expect(svgLayers(svg)).toEqual(touchChromeLayers(COLOURS, kind, pose, expanded));
    const size = kind === "knob" ? TOUCH_KNOB_FRAME : TOUCH_RING_FRAME;
    expect(svg.getAttribute("viewBox")).toBe(`0 0 ${size} ${size}`);
    // Position-only updates retain the current vector, without restarting its scene-owned clock.
    view.render({
      ...initial,
      controls: { ...initial.controls, [kind]: { ...visual, centre: { x: 120, y: 110 } } },
    });
    expect(view.parts[kind].querySelector("svg")).toBe(svg);
  },
);

it.each(["jump", "use"] as const)(
  "draws %s as a held HUD disc on the existing chrome at rest and held",
  (kind) => {
    const view = createTouchControls(document, COLOURS, TEXT.buttons);
    const { element } = view.discs[kind];
    expect(element.classList.contains("ui-hud-disc")).toBe(true);
    expect(element.tabIndex).toBe(-1);
    const looks = Object.fromEntries(
      [...element.querySelectorAll<SVGSVGElement>("svg[data-touch-pose]")].map((svg) => [
        svg.dataset.touchPose,
        svgLayers(svg),
      ]),
    );
    expect(looks).toEqual({
      held: touchChromeLayers(COLOURS, kind, "held", false),
      rest: touchChromeLayers(COLOURS, kind, "rest", false),
    });
    expect(element.hasAttribute(HUD_DISC_HELD_ATTRIBUTE)).toBe(false);
  },
);

it("keeps Jump and Use pressable but unshown while the setting hides them", () => {
  const view = createTouchControls(document, COLOURS, TEXT.buttons);
  const initial = state();
  view.render({ ...initial, buttons: { ...initial.buttons, shown: false } });
  expect(view.discs.use.element.hidden).toBe(false);
  expect(view.discs.use.element.hasAttribute("data-touch-unshown")).toBe(true);
  view.render({ ...initial, buttons: { ...initial.buttons, pressable: false, shown: false } });
  expect(view.discs.use.element.hidden).toBe(true);
});

it.each(layoutViews("landscape", SCREEN).map((view) => [view.name, view] as const))(
  "keeps canvas coordinates, press areas and full canvas bounds in the %s view",
  (_, { css, devicePixelRatio }) => {
    const fit = renderFit(SCREEN, renderScale(MAX_RENDER_SCALE, devicePixelRatio), css);
    const shift = areaShift(fit);
    const canvas = canvasSize(fit);
    const { buttons } = touchLayout(NO_INSETS, {
      ...canvas,
      x: -shift.x,
      y: -shift.y,
    });
    const view = createTouchControls(document, COLOURS, TEXT.buttons);
    const initial = state();
    // A moving thumb may draw in a band, beyond the game area.
    const mover = { x: 5, y: canvas.height - 5 };
    view.render({
      buttons: { layout: buttons, pressable: true, shown: true },
      canvas,
      controls: {
        knob: { ...initial.controls.knob, centre: mover, shown: false },
        move: { ...initial.controls.move, centre: mover },
      },
      viewShift: shift,
    });
    const jump = view.discs.jump.element;
    const at = shifted(shift, buttons.jump.art);
    expect(Number(jump.style.getPropertyValue("--touch-control-x"))).toBe(at.x);
    expect(Number(jump.style.getPropertyValue("--touch-control-y"))).toBe(at.y);
    const reach = pressReach(buttons.jump.art, buttons.jump.press);
    expect(Number(jump.style.getPropertyValue("--ui-hud-disc-hit-right"))).toBe(reach.right);
    expect(at.x + buttons.jump.art.width + reach.right).toBe(canvas.width);
    // Cut toward Use, the kit clips the press area to its outline.
    expect(jump.style.getPropertyValue("--ui-hud-disc-hit-outline")).toMatch(/^polygon\(/);
    expect(Number(view.parts.move.style.getPropertyValue("--touch-control-y"))).toBe(
      mover.y - (TOUCH_RING_FRAME - 1) / 2,
    );
    expect(Number(view.root.style.getPropertyValue("--touch-view-shift-x"))).toBe(shift.x);
    expect(Number(view.root.style.getPropertyValue("--touch-canvas-width"))).toBe(canvas.width);
    expect(Number(view.root.style.getPropertyValue("--touch-canvas-height"))).toBe(canvas.height);
    expect(view.parts.knob.hidden).toBe(true);
  },
);
