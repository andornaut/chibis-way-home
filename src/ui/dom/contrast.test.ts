import { readdirSync, readFileSync } from "node:fs";

import { contrast as hexContrast } from "@andornaut/art-kit/build/colour";
import { expect, it } from "vitest";

import palette from "../../../public/art/palette.json" with { type: "json" };
import { THEME_COLOURS } from "../../data/layout.ts";

const colours: Readonly<Record<string, string>> = palette.colours;

// The WCAG contrast ratio of two #rrggbb colours: Art Kit's, which takes the digits alone.
const contrast = (a: string, b: string) => hexContrast(a.slice(1), b.slice(1));

// Each rule's selector and body in a stylesheet, without comments. Vitest blanks CSS imports, so
// the stylesheet is read from disk, from the project root.
function rules(path: string): (readonly [string, string])[] {
  const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(
    ([, selector, body]) => [selector!.trim(), body!] as const,
  );
}

// Each rule's selector and the palette colour its color declaration reads.
function textColours(path: string): (readonly [string, string])[] {
  return rules(path).flatMap(([selector, body]) =>
    [...body.matchAll(/(?<![\w-])color:\s*var\(--(ui-)?colour-([\w-]+)\)/g)].map(
      ([, slot, name]) => [selector, slot === undefined ? name! : themeColour(name!)] as const,
    ),
  );
}

// The palette colour a theme slot, named as in its custom property, takes.
function themeColour(slot: string): string {
  const role = slot.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase());
  return (THEME_COLOURS as Readonly<Record<string, string>>)[role]!;
}

const achievements = textColours("src/ui/dom/achievements.css");

const LOCKED_STAGE = '.stage-select-stage[aria-disabled="true"]';
const lockedStageRules = rules("src/ui/dom/stageSelect.css").filter(([selector]) =>
  selector.includes(LOCKED_STAGE),
);
const lockedStageLabels = textColours("src/ui/dom/stageSelect.css").filter(
  ([selector]) => selector === `${LOCKED_STAGE} [data-ui-refusal-label]`,
);

// An earned entry's text is forest and a locked one's dslate, so the two states differ by colour.
it("colours an earned entry's text forest and a locked one's dslate", () => {
  const entries = achievements.filter(([selector]) => selector.startsWith(".achievements-entry"));
  expect(entries).toEqual([
    [".achievements-entry", "dslate"],
    [".achievements-entry[data-earned]", "forest"],
  ]);
});

// Text holds 4.5:1 on the card's lgrey face, locked entries' titles, descriptions and counts
// included.
it.each(achievements)("%s text holds 4.5:1 on the card's lgrey", (_, name) => {
  expect(contrast(colours[name]!, colours.lgrey!)).toBeGreaterThanOrEqual(4.5);
});

it("sets a locked stage's label colour", () => {
  expect(lockedStageLabels).toHaveLength(1);
});

// A locked stage's name and number hold 4.5:1 on the flat disabled face's lgrey, at full opacity.
it.each(lockedStageLabels)("%s text holds 4.5:1 on the disabled face's lgrey", (_, name) => {
  expect(contrast(colours[name]!, colours.lgrey!)).toBeGreaterThanOrEqual(4.5);
});

it("draws a locked stage's name and number at full opacity", () => {
  const faded = lockedStageRules.filter(
    ([selector, body]) =>
      /stage-select-(name|number)|data-ui-refusal-label/.test(selector) &&
      /(?<![\w-])opacity:/.test(body),
  );
  expect(faded).toEqual([]);
});

// Each rule across the UI's stylesheets that sets the page divider's colour, with the palette
// colour it reads.
const dividerColours = readdirSync("src/ui/dom")
  .filter((name) => name.endsWith(".css"))
  .flatMap((name) => rules(`src/ui/dom/${name}`))
  .flatMap(([selector, body]) =>
    [...body.matchAll(/--ui-page-divider-colour:\s*var\(--colour-([\w-]+)\)/g)].map(
      ([, name]) => [selector, name!] as const,
    ),
  )
  .sort(([a], [b]) => (a < b ? -1 : 1));

// The Summary's statistics divider is slate, which holds 3:1 as a graphic on its black view; every
// other divider, the death card's included, inherits the layer's ink.
it("draws the Summary statistics divider in slate and every other divider in ink", () => {
  expect(dividerColours).toEqual([
    ["#game > .ui-layer", "ink"],
    [".stage-summary-body > .ui-run-stats", "slate"],
  ]);
  expect(contrast(colours.slate!, "#000000")).toBeGreaterThanOrEqual(3);
});
