import { spawnSync } from "node:child_process";
import { constants } from "node:os";

const seconds = 600;
const start = process.hrtime.bigint();
const result = spawnSync("timeout", ["--signal=KILL", `${seconds}s`, ...process.argv.slice(2)], {
  stdio: "inherit",
});
const elapsed = process.hrtime.bigint() - start;
const duration = (Number(elapsed) / 1e9).toFixed(3);
console.error(`Routine test action elapsed: ${duration}s`);

if (elapsed >= BigInt(seconds) * 1_000_000_000n) {
  console.error(`Routine test action exceeded its ${seconds}s deadline`);
  process.exitCode = 124;
} else if (result.error) {
  console.error(result.error.message);
  process.exitCode = 1;
} else {
  process.exitCode = result.status ?? 128 + constants.signals[result.signal];
}
