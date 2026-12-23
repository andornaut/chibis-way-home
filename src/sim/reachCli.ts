// Prints the bird's measured reaches beside gameplay's targets: npm run reaches. Exits 1 when a
// reach is off its target.
import { keysOf } from "@andornaut/game-kit/runtime/records";

import { BIRD } from "../data/bird.ts";
import { REACH } from "../data/reach.ts";
import { TILE } from "../data/screen.ts";
import { parseOptions, runMain } from "./command.ts";
import { measureReaches, type Reach } from "./reach.ts";

const HELP = `npm run reaches
Prints the bird's measured reaches in tiles beside gameplay's targets.
Exits 1 when a reach is off its target and 2 on a usage error or when it cannot run.`;

function reachCli(args: readonly string[]): number {
  if (parseOptions({}, args).help) {
    console.log(HELP);
    return 0;
  }
  const measured = measureReaches(BIRD, TILE);
  let off = false;
  for (const reach of keysOf<Reach>(REACH)) {
    const verdict = measured[reach] === REACH[reach] ? "ok" : "off";
    off ||= verdict === "off";
    console.log(`${reach}: ${measured[reach]} tiles, target ${REACH[reach]} (${verdict})`);
  }
  return off ? 1 : 0;
}

runMain(import.meta.url, HELP, reachCli);
