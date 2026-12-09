// @vitest-environment happy-dom
import { EventEmitter } from "node:events";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

const dom = vi.hoisted(() => ({
  backdropReady: Promise.resolve(),
  layer: undefined as unknown,
}));
vi.mock("phaser", () => ({ Scene: class {} }));
vi.mock("./modalBackdrop.ts", () => ({ showModalBackdrop: () => ({ ready: dom.backdropReady }) }));
vi.mock("./domUi.ts", () => ({
  artFrameUrl: (_scene: unknown, art: string) => Promise.resolve(`blob:${art}`),
  mountSceneView: (scene: { events: EventEmitter }, view: HTMLElement) => {
    const unmount = (dom.layer as UiLayer).mount(0, view);
    scene.events.once("shutdown", unmount);
    return unmount;
  },
  sceneDomUi: () => dom.layer,
}));

import { DIALOGUE_PANEL_ALPHA, DIALOGUES, SPEAKERS } from "../data/dialogues.ts";
import { TEXT_BUTTON } from "../data/layout.ts";
import { TEXT } from "../data/text.ts";
import { TOUCH } from "../data/touch.ts";
import type { DialogueChoice } from "../data/types/index.ts";
import {
  createUiLayer,
  type DialogueControl,
  dialogueParagraphs,
  type DialogueView,
  type UiLayer,
} from "../ui/index.ts";
import { DialogueChoiceScene } from "./DialogueChoiceScene.ts";
import { DialogueScene } from "./DialogueScene.ts";
import { modalInput } from "./modalInput.ts";
import { releaseKey } from "./nativeKeyFixture.ts";
import { pressKey, settle, tap } from "./pauseFixture.ts";

// A conversation of at least three paragraphs, so each test can step through it.
const [SCENE] = Object.entries(DIALOGUES).find(([, plan]) => plan.lines.length >= 3)!;
const PARAGRAPHS = dialogueParagraphs(SPEAKERS, TEXT, DIALOGUES[SCENE!]!);
let layer: UiLayer;

beforeEach(() => {
  dom.backdropReady = Promise.resolve();
  layer = createUiLayer([], document);
  document.body.append(layer.element);
  dom.layer = layer;
});

afterEach(() => {
  layer.dispose();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function mountConversation(key = SCENE!, openerScene?: string) {
  const game = { events: new EventEmitter() };
  const opener = { dialogueClosed: vi.fn() };
  const events = new EventEmitter();
  const route = { get: () => opener, launch: vi.fn(), pause: vi.fn(), stop: vi.fn() };
  const scene = Object.assign(new DialogueScene(), {
    events,
    game,
    scene: route,
    textures: { exists: () => true },
  });
  scene.init({ ...(openerScene === undefined ? {} : { opener: openerScene }), scene: key });
  // The card's frame takes the play view's box, so the kit lays it out and places Skip in its
  // header's end slot while Skip shows.
  const bounds = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.matches(".ui-modal-frame") ? new DOMRect(0, 0, 720, 360) : bounds.call(this);
  });
  // Each button measures as a text button's face where the kit measures it.
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.matches("button")) {
      this.style.width ||= "72px";
      this.style.height ||= `${TEXT_BUTTON.height}px`;
    }
    return [new DOMRect()] as unknown as DOMRectList;
  });
  scene.create();
  modalInput(scene).open();
  const root = document.querySelector<HTMLElement>(".dialogue-scene")!;
  const frame = root.querySelector<HTMLElement>(".ui-view")!;
  vi.spyOn(frame, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 720, 360));
  const line = () => root.querySelector(".ui-dialogue-words")!.textContent;
  const { buttons } = (scene as unknown as { view: DialogueView }).view;
  const button = (control: DialogueControl) => buttons[control];
  const press = (target: Element, travel = 0, pointerId = 1) => {
    const at = { bubbles: true, button: 0, clientX: 5, clientY: 5, isPrimary: true, pointerId };
    target.dispatchEvent(new PointerEvent("pointerdown", at));
    target.dispatchEvent(new PointerEvent("pointermove", { ...at, clientX: 5 + travel }));
    target.dispatchEvent(new PointerEvent("pointerup", { ...at, clientX: 5 + travel }));
  };
  return { button, events, line, opener, press, root, route, scene };
}

async function conversation() {
  const mounted = mountConversation();
  await dom.backdropReady;
  return mounted;
}

it.each([
  { opaque: true, opener: "room" },
  { opaque: false, opener: "zone" },
  { opaque: false, opener: undefined },
])("keeps a room-owned conversation's card opaque only: $opener", async ({ opaque, opener }) => {
  const { root } = mountConversation(SCENE!, opener);
  await dom.backdropReady;
  expect(root.style.getPropertyValue("--dialogue-alpha")).toBe(
    String(opaque ? 1 : DIALOGUE_PANEL_ALPHA),
  );
  expect(root.querySelector(".dialogue-card .dialogue-card-skin")).not.toBeNull();
});

it("limits Mallow Skip to the first page, restores history and completes with the final Next", async () => {
  const key = Object.keys(DIALOGUES).find((name) => name.startsWith("gift-mallow-"))!;
  expect(DIALOGUES[key]!.lines).toHaveLength(2);
  const { button, opener, scene } = mountConversation(key);
  await dom.backdropReady;
  expect(button("skip").hidden).toBe(false);
  button("skip").focus();
  (scene as unknown as { act(action: "advance"): void }).act("advance");
  expect(button("skip").hidden).toBe(true);
  expect(button("skip").isConnected).toBe(false);
  expect(document.activeElement).toBe(button("continue"));
  button("skip").click();
  expect(opener.dialogueClosed).not.toHaveBeenCalled();
  button("previous").click();
  expect(button("skip").hidden).toBe(false);
  button("continue").click();
  button("continue").click();
  expect(opener.dialogueClosed).toHaveBeenCalledOnce();
});

it("omits Skip for a one-page conversation without disabling its completing Next", async () => {
  const key = Object.keys(DIALOGUES).find((name) => DIALOGUES[name]!.lines.length === 1)!;
  const { button, opener } = mountConversation(key);
  await dom.backdropReady;
  expect(button("skip").hidden).toBe(true);
  button("skip").click();
  expect(opener.dialogueClosed).not.toHaveBeenCalled();
  button("continue").click();
  expect(opener.dialogueClosed).toHaveBeenCalledOnce();
});

it("keeps the dialogue hidden until the backdrop has rendered", async () => {
  let backdropRendered: () => void = () => undefined;
  dom.backdropReady = new Promise<void>((resolve) => {
    backdropRendered = resolve;
  });
  const { events, root } = mountConversation();
  expect(root.hidden).toBe(true);
  backdropRendered();
  await dom.backdropReady;
  expect(root.hidden).toBe(false);
  events.emit("shutdown");
});

it("shows the first paragraph in a labelled conversation, the focus on neither button", async () => {
  const { button, line, root } = await conversation();
  const dialog = root.querySelector<HTMLElement>("[role=dialog]")!;
  expect({
    focused: document.activeElement === dialog,
    label: dialog.getAttribute("aria-label"),
    line: line(),
    modal: dialog.getAttribute("aria-modal"),
    name: root.querySelector("[role=heading]")?.textContent,
    order: [...root.querySelectorAll(".ui-modal-footer button")].map(
      ({ textContent }) => textContent,
    ),
  }).toEqual({
    focused: true,
    label: TEXT.dialogue.label,
    line: PARAGRAPHS[0]!.text,
    modal: "true",
    name: PARAGRAPHS[0]!.name,
    order: [TEXT.dialogue.previous, TEXT.dialogue.continue],
  });
  expect(button("continue").textContent).toBe(TEXT.dialogue.continue);
});

it("advances on a fresh tap anywhere but Skip, and never on a drag or a second finger", async () => {
  const { button, line, press, root } = await conversation();
  const backdrop = root.querySelector(".ui-modal-backdrop")!;
  press(backdrop, TOUCH.tapMaxDistance + 1);
  const second = {
    bubbles: true,
    button: 0,
    clientX: 5,
    clientY: 5,
    isPrimary: false,
    pointerId: 2,
  };
  backdrop.dispatchEvent(
    new PointerEvent("pointerdown", { ...second, isPrimary: true, pointerId: 1 }),
  );
  backdrop.dispatchEvent(new PointerEvent("pointerdown", second));
  backdrop.dispatchEvent(new PointerEvent("pointerup", second));
  expect(line()).toBe(PARAGRAPHS[0]!.text);
  backdrop.dispatchEvent(new PointerEvent("pointerup", { ...second, pointerId: 1 }));
  expect(line()).toBe(PARAGRAPHS[1]!.text);
  press(button("continue"));
  expect(line()).toBe(PARAGRAPHS[2]!.text);
});

it("restores Previous once, hides it at the first paragraph and preserves fresh input", async () => {
  const { button, line, opener, press, route } = await conversation();
  const previous = button("previous");
  expect(previous.hidden).toBe(true);
  previous.click();
  expect(line()).toBe(PARAGRAPHS[0]!.text);
  press(button("continue"));
  expect(previous.hidden).toBe(false);
  press(previous, TOUCH.tapMaxDistance + 1);
  expect(line()).toBe(PARAGRAPHS[1]!.text);
  button("continue").focus();
  const order = ["Tab", "Tab", "Tab"].map((key) => {
    pressKey([], key);
    return document.activeElement?.textContent;
  });
  expect(order).toEqual([TEXT.dialogue.skip, TEXT.dialogue.previous, TEXT.dialogue.continue]);
  pressKey([], "ArrowLeft");
  expect(document.activeElement).toBe(previous);
  pressKey([], " ", { repeat: true });
  expect(line()).toBe(PARAGRAPHS[1]!.text);
  pressKey([], " ");
  // A native button confirms Space on its release.
  expect(line()).toBe(PARAGRAPHS[1]!.text);
  releaseKey(" ");
  expect(line()).toBe(PARAGRAPHS[0]!.text);
  expect(previous.hidden).toBe(true);
  expect(document.activeElement).toBe(button("continue"));
  expect(opener.dialogueClosed).not.toHaveBeenCalled();
  expect(route.launch).not.toHaveBeenCalled();
});

it("keeps a required terminal choice after revisiting a paragraph and through Skip", async () => {
  const { button, opener, press, route, scene } = await conversation();
  const [prompt, first, second] = Object.keys(TEXT.lines);
  const choice: DialogueChoice = {
    options: [
      { id: "a", label: first! },
      { id: "b", label: second! },
    ],
    prompt: prompt!,
  };
  Object.assign(scene, { choice });
  for (let index = 1; index < PARAGRAPHS.length; index++) {
    press(button("continue"));
  }
  press(button("previous"));
  press(button("continue"));
  expect(route.launch).not.toHaveBeenCalled();
  press(button("skip"));
  expect(route.launch).not.toHaveBeenCalled();
  expect(button("skip").hidden).toBe(true);
  press(button("previous"));
  expect(button("skip").hidden).toBe(false);
  press(button("skip"));
  expect(route.launch).toHaveBeenCalledExactlyOnceWith("dialogueChoice", { choice });
  press(button("previous"));
  press(button("continue"));
  press(button("skip"));
  expect(route.launch).toHaveBeenCalledTimes(1);
  expect(opener.dialogueClosed).not.toHaveBeenCalled();
  scene.choiceSelected("b");
  scene.choiceSelected("b");
  expect(opener.dialogueClosed).toHaveBeenCalledExactlyOnceWith("b");
});

it("skips the rest on a Skip tap, closing once through its opener", async () => {
  const { button, opener, press, route } = await conversation();
  press(button("skip"));
  press(button("skip"));
  expect(route.stop).toHaveBeenCalledOnce();
  expect(opener.dialogueClosed).toHaveBeenCalledExactlyOnceWith(undefined);
});

it("steps the focus through Skip then Continue, wrapping, and presses the focused one", async () => {
  const { line, opener } = await conversation();
  const steps = (["Tab", "Tab", "ArrowRight", "ArrowUp"] as const).map((key) => {
    expect(pressKey([], key).stopped()).toBe(true);
    return document.activeElement?.textContent;
  });
  const { continue: next, skip } = TEXT.dialogue;
  expect(steps).toEqual([skip, next, skip, next]);
  pressKey([], "Tab");
  expect(document.activeElement?.textContent).toBe(skip);
  pressKey([], "x");
  expect(line()).toBe(PARAGRAPHS[0]!.text);
  expect(opener.dialogueClosed).not.toHaveBeenCalled();
  pressKey([], "Enter", { repeat: true });
  expect(line()).toBe(PARAGRAPHS[0]!.text);
  pressKey([], "Enter");
  expect(opener.dialogueClosed).toHaveBeenCalledOnce();
});

it("steps Skip, then Previous when visible, then Next, while Enter on the conversation advances", async () => {
  const { button, line, press, root } = await conversation();
  press(button("continue"));
  expect(line()).toBe(PARAGRAPHS[1]!.text);
  const dialog = root.querySelector<HTMLElement>("[role=dialog]")!;
  dialog.focus();
  const steps = ["Tab", "Tab", "Tab"].map((key) => {
    pressKey([], key);
    return (document.activeElement as HTMLElement).dataset.control;
  });
  expect(steps).toEqual(["skip", "previous", "continue"]);
  dialog.focus();
  pressKey([], "Enter");
  expect(line()).toBe(PARAGRAPHS[2]!.text);
});

it("focuses a touched dialogue control without a ring and keeps keyboard focus visible", async () => {
  const { button, press } = await conversation();
  const next = button("continue");
  const previous = button("previous");
  const touchFocus = vi.spyOn(next, "focus");
  const keyboardFocus = vi.spyOn(previous, "focus");
  press(next);
  expect(document.activeElement).toBe(next);
  expect(touchFocus).toHaveBeenCalledWith({ focusVisible: false, preventScroll: true });
  pressKey([], "Tab", { shiftKey: true });
  expect(document.activeElement).toBe(previous);
  expect(keyboardFocus).toHaveBeenCalledWith();
});

it("contains P without advancing and takes no action the modal gate refuses", async () => {
  const { line, press, root, scene } = await conversation();
  for (const key of ["p", "P"]) {
    expect(pressKey([], key).stopped()).toBe(true);
  }
  const cover = Object.assign(new DialogueScene(), {
    events: new EventEmitter(),
    game: scene.game,
  });
  modalInput(cover).open();
  pressKey([], "x");
  press(root.querySelector(".ui-modal-backdrop")!);
  expect(line()).toBe(PARAGRAPHS[0]!.text);
});

it("keeps the lead column and footer painted under a required choice, closing with its answer", async () => {
  const { button, opener, root, route, scene } = await conversation();
  // No authored conversation ends in a choice, so this one is given one at its last line.
  const [prompt, first, second] = Object.keys(TEXT.lines);
  const choice: DialogueChoice = {
    options: [
      { id: "a", label: first! },
      { id: "b", label: second! },
    ],
    prompt: prompt!,
  };
  Object.assign(scene, { choice, paragraph: PARAGRAPHS.length - 1 });
  // A pending Skip cannot pass a page whose immediate successor is the chooser.
  button("skip").click();
  expect(route.launch).not.toHaveBeenCalled();
  expect(opener.dialogueClosed).not.toHaveBeenCalled();
  pressKey([], "Enter");
  expect(route.launch).toHaveBeenCalledExactlyOnceWith("dialogueChoice", { choice });
  expect(route.pause).toHaveBeenCalledOnce();
  const hidden = (selector: string) => root.querySelector<HTMLElement>(selector)!.hidden;
  expect([hidden(".ui-dialogue-lead"), hidden(".ui-modal-footer"), root.hidden]).toEqual([
    false,
    false,
    false,
  ]);
  expect(scene.pausable()).toBe(false);
  scene.choiceSelected("b");
  expect(opener.dialogueClosed).toHaveBeenCalledExactlyOnceWith("b");
  // The choice ends the conversation, so its whole view hides with it.
  expect(root.hidden).toBe(true);
  await settle();
});

it("asks a required choice as an alert dialog with no answer focused, selecting once", async () => {
  const [prompt, first, second] = Object.keys(TEXT.lines);
  const opener = { choiceSelected: vi.fn() };
  const scene = Object.assign(new DialogueChoiceScene(), {
    events: new EventEmitter(),
    game: { events: new EventEmitter() },
    scene: { get: () => opener, stop: vi.fn() },
    sys: { isActive: () => true },
  });
  scene.init({
    choice: {
      options: [
        { id: "first", label: first! },
        { id: "second", label: second! },
      ],
      prompt: prompt!,
    },
  });
  scene.create();
  await settle();
  const dialog = document.querySelector<HTMLElement>("[role=alertdialog]")!;
  expect({
    focused: document.activeElement === dialog,
    name: dialog.getAttribute("aria-label"),
  }).toEqual({ focused: true, name: TEXT.lines[prompt!] });
  const outside = dialog.closest(".ui-card-scene")!.querySelector(".ui-modal-backdrop")!;
  tap(outside);
  expect(dialog.closest<HTMLElement>(".ui-card-scene")!.hidden).toBe(false);
  for (const key of ["Escape", "Enter"]) {
    pressKey([], key);
  }
  expect(opener.choiceSelected).not.toHaveBeenCalled();
  pressKey([], "Tab");
  pressKey([], "Tab");
  pressKey([], "Enter");
  pressKey([], "Enter");
  expect(opener.choiceSelected).toHaveBeenCalledExactlyOnceWith("second");
  scene.events.emit("shutdown");
});

it.each([
  {
    bars: [
      [100, 250],
      [1300, 250],
    ],
    name: "wide side bars",
    rect: new DOMRect(200, 0, 1000, 500),
  },
  { bars: [[500, 650]], name: "tall bottom bar", rect: new DOMRect(0, 0, 1000, 500) },
  {
    bars: [
      [250, 100],
      [250, 1300],
    ],
    name: "turned frame bars",
    rect: new DOMRect(0, 200, 500, 1000),
  },
] as const)(
  "consumes $name without advancing or replaying a release into the conversation",
  async ({ bars, rect }) => {
    const { button, events, line, opener, root } = await conversation();
    const frame = root.querySelector<HTMLElement>(".ui-view")!;
    vi.mocked(frame.getBoundingClientRect).mockReturnValue(rect);
    const backdrop = root.querySelector<HTMLElement>(".ui-modal-backdrop")!;
    const underlying = vi.fn();
    document.addEventListener("click", underlying);
    const pointer = (target: HTMLElement, type: string, point: readonly [number, number]) => {
      const event = new PointerEvent(type, {
        bubbles: true,
        button: 0,
        cancelable: true,
        clientX: point[0],
        clientY: point[1],
        isPrimary: true,
        pointerId: 71,
        pointerType: "touch",
      });
      target.dispatchEvent(event);
      return event;
    };
    vi.useFakeTimers();
    for (const point of bars) {
      expect(pointer(backdrop, "pointerdown", point).defaultPrevented).toBe(true);
      vi.advanceTimersByTime(TOUCH.actionHoldMilliseconds);
      expect(pointer(backdrop, "pointerup", point).defaultPrevented).toBe(true);
      for (const type of ["mousedown", "mouseup", "click"]) {
        const event = new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX: point[0],
          clientY: point[1],
          detail: 1,
        });
        backdrop.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
      }
      expect(line()).toBe(PARAGRAPHS[0]!.text);
    }
    expect(underlying).not.toHaveBeenCalled();
    document.removeEventListener("click", underlying);
    const inside = [rect.x + 5, rect.y + 5] as const;
    pointer(backdrop, "pointerdown", bars[0]!);
    pointer(button("continue"), "pointerup", inside);
    button("continue").dispatchEvent(
      new MouseEvent("click", { bubbles: true, clientX: inside[0], clientY: inside[1], detail: 1 }),
    );
    expect(line()).toBe(PARAGRAPHS[0]!.text);
    pointer(button("continue"), "pointerdown", inside);
    pointer(backdrop, "pointerup", bars[0]!);
    expect(line()).toBe(PARAGRAPHS[0]!.text);
    expect(opener.dialogueClosed).not.toHaveBeenCalled();
    pointer(backdrop, "pointerdown", inside);
    pointer(backdrop, "pointerup", inside);
    expect(line()).toBe(PARAGRAPHS[1]!.text);
    button("continue").click();
    expect(line()).toBe(PARAGRAPHS[2]!.text);
    events.emit("shutdown");
  },
);

it("routes one eligible Escape to Skip without answering or leaking a repeat", async () => {
  const { opener } = await conversation();
  expect(pressKey([], "Escape").stopped()).toBe(true);
  expect(opener.dialogueClosed).toHaveBeenCalledOnce();
  pressKey([], "Escape", { repeat: true });
  expect(opener.dialogueClosed).toHaveBeenCalledOnce();
});
