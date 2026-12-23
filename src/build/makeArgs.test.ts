import { spawnSync } from "node:child_process";

import { expect, it } from "vitest";

// The test filter `make test` would export, read from make's own database without running a recipe.
function filter(environment: string | undefined, ...args: readonly string[]): string | undefined {
  const env = { ...process.env };
  delete env.ARGS;
  delete env.MAKEFLAGS;
  delete env.MAKEOVERRIDES;
  const { status, stdout } = spawnSync("make", ["-pn", "test", ...args], {
    encoding: "utf8",
    env: environment === undefined ? env : { ...env, ARGS: environment },
  });
  expect(status).toBe(0);
  return /^(?:override )?ARGS :?=(.*)$/m.exec(stdout)?.[1]?.trim();
}

it("filters tests only by an ARGS value given on the make command line", () => {
  expect(filter(undefined, "ARGS=src/rules")).toBe("src/rules");
  expect(filter("src/dev")).toBe("");
  expect(filter("src/dev", "ARGS=src/rules")).toBe("src/rules");
});
