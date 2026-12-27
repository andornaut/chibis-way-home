// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { pagerState } from "@andornaut/game-kit/runtime/ui/pager";
import { afterEach, expect, it } from "vitest";

import { ZONE_MAP } from "../../data/map.ts";
import { TEXT } from "../../data/text.ts";
import { createGameFormRow } from "../binding/index.ts";
import { STAGES_PER_PAGE } from "../layout/index.ts";
import { createMap } from "./map.ts";
import { createStageSelect } from "./stageSelect.ts";
import { textButton } from "./textButton.ts";

// The kit's stylesheets in the game's import order (src/game.ts), then the game's ui.css,
// stageSelect.css and map.css. Vitest blanks CSS imports, so they are read from disk.
const KIT = ["controls.css", "uiTheme.css", "formRow.css", "buttonFrame.css"].map((name) =>
  readFileSync(
    createRequire(resolve("package.json")).resolve(
      `@andornaut/game-kit/runtime/web/ui/dom/${name}`,
    ),
    "utf8",
  ),
);
const GAME = ["ui.css", "stageSelect.css", "map.css"]
  .map((name) => readFileSync(`src/ui/dom/${name}`, "utf8"))
  .join("\n");

// The theme's slots, each a distinct colour.
const SLOTS = {
  "--ui-button-focus-fill": "rgb(255, 221, 0)",
  "--ui-button-focus-text": "rgb(1, 2, 3)",
  "--ui-colour-button-face": "rgb(40, 50, 60)",
  "--ui-colour-button-pressed-face": "rgb(221, 136, 0)",
  "--ui-colour-button-pressed-text": "rgb(4, 5, 6)",
  "--ui-colour-button-text": "rgb(240, 230, 220)",
};

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

// Mounts view in the game's UI layer, a theme root without the kit's focus fill attribute.
function themed(view: HTMLElement): void {
  for (const css of [...KIT, GAME]) {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
  }
  const game = document.createElement("div");
  game.id = "game";
  const layer = document.createElement("div");
  layer.className = "ui-layer";
  layer.setAttribute("data-ui-theme", "");
  for (const [slot, colour] of Object.entries(SLOTS)) {
    layer.style.setProperty(slot, colour);
  }
  layer.append(view);
  game.append(layer);
  document.body.append(game);
}

interface Control {
  readonly button: HTMLElement;
  // The element that shows the press fill, and the one whose text colour shows it.
  readonly face: HTMLElement;
  readonly label: HTMLElement;
  readonly view: HTMLElement;
}

const textControl = (primary: boolean): Control => {
  const button = textButton(document, TEXT.pause.resume, primary);
  const face = button.querySelector<HTMLElement>(".ui-text-button-face")!;
  return { button, face, label: face, view: button };
};

// A secondary and a primary text button, a map destination, a switch row and a stage tile. A map
// destination shows its press on the label beside its marker.
const CONTROLS: Readonly<Record<string, () => Control>> = {
  "map destination": () => {
    const words = {
      continue: TEXT.map.continue,
      home: TEXT.pause.home,
      states: TEXT.map.destinationStates,
      title: TEXT.map.title,
    };
    const destination = ZONE_MAP.destinations[0]!;
    const noInk = () => ({ fall: 0, left: 0, right: 0, rise: 0 });
    const view = createMap(document, noInk, () => {}, words, [
      { centre: { x: 100, y: 100 }, id: destination.id, name: "Zone", state: "normal" },
    ]);
    const button = view.destinations.get(destination.id)!;
    const label = button.nextElementSibling as HTMLElement;
    return { button, face: label, label, view: view.root };
  },
  "primary text button": () => textControl(true),
  "secondary text button": () => textControl(false),
  "stage tile": () => {
    const destination = ZONE_MAP.destinations[0]!;
    const view = createStageSelect(
      document,
      {
        close: TEXT.map.stageClose,
        locked: TEXT.map.stageLocked,
        pager: TEXT.map.stagePages,
        title: TEXT.map.zones[destination.id]!,
      },
      STAGES_PER_PAGE,
      {
        active: () => true,
        countText: () => "",
        reducedMotion: () => false,
        state: () => pagerState(0, 1),
        step: () => undefined,
      },
      () => undefined,
      [{ id: destination.stages[0]!, look: "normal", name: "Stage", number: "1" }],
    );
    const button = view.stages.get(destination.stages[0]!)!;
    return {
      button,
      face: button.querySelector<HTMLElement>(".stage-select-frame")!,
      label: button.querySelector<HTMLElement>(".stage-select-name-text")!,
      view: view.root,
    };
  },
  "switch row": () => {
    const { element } = createGameFormRow(document, {
      getState: () => ({ checked: false, value: TEXT.settings.state.off }),
      label: TEXT.settings.fps,
      switch: true,
    });
    return { button: element, face: element, label: element, view: element };
  },
};

const look = ({ face, label }: Control) => ({
  fill: getComputedStyle(face).backgroundColor,
  ink: getComputedStyle(label).color,
});

const FOCUS = { fill: SLOTS["--ui-button-focus-fill"], ink: SLOTS["--ui-button-focus-text"] };

// Keyboard focus draws the kit's ring and takes no focus colours, and neither does a press under
// focus. happy-dom matches :focus-visible on an unfocused button and skips the kit's :where()
// rules with combinators, so this covers the game's and the kit's other rules; the kit's pressed
// fill is checked in a browser.
it.each(Object.keys(CONTROLS))("gives a focused %s no focus colours, pressed or not", (name) => {
  const control = CONTROLS[name]!();
  themed(control.view);
  control.button.focus();
  expect(control.button.matches(":focus-visible")).toBe(true);
  for (const pressed of [false, true]) {
    control.button.toggleAttribute("data-ui-pressed", pressed);
    const { fill, ink } = look(control);
    expect({ fill: fill === FOCUS.fill, ink: ink === FOCUS.ink, pressed }).toEqual({
      fill: false,
      ink: false,
      pressed,
    });
  }
});

it("colours a focused stage tile's labels from the pressed slot while pressed", () => {
  const control = CONTROLS["stage tile"]!();
  themed(control.view);
  control.button.focus();
  control.button.setAttribute("data-ui-pressed", "");
  expect(look(control).ink).toBe(SLOTS["--ui-colour-button-pressed-text"]);
});

it("fills a focused map destination's label from the pressed slots while pressed", () => {
  const control = CONTROLS["map destination"]!();
  themed(control.view);
  control.button.focus();
  control.button.setAttribute("data-ui-pressed", "");
  expect(look(control)).toEqual({
    fill: SLOTS["--ui-colour-button-pressed-face"],
    ink: SLOTS["--ui-colour-button-pressed-text"],
  });
});
