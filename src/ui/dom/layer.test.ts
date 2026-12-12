// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import {
  MAX_RENDER_SCALE,
  renderFit,
  renderScale,
} from "@andornaut/game-kit/runtime/view/renderScale";
import { layoutViews } from "@andornaut/game-kit/runtime/web/view/layoutViews";
import { describe, expect, it } from "vitest";

import { SCREEN } from "../../data/screen.ts";
import { gameArea } from "../layout/index.ts";
import { createUiLayer, UI_LAYOUT } from "./layer.ts";
import { UI_COLOURS, UI_FRAMES } from "./skin.ts";

// Vitest blanks CSS imports, so the stylesheet is read from disk, from the project root.
const css = readFileSync("src/ui/dom/ui.css", "utf8");
// The kit's ui.css, which loads first, sets the shared button gaps.
const kitCss = readFileSync(
  createRequire(import.meta.url).resolve("@andornaut/game-kit/runtime/web/ui/dom/ui.css"),
  "utf8",
);

const property = (element: HTMLElement, name: string) => element.style.getPropertyValue(name);

describe("the UI layer", () => {
  it("writes every layout value as a custom property, numbers unitless", () => {
    const { element } = createUiLayer([], document);
    expect(Object.keys(UI_LAYOUT).map((name) => property(element, name))).toEqual(
      Object.values(UI_LAYOUT).map(String),
    );
  });

  it.each(
    layoutViews("landscape", SCREEN).map(
      (view, index) => [view.name, view, { x: 2 * index, y: index }] as const,
    ),
  )("puts the view on the game area in the %s view", (_, { css, devicePixelRatio }, canvasAt) => {
    const fit = renderFit(SCREEN, renderScale(MAX_RENDER_SCALE, devicePixelRatio), css);
    const view = gameArea(fit);
    const layer = createUiLayer([2], document);
    layer.fit(canvasAt, fit);
    expect({
      height: property(layer.element, "--ui-view-height"),
      left: property(layer.element, "--ui-view-left"),
      slice: property(layer.element, "--ui-slice-2"),
      top: property(layer.element, "--ui-view-top"),
      unit: property(layer.element, "--ui-unit"),
      width: property(layer.element, "--ui-view-width"),
    }).toEqual({
      height: `${view.height / fit.r}px`,
      left: `${canvasAt.x + view.x / fit.r}px`,
      slice: `${Math.max(1, Math.round(2 * fit.fit))}px`,
      top: `${canvasAt.y + view.y / fit.r}px`,
      unit: String(fit.fit),
      width: `${view.width / fit.r}px`,
    });
  });

  it("stacks scene views by their order in the scene list", () => {
    const layer = createUiLayer([], document);
    const view = (order: number) => {
      const element = document.createElement("div");
      element.id = `scene-${order}`;
      return { element, unmount: layer.mount(order, element) };
    };
    const [, , middle] = [view(17), view(3), view(9)];
    expect(
      [...layer.element.children]
        .filter((child) => !child.classList.contains("global-menu-layer"))
        .map(({ id }) => id),
    ).toEqual(["scene-3", "scene-9", "scene-17"]);
    middle.unmount();
    expect(
      [...layer.element.children]
        .filter((child) => !child.classList.contains("global-menu-layer"))
        .map(({ id }) => id),
    ).toEqual(["scene-3", "scene-17"]);
  });
});

// Every custom property ui.css reads is one the layer, its view bridge or the skin writes, or one
// the stylesheet or the kit's sets, so no rule reads a value nothing provides.
it("reads only custom properties the layer, the bridge, the skin or a stylesheet set", () => {
  const read = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map(([, name]) => name!));
  const set = new Set([...`${kitCss}${css}`.matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => name!));
  const layer = createUiLayer([2, 4, 6], document);
  const written = new Set(Object.keys(UI_LAYOUT));
  const provided = (name: string) =>
    set.has(name) ||
    written.has(name) ||
    property(layer.element, name) !== "" ||
    /^--ui-(unit|view-\w+|slice-\d+)$/.test(name) ||
    UI_COLOURS.some((colour) => name === `--colour-${colour}`) ||
    UI_FRAMES.some(({ name: frame }) =>
      ["border", "bottom", "image", "left", "right", "slice", "top"].some(
        (part) => name === `--${frame}-${part}`,
      ),
    );
  expect([...read].filter((name) => !provided(name))).toEqual([]);
});

it("keeps global chrome outside modal keyboard order even if a caller requests it live", () => {
  const layer = createUiLayer([], document);
  document.body.append(layer.element);
  const dialog = document.createElement("section"),
    first = document.createElement("button"),
    entry = document.createElement("button");
  dialog.tabIndex = -1;
  dialog.append(first);
  layer.mount(0, dialog);
  const remove = layer.menuEntry(entry);
  entry.focus();
  expect(document.activeElement).toBe(entry);
  expect(entry.closest("[inert], [data-ui-dimmed]")).toBeNull();
  const close = layer.modals.open({ live: [entry] }, dialog);
  const tab = () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Tab" }),
    );
  tab();
  expect(document.activeElement).toBe(first);
  tab();
  expect(document.activeElement).toBe(first);
  expect(entry.closest("[inert]")).not.toBeNull();
  tab();
  expect(document.activeElement).toBe(first);
  close();
  expect(entry.closest("[inert], [data-ui-dimmed]")).toBeNull();
  entry.focus();
  expect(document.activeElement).toBe(entry);
  remove();
  expect(entry.isConnected).toBe(false);
  layer.dispose();
});

it("keeps a late ordinary Menu entry covered and removes the exact registration", () => {
  const layer = createUiLayer([], document);
  document.body.append(layer.element);
  const dialog = document.createElement("section");
  dialog.tabIndex = -1;
  layer.mount(0, dialog);
  const close = layer.modals.open({}, dialog);
  const entry = document.createElement("button"),
    remove = layer.menuEntry(entry);
  expect(entry.closest("[inert]")).not.toBeNull();
  expect(() => layer.menuEntry(document.createElement("button"))).toThrow("already registered");
  remove();
  expect(entry.isConnected).toBe(false);
  close();
  layer.dispose();
});

it("composites nested cards above the highest scene without reparenting or hiding their UI", () => {
  const layer = createUiLayer([], document);
  document.body.append(layer.element);
  const parent = document.createElement("section");
  const child = document.createElement("section");
  const parentRoot = document.createElement("div");
  const childRoot = document.createElement("div");
  parentRoot.append(parent);
  childRoot.append(child);
  parentRoot.style.setProperty("z-index", "77", "important");
  layer.mount(Number.MAX_SAFE_INTEGER, parentRoot);
  layer.mount(2, childRoot);
  const order = [...layer.element.children];
  const closeParent = layer.modals.open({}, parent);
  const closeChild = layer.modals.open({}, child);
  expect(Number(childRoot.style.zIndex)).toBeGreaterThan(Number(parentRoot.style.zIndex));
  expect([...layer.element.children]).toEqual(order);
  expect([parentRoot.hidden, childRoot.hidden]).toEqual([false, false]);
  expect(parentRoot.hasAttribute("data-ui-dimmed")).toBe(true);
  expect(childRoot.hasAttribute("data-ui-dimmed")).toBe(false);
  closeChild();
  expect(Number(parentRoot.style.zIndex)).toBeGreaterThan(Number(childRoot.style.zIndex));
  expect([...layer.element.children]).toEqual(order);
  expect([parentRoot.hidden, childRoot.hidden]).toEqual([false, false]);
  closeParent();
  expect(parentRoot.style.zIndex).toBe("77");
  expect(parentRoot.style.getPropertyPriority("z-index")).toBe("important");
  expect(childRoot.style.zIndex).toBe("");
  layer.dispose();
});

it("paints, dims and closes on P by the kit's stack, under a pinned card opened first", () => {
  const layer = createUiLayer([], document);
  document.body.append(layer.element);
  const pinned = document.createElement("section");
  const later = document.createElement("section");
  const pinnedRoot = document.createElement("div");
  const laterRoot = document.createElement("div");
  pinned.tabIndex = -1;
  later.tabIndex = -1;
  pinnedRoot.append(pinned);
  laterRoot.append(later);
  layer.mount(2, pinnedRoot);
  layer.mount(1, laterRoot);
  const closes: string[] = [];
  const closePinned = layer.modals.open(
    { close: () => closes.push("pinned"), pinned: true },
    pinned,
  );
  const closeLater = layer.modals.open({ close: () => closes.push("later") }, later);
  expect(Number(pinnedRoot.style.zIndex)).toBeGreaterThan(Number(laterRoot.style.zIndex));
  expect(laterRoot.hasAttribute("data-ui-dimmed")).toBe(true);
  expect(pinnedRoot.hasAttribute("data-ui-dimmed")).toBe(false);
  expect(document.activeElement).toBe(pinned);
  pinned.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "p" }));
  expect(closes).toEqual(["pinned"]);
  closePinned();
  expect(laterRoot.hasAttribute("data-ui-dimmed")).toBe(false);
  closeLater();
  layer.dispose();
});

it("dims same-scene HUD with canonical isolation and restores its original palette and image", () => {
  const layer = createUiLayer([], document);
  document.body.append(layer.element);
  const scene = document.createElement("div");
  const dialog = document.createElement("section");
  const hud = document.createElement("div");
  const button = document.createElement("button");
  const image = document.createElement("img");
  hud.style.setProperty("--colour-cream", "original", "important");
  image.src = "blob:lit";
  button.append(image);
  hud.append(button);
  scene.append(dialog, hud);
  layer.mount(0, scene);
  layer.dimImage("blob:lit", "blob:dim");
  layer.setDimmedSkin({ "--colour-cream": "dimmed" });
  button.inert = true;
  const close = layer.modals.open({ live: [hud] }, dialog);
  expect(hud.inert).toBe(true);
  expect(hud.hasAttribute("data-ui-dimmed")).toBe(true);
  expect(button.hasAttribute("data-ui-dimmed")).toBe(false);
  expect(hud.style.getPropertyValue("--colour-cream")).toBe("dimmed");
  expect(image.getAttribute("src")).toBe("blob:dim");
  layer.setDimmedSkin({ "--colour-cream": "dimmed-again" });
  close();
  expect(hud.inert).toBe(false);
  expect(button.inert).toBe(true);
  expect(hud.hasAttribute("data-ui-dimmed")).toBe(false);
  expect(hud.style.getPropertyValue("--colour-cream")).toBe("original");
  expect(hud.style.getPropertyPriority("--colour-cream")).toBe("important");
  expect(image.getAttribute("src")).toBe("blob:lit");
  expect([dialog.hidden, hud.hidden, button.hidden]).toEqual([false, false, false]);
  layer.dispose();
});

it("never invents dismissal for a mandatory top choice or delegates Back to its covered parent", () => {
  const layer = createUiLayer([], document);
  document.body.append(layer.element);
  const parent = document.createElement("section");
  const mandatory = document.createElement("section");
  let closes = 0;
  layer.mount(0, parent);
  layer.mount(1, mandatory);
  const closeParent = layer.modals.open(
    {
      close: () => {
        closes++;
      },
    },
    parent,
  );
  const closeMandatory = layer.modals.open({}, mandatory);
  expect(layer.modals.back()).toBe(true);
  expect(closes).toBe(0);
  expect(parent.hidden).toBe(false);
  expect(parent.inert).toBe(true);
  closeMandatory();
  expect(layer.modals.back()).toBe(true);
  expect(closes).toBe(1);
  closeParent();
  layer.dispose();
});

it("admits only the actual backdrop outside the top dialog and preserves Cancel", () => {
  const layer = createUiLayer([], document);
  document.body.append(layer.element);
  const scene = document.createElement("div");
  const dialog = document.createElement("section");
  const backdrop = document.createElement("div");
  const covered = document.createElement("button");
  let coveredClicks = 0;
  let cancels = 0;
  covered.addEventListener("click", () => {
    coveredClicks++;
  });
  backdrop.addEventListener("click", () => {
    cancels++;
  });
  scene.append(backdrop, dialog, covered);
  layer.mount(0, scene);
  const close = layer.modals.open(
    {
      backdrop,
      close: () => {
        cancels++;
      },
    },
    dialog,
  );
  expect(covered.inert).toBe(true);
  expect(covered.hasAttribute("data-ui-dimmed")).toBe(true);
  expect(backdrop.inert).toBe(false);
  expect(backdrop.hasAttribute("data-ui-dimmed")).toBe(false);
  expect(dialog.hasAttribute("data-ui-dimmed")).toBe(false);
  covered.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(coveredClicks).toBe(0);
  backdrop.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  expect(cancels).toBe(1);
  expect(layer.modals.back()).toBe(true);
  expect(cancels).toBe(2);
  close();
  expect(covered.inert).toBe(false);
  expect(covered.hasAttribute("data-ui-dimmed")).toBe(false);
  layer.dispose();
});
