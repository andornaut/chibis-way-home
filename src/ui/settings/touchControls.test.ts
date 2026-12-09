import { encodeSwitch } from "@andornaut/game-kit/runtime/web/save/switchSetting";
import { describe, expect, it } from "vitest";

import { decodeTouchSetting } from "./touchControls.ts";

describe("the touch settings", () => {
  it.each([true, false])("read back %s as stored", (shown) => {
    expect(decodeTouchSetting(encodeSwitch(shown))).toBe(shown);
  });

  it.each([null, "", "unknown", "shown"])("read %j as shown", (stored) => {
    expect(decodeTouchSetting(stored)).toBe(true);
  });

  it("reads the former hidden value as hidden", () => {
    expect(decodeTouchSetting("hidden")).toBe(false);
  });
});
