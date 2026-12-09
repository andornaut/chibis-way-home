// @vitest-environment happy-dom
import { readFileSync } from "node:fs";

import { MODAL_DIM } from "@andornaut/game-kit/runtime/view/modalDim";
import { cutFrameSkin } from "@andornaut/game-kit/runtime/web/ui/dom/buttonSkin";
import { afterEach, describe, expect, it, vi } from "vitest";

import palette from "../../../public/art/palette.json" with { type: "json" };
import { createUiLayer, UI_COVERED, UI_DIMMED, type UiLayer } from "./layer.ts";
import { applySkin, skinColours, UI_COLOURS } from "./skin.ts";

vi.mock("@andornaut/game-kit/runtime/web/ui/dom/buttonSkin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@andornaut/game-kit/runtime/web/ui/dom/buttonSkin")>()),
  cutFrameSkin: vi.fn(),
}));

// The modal dim of a #rrggbb palette colour, read straight from art's ramp tables: its one-step
// darker target, as many steps as the canvas's dim takes.
function ramp(hex: string): string {
  let colour = hex;
  for (let step = 0; step < MODAL_DIM.rampSteps; step += 1) {
    colour = (palette.darker as Record<string, string>)[colour] ?? colour;
  }
  return colour;
}

const hex = (colour: number) => `#${colour.toString(16).padStart(6, "0")}`;

describe("the dimmed skin", () => {
  it("dims each UI colour down the palette's ramp, as the canvas's dim does", () => {
    const { dimmed, lit } = skinColours(palette);
    const names = UI_COLOURS.map((name) => `--colour-${name}`);
    expect(Object.keys(lit)).toEqual(names);
    expect(Object.keys(dimmed)).toEqual(names);
    for (const name of UI_COLOURS) {
      const colour = palette.colours[name];
      expect([lit[`--colour-${name}`], dimmed[`--colour-${name}`]]).toEqual([colour, ramp(colour)]);
    }
  });

  it("cuts each frame and its dimmed copy with the kit, through the palette's ramp", async () => {
    const cut = vi.mocked(cutFrameSkin).mockResolvedValue({
      dimmed: { "--ui-button-image": 'url("blob:dim")' },
      lit: { "--ui-button-image": 'url("blob:lit")', "--ui-button-slice": "3 4 5 6" },
      urls: ["blob:lit", "blob:dim"],
    });
    const frames = [
      {
        name: "ui-button",
        rect: { height: 20, width: 30, x: 4, y: 8 },
        slice: { bottom: 5, left: 6, right: 4, top: 3 },
        source: {} as CanvasImageSource,
      },
    ];
    const layer = document.createElement("div");
    const skin = await applySkin(document, palette, frames, layer);
    expect(cut).toHaveBeenCalledOnce();
    const [, options, cutFrames] = cut.mock.calls[0]!;
    expect(cutFrames).toBe(frames);
    const rgb = (colour: string) => Number.parseInt(colour.slice(1), 16);
    for (const name of UI_COLOURS) {
      const colour = palette.colours[name];
      expect(hex(options.dim!(rgb(colour)))).toBe(ramp(colour));
    }
    expect(
      ["--ui-button-image", "--ui-button-slice"].map((name) => layer.style.getPropertyValue(name)),
    ).toEqual(['url("blob:lit")', "3 4 5 6"]);
    expect(skin.urls).toEqual(["blob:lit", "blob:dim"]);
    expect(skin.dimmed).toMatchObject({
      "--colour-ink": ramp(palette.colours.ink),
      "--ui-button-image": 'url("blob:dim")',
    });
  });

  it("paints SVG chrome's fills and strokes in each UI colour's custom property", () => {
    const css = readFileSync("src/ui/dom/ui.css", "utf8").replace(/\s+/gu, " ");
    for (const name of UI_COLOURS) {
      for (const paint of ["fill", "stroke"]) {
        expect(css).toContain(`[data-ui-${paint}="${name}"] { ${paint}: var(--colour-${name}); }`);
      }
    }
  });
});

describe("the dim under the top card", () => {
  let layer: UiLayer;
  afterEach(() => layer.dispose());

  // Three scene views in order, with controls and an image outside the middle card.
  function views() {
    layer = createUiLayer([], document);
    document.body.append(layer.element);
    layer.setDimmedSkin({ "--colour-ink": "#000001", "--ui-button-image": 'url("blob:dim")' });
    const view = (order: number) => {
      const element = document.createElement("div");
      layer.mount(order, element);
      return element;
    };
    const [low, middle, high] = [view(1), view(2), view(3)];
    const group = document.createElement("div");
    const lowLive = document.createElement("button");
    const sibling = document.createElement("span");
    group.append(lowLive, sibling);
    const image = document.createElement("img");
    image.src = "blob:lit";
    layer.dimImage("blob:lit", "blob:dimmed");
    low!.append(group, image);
    const dialog = document.createElement("section");
    const hud = document.createElement("div");
    middle!.append(dialog, hud);
    return { dialog, group, high: high!, hud, image, low: low!, lowLive, middle: middle!, sibling };
  }

  const dimmed = (element: Element) => element.closest(`[${UI_DIMMED}]`) !== null;

  it("dims all branches outside the top card despite live requests, and restores them on close", () => {
    const parts = views();
    const close = layer.modals.open({ live: [parts.hud, parts.lowLive] }, parts.dialog);
    expect({
      group: dimmed(parts.group),
      high: dimmed(parts.high),
      hud: dimmed(parts.hud),
      image: [dimmed(parts.image), parts.image.getAttribute("src")],
      low: dimmed(parts.low),
      lowLive: dimmed(parts.lowLive),
      middle: dimmed(parts.middle),
      sibling: [dimmed(parts.sibling), parts.low.style.getPropertyValue("--colour-ink")],
    }).toEqual({
      group: true,
      high: true,
      hud: true,
      image: [true, "blob:dimmed"],
      low: true,
      lowLive: true,
      middle: false,
      sibling: [true, "#000001"],
    });
    close();
    expect({
      image: [dimmed(parts.image), parts.image.getAttribute("src")],
      sibling: [dimmed(parts.sibling), parts.sibling.style.getPropertyValue("--colour-ink")],
    }).toEqual({ image: [false, "blob:lit"], sibling: [false, ""] });
  });

  it("dims every view outside the top card and restores the previous stack", () => {
    const parts = views();
    const closeMiddle = layer.modals.open({}, parts.dialog);
    expect([dimmed(parts.low), dimmed(parts.middle), dimmed(parts.high)]).toEqual([
      true,
      false,
      true,
    ]);
    const card = document.createElement("section");
    parts.high.append(card);
    const closeHigh = layer.modals.open({}, card);
    expect([dimmed(parts.low), dimmed(parts.middle), dimmed(parts.high)]).toEqual([
      true,
      true,
      false,
    ]);
    expect(parts.middle.style.getPropertyValue("--ui-button-image")).toBe('url("blob:dim")');
    closeHigh();
    expect([dimmed(parts.low), dimmed(parts.middle)]).toEqual([true, false]);
    closeMiddle();
    expect(dimmed(parts.low)).toBe(false);
  });

  it("dims covered controls outside the active dialog even when requested live", () => {
    const parts = views();
    const covered = document.createElement("div");
    const lit = document.createElement("button");
    covered.setAttribute(UI_COVERED, "");
    parts.high.append(lit, covered);
    const state = () => [covered, lit, parts.high].map(dimmed);
    const close = layer.modals.open({ live: [lit] }, parts.dialog);
    expect(state()).toEqual([true, true, true]);
    expect(parts.high.style.getPropertyValue("--colour-ink")).toBe("#000001");
    close();
    const closeLive = layer.modals.open({ live: [lit, covered] }, parts.dialog);
    expect(state()).toEqual([true, true, true]);
    closeLive();
    const card = document.createElement("section");
    parts.high.append(card);
    layer.modals.open({}, card);
    expect(state()).toEqual([true, true, false]);
  });

  it("shows the dimmed source of an image given its lit one while it is dimmed", async () => {
    const parts = views();
    layer.modals.open({}, parts.dialog);
    const later = document.createElement("img");
    parts.low.append(later);
    later.src = "blob:lit";
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(later.getAttribute("src")).toBe("blob:dimmed");
  });
});
