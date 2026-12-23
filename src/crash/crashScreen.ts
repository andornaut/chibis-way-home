// The page's crash screen (the kit's web/crash/dom/crashScreen), in the game's words and palette,
// with the message, stack and build label under dev=1. It writes nothing to the save itself; the
// statistics checkpoint and the page-hide flush still run. src/crash/index.ts imports this module
// before any other.
import "@andornaut/game-kit/runtime/web/crash/dom/crash.css";
import "./theme.css";

import { installCrashScreen } from "@andornaut/game-kit/runtime/web/crash/dom/crashScreen";

import { BUILD_LABEL } from "../buildLabel.ts";
import { CRASH_TEXT } from "../data/crashText.ts";
import { foregroundInput } from "../ui/binding/index.ts";
import { CRASH_COLOURS, installCrashTheme, installPageTheme } from "./theme.ts";

installCrashTheme(document.documentElement.style);
installPageTheme(document.documentElement);

// ?dev=1 shows the error's message and stack, with a Copy button.
export const CRASH_SCREEN = installCrashScreen(
  {
    buildLabel: BUILD_LABEL,
    colours: CRASH_COLOURS,
    dev: new URLSearchParams(window.location.search).get("dev") === "1",
    foregroundInput: foregroundInput(document),
    words: CRASH_TEXT,
  },
  window,
);
