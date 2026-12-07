import { localSaveStorage } from "@andornaut/game-kit/runtime/web/save/dom/localSaveStorage";
import { failingLocalStorage } from "@andornaut/game-kit/test/dom/failingLocalStorage";
import { afterEach, expect, it, vi } from "vitest";

import { createPageSave } from "../save/index.ts";
import { createSave } from "./save.ts";

// A page save of its own over the stubbed localStorage.
const openSave = () => createSave(createPageSave(localSaveStorage(), () => false));

afterEach(() => {
  vi.unstubAllGlobals();
});

// Storage holding initial, recording every write.
function storage(initial: readonly (readonly [string, string])[]) {
  const fixture = failingLocalStorage({}, new Map(initial));
  vi.stubGlobal("localStorage", fixture);
  return vi.spyOn(fixture, "setItem");
}

it("reports the saves current when no newer version wrote them", async () => {
  storage([]);
  const save = openSave();
  expect(await save.loadProgress()).toBe("current");
});

it.each(["chibis-way-home.achievements", "chibis-way-home.save", "chibis-way-home.stats"])(
  "reports a newer %s and writes nothing",
  async (key) => {
    const writes = storage([[key, '{"version":999999}']]);
    const save = openSave();
    expect(await save.loadProgress()).toBe("newer");
    await save.flushStats();
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(writes.mock.calls).toEqual([]);
  },
);
