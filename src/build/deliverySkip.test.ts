import { globSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { expect, it } from "vitest";

import delivery from "../../delivery-kit.json" with { type: "json" };

const REPO = resolve(import.meta.dirname, "../..");
// Delivery Kit skips a deployment when this matches every changed path.
const SKIP = new RegExp(delivery.deploy.skipPattern);
const ART_IMPORT = /["']((?:\.\.\/)+art\/[^"'?]+)/gu;

// The files of the repository's art/ that the shipped modules import.
const SHIPPED_ART = globSync("src/**/*.{ts,css}", { cwd: REPO, exclude: ["**/*.test.ts"] }).flatMap(
  (file) =>
    [...readFileSync(join(REPO, file), "utf8").matchAll(ART_IMPORT)]
      .map(([, path]) => relative(REPO, resolve(REPO, dirname(file), path!)))
      .filter((path) => path.startsWith("art/")),
);

it("deploys a push that changes an art/ file the build ships", () => {
  expect(SHIPPED_ART).toContain("art/icons/icon-fps-counter.svg");
  expect(SHIPPED_ART.filter((path) => SKIP.test(path))).toEqual([]);
});

it.each(["art/tools/bird.ts", "art/README.md", "gameplay/design.md", "docs/README.md"])(
  "skips the deployment of a push that changes only %s",
  (path) => {
    expect(SKIP.test(path)).toBe(true);
  },
);

it.each(["src/game.ts", "public/art/manifest.json", "art-validation.json"])(
  "deploys a push that changes %s",
  (path) => {
    expect(SKIP.test(path)).toBe(false);
  },
);
