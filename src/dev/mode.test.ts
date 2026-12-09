import { failingLocalStorage } from "@andornaut/game-kit/test/dom/failingLocalStorage";
import { afterEach, expect, it, vi } from "vitest";

const KEY = "chibis-way-home.invincibility";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it("keeps Invincibility off by default and on across a reload until switched off", async () => {
  const fixture = failingLocalStorage();
  vi.stubGlobal("localStorage", fixture);
  const first = await import("./mode.ts");
  expect(first.invulnerabilityEnabled()).toBe(false);
  first.setInvulnerability(true);

  vi.resetModules();
  const reloaded = await import("./mode.ts");
  expect(reloaded.invulnerabilityEnabled()).toBe(true);
  reloaded.setInvulnerability(false);
  expect([reloaded.invulnerabilityEnabled(), fixture.entries.get(KEY)]).toEqual([false, "off"]);
});

it("keeps Invincibility for the page where storage is blocked", async () => {
  const blocked = new Error("blocked");
  vi.stubGlobal("localStorage", failingLocalStorage({ readThrows: blocked, writeThrows: blocked }));
  const mode = await import("./mode.ts");
  expect(mode.invulnerabilityEnabled()).toBe(false);
  mode.setInvulnerability(true);
  expect(mode.invulnerabilityEnabled()).toBe(true);
});
