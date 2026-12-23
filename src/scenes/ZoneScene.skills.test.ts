import { EventEmitter } from "node:events";

import { frameSteps, startStepClock } from "@andornaut/game-kit/runtime/clock/fixedStep";
import {
  canvasSize,
  type RenderFit,
  renderFit,
} from "@andornaut/game-kit/runtime/view/renderScale";
import { NOTCHED_PHONE } from "@andornaut/game-kit/runtime/web/view/layoutViews";
import { afterEach, expect, it, vi } from "vitest";

import { STEP_MS } from "../core/index.ts";
import { BIRD } from "../data/bird.ts";
import { SCREEN } from "../data/screen.ts";
import { SKILLS } from "../data/skills.ts";
import { TOUCH } from "../data/touch.ts";
import type { SkillId } from "../data/types/index.ts";
import { SKILL_IDS } from "../progress/index.ts";
import { startBird } from "../rules/bird/bird.ts";
import * as engine from "../rules/zone/zone.ts";
import {
  areaShift,
  type HeldTouch,
  hudClearance,
  keyIntent,
  PAUSE_BUTTON,
  shifted,
  SKILL_BUTTON,
  skillHud,
  touchIntent,
  touchLayout,
} from "../ui/index.ts";

const saved = vi.hoisted(() => ({ active: null as SkillId | null, owned: [] as SkillId[] }));
const routing = vi.hoisted(() => ({ accepts: true, clear: () => {} }));
vi.mock("phaser", () => ({ Input: {}, Scale: {}, Scene: class {}, Scenes: {} }));
vi.mock("../ui/input/frameTurn.ts", () => ({ frameTurn: () => ({ turn: () => 0 }) }));
vi.mock("./modalInput.ts", () => ({
  modalInput: () => ({
    accepts: () => routing.accepts,
    subscribe: (clear: () => void) => {
      routing.clear = clear;
    },
  }),
}));
vi.mock("@andornaut/game-kit/runtime/web/input/dom/coarsePointer", () => ({
  coarsePointer: (host: Window) => host.matchMedia("(pointer: coarse)").matches,
  touchScreen: (host: Window) => host.matchMedia("(any-pointer: coarse)").matches,
}));
vi.mock("../ui/settings/touchControls.ts", () => ({
  touchSettingShown: () => true,
}));
// The notched phone's safe-area insets on the frame.
vi.mock("./domUi.ts", async (original) => {
  const { NOTCHED_PHONE } = await import("@andornaut/game-kit/runtime/web/view/layoutViews");
  const phone = NOTCHED_PHONE.landscape;
  return {
    ...(await original<typeof import("./domUi.ts")>()),
    sceneFrameInsets: () => phone.insets,
  };
});
vi.mock("../dev/mode.ts", () => ({
  invulnerabilityEnabled: () => false,
}));
vi.mock("./save.ts", () => ({
  activeSkill: () => saved.active,
  recordActiveStageStep: vi.fn(),
  recordStepAchievements: vi.fn(),
  savedSkills: () => saved.owned,
  triggerZoneTips: vi.fn(),
}));

import { ZoneHud } from "./zoneHud.ts";
import { ZoneScene } from "./ZoneScene.ts";

// The touch controls clear of the notched phone's insets in fit's canvas.
const phoneTouch = (fit: RenderFit) => {
  const shift = areaShift(fit);
  return touchLayout(hudClearance(NOTCHED_PHONE.landscape.insets, fit), {
    ...canvasSize(fit),
    x: -shift.x,
    y: -shift.y,
  });
};
// No touch button held.
const UNHELD = { jump: false, use: false };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it.each<SkillId | null>([null, "dash", "doubleJump", "speedy"])(
  "passes only selected %s to actual world physics",
  (selected) => {
    vi.stubGlobal("window", { location: { search: "" } });
    saved.active = selected;
    const world = {
      area: "main",
      bird: startBird(BIRD, { x: 0, y: 0 }),
      steps: 0,
    } as engine.ZoneState;
    const step = vi
      .spyOn(engine, "stepZone")
      .mockImplementation(
        (_prepared, _skillProfiles, _tuning, _layout, _seconds, _input, state) => ({
          ...state,
          death: {
            position: { x: 0, y: 0 },
            reason: "fall",
            support: undefined,
            velocity: { x: 0, y: 0 },
          },
          steps: state.steps + 1,
        }),
      );
    const scene = Object.assign(new ZoneScene(), {
      beginDeath(this: { dying: unknown }) {
        this.dying = {};
      },
      clock: frameSteps({ maxFrameMs: 100, stepMs: STEP_MS }, 0, startStepClock).clock,
      drawDeath: vi.fn(),
      heldMouse: new Set(["MouseLeft", "MouseRight"]),
      layout: { areas: {} },
      loading: false,
      openProximityDialogue: () => false,
      stageKey: () => "stage",
      zone: world,
    }) as unknown as { update(time: number): void };
    scene.update(STEP_MS * 2);
    expect(step).toHaveBeenCalledOnce();
    expect(step.mock.calls[0]![5]).toEqual({ jumpHeld: true, move: 0, useHeld: true });
    const profile = step.mock.calls[0]![2];
    expect(profile.doubleJump).toBe(selected === "doubleJump");
    expect(profile.dash).toEqual(selected === "dash" ? BIRD.dash : undefined);
    expect(profile.walkSpeed).toBe(
      BIRD.walkSpeed * (selected === "speedy" ? SKILLS.speedyWalkMultiplier : 1),
    );
    expect(profile.jumpSpeed).toBe(BIRD.jumpSpeed);
  },
);

// A press's target on an HTML button: the pause button, a skill button or a page button.
const PAGE_BUTTON = { closest: () => ({}) };

it("keeps key aliases in active play and leaves native controls and modal input alone", () => {
  const view = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), { visibilityState: "visible" }),
  });
  vi.stubGlobal("window", view);
  const events = new EventEmitter();
  const state = { active: true, covered: false };
  const scene = Object.assign(new ZoneScene(), {
    events,
    playCovered: () => state.covered,
    scene: { isActive: () => state.active },
  }) as unknown as { heldKeys: { held: ReadonlySet<string> }; watchKeys(): void };
  routing.accepts = true;
  scene.watchKeys();
  const bare = {};
  const send = (type: string, code: string, target: object = bare, repeat = false) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, {
      code: { value: code },
      repeat: { value: repeat },
      target: { value: target },
    });
    view.dispatchEvent(event);
    return event;
  };
  const held = () => scene.heldKeys.held;
  expect(send("keydown", "KeyH", PAGE_BUTTON).defaultPrevented).toBe(false);
  expect(keyIntent(held()).move).toBe(0);
  expect(send("keydown", "KeyH").defaultPrevented).toBe(true);
  expect(keyIntent(held()).move).toBe(-1);
  expect(send("keydown", "Space", PAGE_BUTTON).defaultPrevented).toBe(false);
  expect(send("keydown", "Enter", PAGE_BUTTON).defaultPrevented).toBe(false);
  expect(send("keydown", "ArrowDown").defaultPrevented).toBe(false);
  routing.accepts = false;
  routing.clear();
  expect(send("keydown", "KeyL").defaultPrevented).toBe(false);
  expect(held().size).toBe(0);
  routing.accepts = true;
  expect(send("keydown", "KeyH", bare, true).defaultPrevented).toBe(true);
  expect(held().size).toBe(0);
  expect(send("keydown", "Enter").defaultPrevented).toBe(true);
  expect(keyIntent(held()).use).toBe(true);
  send("keyup", "Enter", PAGE_BUTTON);
  expect(held().size).toBe(0);
  send("keydown", "KeyK");
  expect(keyIntent(held()).jump).toBe(true);
  view.dispatchEvent(new Event("blur"));
  expect(held().size).toBe(0);
  events.emit("shutdown");
  expect(send("keydown", "KeyK").defaultPrevented).toBe(false);
  expect(held().size).toBe(0);
});

// A skill target's centre from its top-left.
const targetCentre = (at: { x: number; y: number }) => ({
  x: at.x + SKILL_BUTTON.target / 2,
  y: at.y + SKILL_BUTTON.target / 2,
});

function touchFixture() {
  routing.accepts = true;
  saved.owned = [...SKILL_IDS];
  const host = Object.assign(new EventTarget(), {
    location: { search: "" },
    matchMedia: () => ({ matches: true }),
  });
  vi.stubGlobal("window", host);
  // The notched phone at a backing of two device pixels per CSS pixel: the zoom is fractional and
  // the game area sits a fractional number of base pixels in from the canvas's left.
  const { css } = NOTCHED_PHONE.landscape;
  const fit = renderFit(SCREEN, 2, css);
  const size = canvasSize(fit);
  const bounds = { ...css, x: 100, y: 50 };
  const canvas = Object.assign(new EventTarget(), { getBoundingClientRect: () => bounds });
  const state = { active: true, covered: false, hudShown: true };
  const events = new EventEmitter();
  const scene = Object.assign(new ZoneScene(), {
    events,
    game: { canvas },
    playCovered: () => state.covered,
    scale: { gameSize: fit.backing, zoom: 1 / fit.r },
    scene: { isActive: () => state.active, isVisible: () => true },
    skillState: () => ({ shown: state.hudShown }),
  }) as unknown as {
    buttonTouches: Set<number>;
    hud: ZoneHud;
    heldMouse: Set<string>;
    heldTouches: Map<number, HeldTouch>;
    clearControls(): void;
    update(time: number): void;
    watchMouse(): void;
    watchTouches(): void;
    drawMoveHint(touches: readonly HeldTouch[]): void;
    showTouchControls(settings: { actionButtons: boolean; moveControls: boolean }): void;
  };
  const idle = { held: () => false, release: () => {} };
  scene.hud = new ZoneHud(
    {
      buttonTouches: scene.buttonTouches,
      heldTouches: scene.heldTouches,
      loading: () => false,
      playCovered: () => state.covered,
    },
    scene as never,
    {
      holds: { jump: idle, use: idle },
      progress: { place: () => {}, setVisible: () => {}, update: () => {} },
      touch: {
        discs: { jump: { element: {} }, use: { element: {} } },
        render: () => {},
        root: { hidden: false } as HTMLElement,
      } as never,
    },
  );
  scene.watchTouches();
  const send = (
    type: string,
    pointerId: number,
    point: {
      x: number;
      y: number;
    },
    target: unknown = canvas,
  ) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, {
      clientX: { value: bounds.x + (point.x * bounds.width) / size.width },
      clientY: { value: bounds.y + (point.y * bounds.height) / size.height },
      pointerId: { value: pointerId },
      pointerType: { value: "touch" },
      target: { value: target },
    });
    host.dispatchEvent(event);
  };
  const draw = () => {
    scene.drawMoveHint([...scene.heldTouches.values()]);
    return scene.hud.controls.move.shown;
  };
  const mouse = (
    type: string,
    button: number,
    buttons: number,
    point: { x: number; y: number },
    target: unknown = canvas,
  ) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, {
      button: { value: button },
      buttons: { value: buttons },
      clientX: { value: bounds.x + (point.x * bounds.width) / size.width },
      clientY: { value: bounds.y + (point.y * bounds.height) / size.height },
      target: { value: target },
    });
    host.dispatchEvent(event);
    return event;
  };
  return { canvas, draw, events, fit, host, mouse, scene, send, state };
}

it.each(["dash", "doubleJump", "speedy", "pause", "use", "jump", "page button"])(
  "keeps mouse presses on shown %s out of gameplay through drag and release",
  (control) => {
    const f = touchFixture();
    f.scene.watchMouse();
    const point =
      control === "use" || control === "jump"
        ? shifted(areaShift(f.fit), phoneTouch(f.fit).buttons[control].centre)
        : control === "pause"
          ? shifted(areaShift(f.fit), PAUSE_BUTTON.at)
          : shifted(
              areaShift(f.fit),
              skillHud(SKILL_IDS).has(control as SkillId)
                ? targetCentre(skillHud(SKILL_IDS).get(control as SkillId)!)
                : { x: 100, y: 100 },
            );
    // Pause, the skills, Jump, Use and page buttons are HTML buttons over the canvas.
    f.mouse("mousedown", 0, 1, point, PAGE_BUTTON);
    f.mouse("mousemove", 0, 1, { x: 250, y: 180 });
    expect(f.scene.heldMouse.size).toBe(0);
    expect(f.scene.heldTouches.size).toBe(0);
    f.mouse("mouseup", 0, 0, { x: 250, y: 180 });
    f.events.emit("shutdown");
  },
);

it("clears actual mouse holds without reviving them and preserves a separate touch finger", () => {
  const f = touchFixture();
  f.scene.watchMouse();
  const point = { x: 250, y: 180 };
  f.send("pointerdown", 1, point);
  f.send("pointermove", 1, { ...point, x: point.x + TOUCH.moveDeadZone + 1 });
  f.mouse("mousedown", 0, 1, point);
  expect(keyIntent(f.scene.heldMouse)).toEqual({ jump: true, move: 0, use: false });
  expect(touchIntent(TOUCH, UNHELD, [...f.scene.heldTouches.values()]).move).toBe(1);
  expect(f.draw()).toBe(true);
  f.mouse("mouseup", 0, 0, point, { closest: () => ({}) });
  expect(f.scene.heldMouse.size).toBe(0);
  expect(f.scene.heldTouches.has(1)).toBe(true);
  f.mouse("mousedown", 2, 2, point);
  f.scene.clearControls();
  f.mouse("mousemove", 0, 2, point);
  expect(f.scene.heldMouse.size).toBe(0);
  f.events.emit("shutdown");
});

it("suppresses the context menu only after the canvas consumed that right press", () => {
  const f = touchFixture();
  f.scene.watchMouse();
  const at = { x: 250, y: 180 };
  const menu = (target = f.canvas) => f.mouse("contextmenu", 2, 2, at, target);
  expect(menu().defaultPrevented).toBe(false);
  f.state.covered = true;
  f.mouse("mousedown", 2, 2, at);
  expect(f.scene.heldMouse.size).toBe(0);
  expect(menu().defaultPrevented).toBe(false);
  f.state.covered = false;
  f.mouse("mousedown", 2, 2, at);
  expect(keyIntent(f.scene.heldMouse)).toEqual({ jump: false, move: 0, use: true });
  expect(menu().defaultPrevented).toBe(true);
  f.mouse("mouseup", 2, 0, at);
  f.mouse("mousedown", 2, 2, at, PAGE_BUTTON);
  expect(f.mouse("contextmenu", 2, 2, at, PAGE_BUTTON).defaultPrevented).toBe(false);
  f.events.emit("shutdown");
  expect(menu().defaultPrevented).toBe(false);
});

it("uses complete mouse clicks on the first playable step and discards cleared clicks", () => {
  const f = touchFixture();
  f.scene.watchMouse();
  const scene = Object.assign(f.scene, {
    barksCanPresent: () => false,
    cameraView: () => ({}),
    clock: frameSteps({ maxFrameMs: 100, stepMs: STEP_MS }, 0, startStepClock).clock,
    drawArea: vi.fn(),
    drawBird: vi.fn(),
    drawMoveHint: vi.fn(),
    drawObjects: vi.fn(),
    drawProgress: vi.fn(),
    layout: { areas: {} },
    loading: false,
    openProximityDialogue: () => false,
    showTouchButtons: vi.fn(),
    stageKey: () => "stage",
    zone: { area: "main", bird: startBird(BIRD, { x: 0, y: 0 }), steps: 0 },
  });
  const step = vi
    .spyOn(engine, "stepZone")
    .mockImplementation((_prepared, _profiles, _tuning, _layout, _seconds, _input, state) => ({
      ...state,
      steps: state.steps + 1,
    }));
  const at = { x: 250, y: 180 };
  f.mouse("mousedown", 0, 1, at);
  f.mouse("mouseup", 0, 0, at);
  f.mouse("mousedown", 2, 2, at);
  f.mouse("mouseup", 2, 0, at);
  expect(f.mouse("contextmenu", 2, 0, at).defaultPrevented).toBe(true);
  expect(f.scene.heldMouse.size).toBe(0);
  scene.update(STEP_MS / 2);
  expect(step).not.toHaveBeenCalled();
  scene.update(STEP_MS * 2);
  expect(step.mock.calls.map((call) => call[5])).toEqual([
    { jumpHeld: true, move: 0, useHeld: true },
    { jumpHeld: false, move: 0, useHeld: false },
  ]);
  f.mouse("mousedown", 2, 2, at);
  f.mouse("mouseup", 2, 0, at);
  scene.clearControls();
  scene.update(STEP_MS * 3);
  scene.update(STEP_MS * 4);
  expect(step.mock.calls[2]?.[5]).toEqual({ jumpHeld: false, move: 0, useHeld: false });
  f.mouse("mousedown", 0, 1, at);
  scene.update(STEP_MS * 6);
  expect(step.mock.calls.slice(3).map((call) => call[5].jumpHeld)).toEqual([true, true]);
  f.mouse("mouseup", 0, 0, at);
  scene.update(STEP_MS * 7);
  expect(step.mock.calls[5]?.[5].jumpHeld).toBe(false);
  f.events.emit("shutdown");
});

it.each([...SKILL_IDS, "pause", "use", "jump", "page button"])(
  "keeps %s touches out of movement through drag and release",
  (control) => {
    const f = touchFixture();
    const point =
      control === "use" || control === "jump"
        ? shifted(areaShift(f.fit), phoneTouch(f.fit).buttons[control].centre)
        : control === "pause"
          ? shifted(areaShift(f.fit), PAUSE_BUTTON.at)
          : shifted(
              areaShift(f.fit),
              skillHud(SKILL_IDS).has(control as SkillId)
                ? targetCentre(skillHud(SKILL_IDS).get(control as SkillId)!)
                : { x: 100, y: 100 },
            );
    // Pause, the skills, Jump, Use and page buttons are HTML buttons over the canvas.
    const target = PAGE_BUTTON;
    expect(f.draw()).toBe(true);
    f.send("pointerdown", 1, point, target);
    expect(f.scene.heldTouches.has(1)).toBe(false);
    expect(f.draw()).toBe(false);
    f.send("pointermove", 1, { x: 250, y: 180 }, target);
    expect(f.scene.heldTouches.has(1)).toBe(false);
    expect(f.draw()).toBe(false);
    f.scene.showTouchControls({ actionButtons: true, moveControls: true });
    expect(f.scene.hud.controls.move.shown).toBe(false);
    f.send("pointerup", 1, { x: 250, y: 180 }, target);
    expect(f.scene.heldTouches.size).toBe(0);
    expect(f.scene.buttonTouches.size).toBe(0);
    expect(f.draw()).toBe(true);
    f.events.emit("shutdown");
  },
);
it("retains the movement finger's joystick while another finger holds or releases buttons", () => {
  const f = touchFixture();
  const start = { x: 200, y: 180 };
  const hud = shifted(areaShift(f.fit), targetCentre(skillHud(SKILL_IDS).get("doubleJump")!));
  const use = shifted(areaShift(f.fit), phoneTouch(f.fit).buttons.use.centre);
  f.send("pointerdown", 1, start);
  f.send("pointermove", 1, { ...start, x: start.x + TOUCH.moveDeadZone + 1 });
  f.send("pointerdown", 2, use, PAGE_BUTTON);
  f.send("pointerdown", 3, hud, PAGE_BUTTON);
  expect(touchIntent(TOUCH, UNHELD, [...f.scene.heldTouches.values()]).move).toBe(1);
  expect(f.draw()).toBe(true);
  expect(f.scene.hud.controls.move.centre).toEqual(start);
  f.send("pointerup", 2, use, PAGE_BUTTON);
  expect(f.scene.heldTouches.has(1)).toBe(true);
  expect(f.draw()).toBe(true);
  f.send("pointerup", 1, start);
  expect(f.draw()).toBe(false);
  f.send("pointercancel", 3, hud, PAGE_BUTTON);
  expect(f.draw()).toBe(true);
  f.events.emit("shutdown");
});
it("does not reserve hidden or unowned skill targets", () => {
  const f = touchFixture();
  const point = shifted(areaShift(f.fit), targetCentre(skillHud(SKILL_IDS).get("doubleJump")!));
  f.state.hudShown = false;
  f.send("pointerdown", 1, point);
  expect(f.scene.heldTouches.has(1)).toBe(true);
  f.send("pointerup", 1, point);
  f.state.hudShown = true;
  saved.owned = [];
  f.send("pointerdown", 2, point);
  expect(f.scene.heldTouches.has(2)).toBe(true);
  f.events.emit("shutdown");
});
it("reserves a touch on a skill button where the HUD packs it, and moves one on the canvas", () => {
  const f = touchFixture();
  saved.owned = ["dash"];
  const packed = shifted(areaShift(f.fit), targetCentre(skillHud(["dash"]).get("dash")!));
  expect(packed).toEqual(
    shifted(areaShift(f.fit), targetCentre(skillHud(SKILL_IDS).get("speedy")!)),
  );
  f.send("pointerdown", 1, packed, PAGE_BUTTON);
  expect(f.scene.heldTouches.has(1)).toBe(false);
  expect(f.scene.buttonTouches.has(1)).toBe(true);
  f.send("pointerup", 1, packed, PAGE_BUTTON);
  f.send("pointerdown", 2, packed);
  expect(f.scene.heldTouches.has(2)).toBe(true);
  f.events.emit("shutdown");
});
it("keeps blocked modal and room presses out of movement and clears their lifetime on cancel or shutdown", () => {
  const f = touchFixture();
  const point = { x: 200, y: 180 };
  routing.accepts = false;
  f.send("pointerdown", 1, point);
  expect(f.scene.heldTouches.size).toBe(0);
  routing.accepts = true;
  expect(f.draw()).toBe(false);
  f.send("pointercancel", 1, point);
  expect(f.draw()).toBe(true);
  f.state.active = false;
  f.send("pointerdown", 2, point);
  expect(f.scene.heldTouches.size).toBe(0);
  f.events.emit("shutdown");
  expect(f.scene.buttonTouches.size).toBe(0);
  expect(f.scene.heldTouches.size).toBe(0);
});

it("draws the HUD progress with the current fraction", () => {
  const drawProgress = vi.fn();
  const scene = Object.assign(Object.create(ZoneScene.prototype), {
    hud: { drawProgress },
    layout: {
      areas: { main: { entries: { start: { x: 0 } }, exitX: SCREEN.width } },
      start: { area: "main", entry: "start" },
    },
    scale: { gameSize: SCREEN, zoom: 1 },
    zone: { area: "main", bird: { x: SCREEN.width / 4 - BIRD.width / 2 }, cleared: false },
  }) as { drawProgress(): void };
  scene.drawProgress();
  expect(drawProgress).toHaveBeenCalledExactlyOnceWith(0.25);
});
