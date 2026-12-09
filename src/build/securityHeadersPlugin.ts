import { GAME_BASE_DIRECTIVES, HASHED_ASSET_PATH } from "@andornaut/game-kit/build/securityHeaders";
import * as kit from "@andornaut/game-kit/build/securityHeadersPlugin";
import type { Plugin } from "vite";

import { FILE_RULES, PAGE_RULES, pageProblem } from "./securityPolicy.ts";

const HEADING =
  "Written by the build from src/build/securityPolicy.ts and the hashes of each page's inline " +
  "blocks.";

// The kit's security headers plugin with the game's policy (securityPolicy.ts): writes
// the site's _headers with the file rules and a Content-Security-Policy per page.
export function securityHeadersPlugin(): Plugin {
  return kit.securityHeadersPlugin({
    base: GAME_BASE_DIRECTIVES,
    checkPage: pageProblem,
    fileRules: FILE_RULES,
    hashedAssetPath: HASHED_ASSET_PATH,
    heading: HEADING,
    pageRules: PAGE_RULES,
  });
}
