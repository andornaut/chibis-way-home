// @vitest-environment happy-dom
import { ACTION_GAPS, arrangeActions } from "@andornaut/game-kit/runtime/ui/actionGroup";
import { placeModalFrame } from "@andornaut/game-kit/runtime/ui/modalFrame";
import { expect, it } from "vitest";

import { CARD_CONTENT, MAP_LAYOUT, TEXT_BUTTON } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { TEXT } from "../../data/text.ts";
import {
  hitMargin,
  MAP_PAGE_FRAME,
  MAP_SCREEN,
  TEXT_ROLE_STYLES,
  UI_FONT_FACE,
} from "../layout/index.ts";
import { actionRole } from "./actions.ts";
import type { TextInkMeasure } from "./canvasInk.ts";
import { createMap, type DestinationLook, type MapFace } from "./map.ts";

const WORDS = {
  continue: TEXT.map.continue,
  home: TEXT.pause.home,
  states: TEXT.map.destinationStates,
  title: TEXT.map.title,
};
const LOOKS = Object.keys(TEXT.map.destinationStates) as DestinationLook[];
const NAMES = Object.values(TEXT.map.zones);
// One destination in each state, named from the zone names.
const FACES: MapFace[] = LOOKS.map((state, index) => ({
  centre: { x: 100 + 100 * index, y: 100 },
  id: state,
  name: NAMES[index % NAMES.length]!,
  state,
}));
// Ink that grows with a name's length, a little off its centre, so names fit differently.
const INK: TextInkMeasure = (_role, text) => ({
  fall: 3,
  left: 4 * text.length,
  right: 4 * text.length + 1,
  rise: 0.5,
});
const face = (width: number) => ({ height: TEXT_BUTTON.height, width });
const number = (name: string, element: HTMLElement) => Number(element.style.getPropertyValue(name));

it("names the Map page by its title and its footer actions from the text data", () => {
  const view = createMap(document, INK, () => {}, WORDS, FACES);
  const title = view.root.querySelector(`#${view.page.card.getAttribute("aria-labelledby")}`)!;
  expect(title).toBe(view.page.title);
  expect(title.textContent).toBe(TEXT.map.title);
  expect(view.page.card.getAttribute("role")).toBe("dialog");
  expect([...view.page.footer.element.children]).toEqual([
    view.buttons.home,
    view.buttons.continue,
  ]);
  expect(view.buttons.continue.textContent).toBe(TEXT.map.continue);
  expect(view.buttons.home.textContent).toBe(TEXT.pause.home);
  expect(actionRole(view.buttons.continue)).toBe("primary");
  expect(actionRole(view.buttons.home)).toBe("secondary");
  for (const [control, button] of Object.entries(view.buttons)) {
    expect(button.dataset.control).toBe(control);
    expect(button.disabled).toBe(false);
    expect(button.hidden).toBe(false);
  }
});

it("moves the Tab focus from Back to title to Continue, the default, and never to a destination", () => {
  const view = createMap(document, INK, () => {}, WORDS, FACES);
  const buttons = [...view.root.querySelectorAll("button")];
  expect(buttons.filter((button) => button.tabIndex >= 0)).toEqual([
    view.buttons.home,
    view.buttons.continue,
  ]);
  expect(buttons.filter((button) => button.hasAttribute("data-default-action"))).toEqual([
    view.buttons.continue,
  ]);
  expect(buttons).toEqual([
    ...view.destinations.values(),
    view.buttons.home,
    view.buttons.continue,
  ]);
});

it("names every destination and describes its state", () => {
  const view = createMap(document, INK, () => {}, WORDS, FACES);
  expect([...view.destinations.keys()]).toEqual(LOOKS);
  for (const { id, name, state } of FACES) {
    const button = view.destinations.get(id)!;
    expect(button.getAttribute("aria-label")).toBe(name);
    const description = view.root.querySelector<HTMLElement>(
      `#${button.getAttribute("aria-describedby")}`,
    )!;
    expect(description.textContent).toBe(TEXT.map.destinationStates[state]);
    expect(description.hidden).toBe(true);
    expect(button.getAttribute("aria-disabled")).toBe(
      state === "locked" || state === "unbuilt" ? "true" : null,
    );
    expect(button.getAttribute("aria-current")).toBe(state === "current" ? "location" : null);
    expect(button.dataset.state).toBe(state);
    expect(view.markers.get(id)!.alt).toBe("");
    expect(button.contains(view.markers.get(id)!)).toBe(true);
  }
});

it("shows each name once, outside its destination's press area and hidden from its accessible name", () => {
  const view = createMap(document, INK, () => {}, WORDS, FACES);
  const labels = [...view.root.querySelectorAll<HTMLElement>("p")];
  expect(labels.map((label) => label.textContent)).toEqual(FACES.map(({ name }) => name));
  for (const [index, label] of labels.entries()) {
    expect(label.getAttribute("aria-hidden")).toBe("true");
    expect(label.closest("button")).toBeNull();
    // The label follows its destination, whose focus and press it shows.
    expect(label.previousElementSibling).toBe(view.destinations.get(FACES[index]!.id));
  }
});

it("places each destination's press area and name from the map's geometry", () => {
  const view = createMap(document, INK, () => {}, WORDS, FACES);
  for (const { centre, id } of FACES) {
    const button = view.destinations.get(id)!;
    expect(number("--map-width", button)).toBe(MAP_SCREEN.nodeHit.width);
    expect(number("--map-height", button)).toBe(MAP_SCREEN.nodeHit.height);
    expect(number("--map-x", button) + MAP_SCREEN.nodeHit.width / 2).toBe(centre.x);
    expect(number("--map-y", button) + MAP_SCREEN.nodeHit.height / 2).toBe(centre.y);
    const marker = view.markers.get(id)!;
    expect(number("--map-x", button) + number("--map-x", marker)).toBe(
      centre.x + MAP_SCREEN.marker.zone.x,
    );
    const label = button.nextElementSibling as HTMLElement;
    expect(number("--map-x", label) + number("--map-width", label) / 2).toBe(centre.x);
    expect(number("--map-y", label)).toBe(centre.y + MAP_LAYOUT.label.top);
  }
});

it("fits each destination's focus ring round its press area and its name's ink, clear of the ink", () => {
  const faces = [...FACES, { ...FACES[0]!, centre: { x: 100, y: 200 }, id: "short", name: "Zo" }];
  const view = createMap(document, INK, () => {}, WORDS, faces);
  const clear = MAP_LAYOUT.focusClearance;
  const { size } = TEXT_ROLE_STYLES.label;
  const fits = faces.map(({ id, name }) => {
    const button = view.destinations.get(id)!;
    const label = button.nextElementSibling as HTMLElement;
    const ink = INK(TEXT_ROLE_STYLES.label, name);
    const hit = {
      bottom: number("--map-y", button) + number("--map-height", button),
      left: number("--map-x", button),
      right: number("--map-x", button) + number("--map-width", button),
      top: number("--map-y", button),
    };
    const centre = number("--map-x", label) + number("--map-width", label) / 2;
    const baseline =
      number("--map-y", label) +
      number("--map-height", label) / 2 +
      ((UI_FONT_FACE.ascent - UI_FONT_FACE.descent) * size) / 2;
    const ring = {
      bottom: hit.bottom + number("--map-focus-bottom", button),
      left: hit.left - number("--map-focus-left", button),
      right: hit.right + number("--map-focus-right", button),
      top: hit.top - number("--map-focus-top", button),
    };
    expect(ring).toEqual({
      bottom: Math.max(hit.bottom, baseline + ink.fall + clear),
      left: Math.min(hit.left, centre - ink.left - clear),
      right: Math.max(hit.right, centre + ink.right + clear),
      top: hit.top,
    });
    expect(ring.right - ring.left).toBeLessThan(number("--map-width", label));
    return ring.left === centre - ink.left - clear;
  });
  // Both a name wider than its press area and one within it.
  expect(new Set(fits)).toEqual(new Set([false, true]));
});

it("centres the title 16 below the top between the menu clearances, the footer 16 above the bottom", () => {
  const { body, footer, title } = placeModalFrame(MAP_PAGE_FRAME, {
    body: 0,
    footer: TEXT_BUTTON.height,
    title: { height: 28 },
  });
  expect(body).toEqual({ height: SCREEN.height, width: SCREEN.width, x: 0, y: 0 });
  expect(title.y).toBe(CARD_CONTENT.padding);
  expect(title.x).toBeGreaterThanOrEqual(MAP_PAGE_FRAME.titleClearance);
  expect(title.x + title.width / 2).toBe(SCREEN.width / 2);
  expect(footer).toEqual({
    height: TEXT_BUTTON.height,
    width: SCREEN.width - 2 * CARD_CONTENT.padding,
    x: CARD_CONTENT.padding,
    y: MAP_SCREEN.actionY,
  });
  expect(MAP_SCREEN.actionY + TEXT_BUTTON.height).toBe(SCREEN.height - CARD_CONTENT.padding);
});

it("shows Back to title on the left and Continue on the right, 16 px apart, centred as a pair", () => {
  const gap = ACTION_GAPS.standard.row;
  const margin = hitMargin({ ...face(TEXT_BUTTON.height), x: 0, y: 0 });
  expect(gap).toBe(TEXT_BUTTON.gap);
  // Focus order: Back to title, then Continue.
  const arrangement = arrangeActions({ width: SCREEN.width }, [
    { key: "home", role: "secondary", size: face(160) },
    { key: "continue", role: "primary", size: face(128) },
  ]);
  expect(arrangement.axis).toBe("row");
  const placed = Object.fromEntries(
    arrangement.actions.map((action) => [action.key, action] as const),
  );
  const left = (SCREEN.width - (160 + gap + 128)) / 2;
  expect(placed.home).toMatchObject({
    face: { ...face(160), x: left, y: 0 },
    outset: { left: margin, right: gap / 2 },
  });
  expect(placed.continue).toMatchObject({
    face: { ...face(128), x: left + 160 + gap, y: 0 },
    outset: { left: gap / 2, right: margin },
  });
});
