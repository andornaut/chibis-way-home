import { closeSync as closeOutput, existsSync, openSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { parseOptions, readJson, runMain, UsageError } from "./command.ts";
import type { PlayabilityReport } from "./playability.ts";
import {
  assessTuning,
  formatTuningCsv,
  formatTuningMarkdown,
  type SavedTuningCase,
} from "./tuning.ts";

export function writeTuningOutputs(prefix: string, report: ReturnType<typeof assessTuning>): void {
  const outputs = [
    [`${prefix}.json`, `${JSON.stringify(report, null, 2)}\n`],
    [`${prefix}.csv`, formatTuningCsv(report)],
    [`${prefix}.md`, formatTuningMarkdown(report)],
  ] as const;
  const existing = outputs.map(([file]) => file).filter((file) => existsSync(file));
  if (existing.length > 0) {
    throw new Error(`Output already exists: ${existing.join(", ")}`);
  }
  // Exclusive creation also protects against concurrent writers.
  const descriptors: number[] = [];
  try {
    for (const [file] of outputs) {
      descriptors.push(openExclusive(file));
    }
    outputs.forEach(([, contents], index) => writeFileSync(descriptors[index]!, contents));
  } finally {
    descriptors.forEach((fd) => closeOutput(fd));
  }
}
const openExclusive = (path: string) => openSync(path, "wx");
const HELP = `node src/sim/tuningCli.ts --cases MANIFEST --structural JSON --out-prefix PATH
Post-processes saved case artifacts and a saved structural playability report into
PATH.json, PATH.csv and PATH.md. No physics, navigation or replay.
The manifest is a JSON array of {stage, path} entries, each path relative to the manifest.
Refuses any existing output. Exits 2 on a usage error or when it cannot run.`;
const OPTIONS = {
  cases: { type: "string" },
  "out-prefix": { type: "string" },
  structural: { type: "string" },
} as const;
export function tuningCli(args: readonly string[]): number {
  const values = parseOptions(OPTIONS, args);
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  const { cases: casesPath, "out-prefix": prefix, structural: structuralPath } = values;
  if (casesPath === undefined || prefix === undefined || structuralPath === undefined) {
    const missing = Object.keys(OPTIONS).filter(
      (name) => values[name as keyof typeof OPTIONS] === undefined,
    );
    throw new UsageError(`Missing ${missing.map((name) => `--${name}`).join(", ")}`);
  }
  const manifest = resolve(casesPath);
  const paths = readJson(manifest) as { stage: string; path: string }[];
  if (
    !Array.isArray(paths) ||
    paths.some(
      (entry) => !entry || typeof entry.path !== "string" || typeof entry.stage !== "string",
    )
  ) {
    throw new Error("Cases manifest must be an array of {stage, path} entries");
  }
  const cases = paths.map(
    ({ path, stage }) =>
      ({
        ...(readJson(resolve(dirname(manifest), path)) as object),
        stage,
      }) as SavedTuningCase,
  );
  const structural = readJson(structuralPath) as PlayabilityReport;
  writeTuningOutputs(prefix, assessTuning({ structural }, cases));
  return 0;
}
runMain(import.meta.url, HELP, tuningCli);
