// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

import { afterEach, expect, it } from "vitest";

import { TEXT } from "../../data/text.ts";
import { createGameFormRow } from "../binding/index.ts";
import { textButton } from "./card.ts";

// The kit's stylesheets in the game's import order (src/game.ts), then the game's ui.css. Vitest
// blanks CSS imports, so they are read from disk.
const KIT = ["controls.css", "uiTheme.css", "formRow.css", "buttonFrame.css"].map((name) =>
  readFileSync(
    createRequire(resolve("package.json")).resolve(
      `@andornaut/game-kit/runtime/web/ui/dom/${name}`,
    ),
    "utf8",
  ),
);
const GAME = readFileSync("src/ui/dom/ui.css", "utf8");

const FOCUS = "rgb(255, 221, 0)";
const PRESSED = "rgb(221, 136, 0)";

afterEach(() => {
  document.head.replaceChildren();
  document.body.replaceChildren();
});

function themed(button: HTMLElement): void {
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
  layer.style.setProperty("--ui-button-focus-fill", FOCUS);
  layer.style.setProperty("--ui-colour-button-pressed-face", PRESSED);
  layer.append(button);
  game.append(layer);
  document.body.append(game);
}

// Each control with its face: a secondary and a primary text button, and a switch row.
const CONTROLS = {
  primary: () => {
    const button = textButton(document, TEXT.pause.resume, true);
    return [button, button.querySelector<HTMLElement>(".ui-text-button-face")!] as const;
  },
  secondary: () => {
    const button = textButton(document, TEXT.pause.resume);
    return [button, button.querySelector<HTMLElement>(".ui-text-button-face")!] as const;
  },
  switchRow: () => {
    const { element } = createGameFormRow(document, {
      getState: () => ({ checked: false, value: TEXT.settings.state.off }),
      label: TEXT.settings.fps,
      switch: true,
    });
    return [element, element] as const;
  },
};

it.each(Object.keys(CONTROLS))("shows the press over keyboard focus on a %s", (control) => {
  const [button, face] = CONTROLS[control as keyof typeof CONTROLS]();
  themed(button);
  button.focus();
  expect(document.activeElement).toBe(button);
  expect(getComputedStyle(face).backgroundColor).toBe(FOCUS);
  button.setAttribute("data-ui-pressed", "");
  expect(getComputedStyle(face).backgroundColor).toBe(PRESSED);
});
