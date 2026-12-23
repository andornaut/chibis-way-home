import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { expect, it } from "vitest";

import type { CertifiedChunks } from "../data/types/index.ts";

const cli = fileURLToPath(new URL("./chunkPairs.ts", import.meta.url));
const certificate = fileURLToPath(new URL("../data/certified/industrial.json", import.meta.url));

it("refuses source output and selection flags on the broad certify command before any proof runs", () => {
  const before = readFileSync(certificate, "utf8");
  const rejected = spawnSync(
    process.execPath,
    [
      cli,
      "propose",
      "--zone",
      "industrial",
      "--id",
      "unknown",
      "--profile",
      "ordinary",
      "--out",
      certificate,
    ],
    { encoding: "utf8" },
  );
  expect(rejected.status).toBe(2);
  expect(rejected.stderr).toContain("within the scratch directory");
  expect(rejected.stderr).not.toContain("proved ");
  expect(readFileSync(certificate, "utf8")).toBe(before);
  const broad = spawnSync(process.execPath, [cli, "certify", "--id", "unknown"], {
    encoding: "utf8",
  });
  expect(broad.status).toBe(2);
  expect(broad.stderr).toContain("Unknown option '--id'");
  expect(broad.stderr).not.toContain("to prove");
});

function fixture(worker?: readonly string[]) {
  const root = mkdtempSync(join(tmpdir(), "pair-proposal-"));
  for (const name of ["src", "public", "package.json"]) {
    cpSync(resolve(name), join(root, name), { recursive: true });
  }
  symlinkSync(resolve("node_modules"), join(root, "node_modules"), "dir");
  const trap = join(root, "worker-trap.cjs");
  writeFileSync(
    trap,
    [
      "// CLEANUP (added 2026-11-13): This worker trap expires with the isolated test scratch.",
      'const workers = require("node:worker_threads");',
      ...(worker ?? [
        'workers.Worker = class { constructor() { throw new Error("Native worker forbidden by fixture"); } };',
      ]),
      'require("node:module").syncBuiltinESMExports();',
    ].join("\n"),
  );
  return {
    root,
    run: (args: readonly string[], timeout = 5000) =>
      spawnSync(
        process.execPath,
        ["--require", trap, join(root, "src/tools/chunkPairs.ts"), ...args],
        { cwd: root, encoding: "utf8", timeout },
      ),
  };
}

it("rejects a new checkout file even when the checkout is inside the scratch directory", () => {
  const { root, run } = fixture();
  const out = join(root, "new-proposal.json");
  const rejected = run([
    "propose",
    "--zone",
    "industrial",
    "--id",
    "unknown",
    "--profile",
    "ordinary",
    "--out",
    out,
  ]);
  expect(rejected.status).toBe(2);
  expect(rejected.stderr).toContain("outside the checkout");
  expect(rejected.stderr).not.toContain("Native worker forbidden");
  expect(existsSync(out)).toBe(false);
});

it("rejects an unknown reused profile before constructing native workers or writing certificates", () => {
  const { root, run } = fixture();
  const file = join(root, "src/data/certified/blue.json");
  const list = JSON.parse(readFileSync(file, "utf8"));
  list.entries[0].proof = null;
  const before = JSON.stringify(list);
  writeFileSync(file, before);
  const rejected = run(["certify", "--zone", "blue"]);
  expect(rejected.status).not.toBe(0);
  expect(rejected.stderr).toContain("Unknown ordinary proof profile");
  expect(rejected.stderr).not.toContain("Native worker forbidden");
  expect(readFileSync(file, "utf8")).toBe(before);
});

it("reports a selected legacy no-cross failure in scratch and never writes the source certificate", () => {
  const id = "apartment-tall-warned-vent-terrace";
  const problem = "penthouse empty: crossed no-cross 1,2";
  const { root, run } = fixture([
    'const { EventEmitter } = require("node:events");',
    "workers.Worker = class extends EventEmitter {",
    "  postMessage(job) {",
    `    if (job.id !== ${JSON.stringify(id)} || job.proof?.kind !== "ordinary") throw Error("Unexpected job");`,
    '    setImmediate(() => this.emit("message", {',
    `      problems: [${JSON.stringify(problem)}], proof: job.proof, trace: "0000000000000000:1", work: 1,`,
    "    }));",
    "  }",
    "  async terminate() {}",
    "};",
  ]);
  const file = join(root, "src/data/certified/apartment.json");
  const list = JSON.parse(readFileSync(file, "utf8")) as CertifiedChunks;
  const entries = list.entries.map((entry) => {
    if (entry.id !== id) {
      return entry;
    }
    const legacy = { ...entry };
    delete legacy.proof;
    return legacy;
  });
  const before = JSON.stringify({ ...list, entries });
  writeFileSync(file, before);
  const out = join(tmpdir(), `${basename(root)}-blocked.json`);
  const result = run([
    "propose",
    "--zone",
    "apartment",
    "--id",
    id,
    "--profile",
    "ordinary",
    "--reprove-existing",
    "--out",
    out,
  ]);
  expect(result.status, result.stderr).toBe(1);
  const blocked = JSON.parse(readFileSync(out, "utf8"));
  expect(blocked).toMatchObject({
    error: expect.stringContaining(problem),
    selected: [{ id, previous: { id, kind: "single" }, proof: { problems: [problem] } }],
    status: "blocked",
  });
  expect(blocked).not.toHaveProperty("proposed");
  expect(readFileSync(file, "utf8")).toBe(before);
  expect(run(["certify", "--reprove-existing"]).stderr).toContain(
    "Unknown option '--reprove-existing'",
  );
});

it("rejects conflicting selection modes and rejects new-single on broad commands", () => {
  const { root, run } = fixture();
  const out = join(tmpdir(), `${basename(root)}-conflict.json`);
  const conflict = run([
    "propose",
    "--zone",
    "apartment",
    "--id",
    "apartment-tall-warned-vent-terrace",
    "--profile",
    "ordinary",
    "--new-single",
    "--reprove-existing",
    "--out",
    out,
  ]);
  expect(conflict.status).toBe(2);
  expect(conflict.stderr).toContain("at most one selection mode");
  expect(conflict.stderr).not.toContain("Native worker forbidden");
  expect(existsSync(out)).toBe(false);
  const broad = run(["certify", "--new-single"]);
  expect(broad.status).toBe(2);
  expect(broad.stderr).toContain("Unknown option '--new-single'");
});

it.each([
  [["verify", "--all"], "Unknown option '--all'"],
  [["verify", "--sample-ms", "0"], "--sample-ms takes a positive number of milliseconds, not 0"],
  [["verify", "--sample-ms="], "--sample-ms needs a value"],
])("refuses %j as a usage error before any proof runs", (args, message) => {
  const refused = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  expect(refused.status).toBe(2);
  expect(refused.stderr).toContain(message);
  expect(refused.stderr).toContain("Usage:");
  expect(refused.stderr).not.toContain("proved ");
});

it("fails a verify whose requested sample proves no entry", () => {
  const { run } = fixture([
    'const { EventEmitter } = require("node:events");',
    "workers.Worker = class extends EventEmitter {",
    '  postMessage() { throw Error("No proof fits a 1 ms sample"); }',
    "  async terminate() {}",
    "};",
  ]);
  const result = run(["verify", "--zone", "blue", "--sample-ms", "1"], 60_000);
  expect(result.stderr).toContain("The sample proved none of");
  expect(result.status).toBe(2);
}, 60_000);

it("starts the sample's clock after the proofs of a changed set that outlasts it", () => {
  const blue = JSON.parse(
    readFileSync(new URL("../data/certified/blue.json", import.meta.url), "utf8"),
  ) as CertifiedChunks;
  const changed = blue.entries.length + (blue.arenas?.length ?? 0);
  // Each fake proof answers with its recorded result after 60 ms, so the changed set takes
  // longer than the 400 ms sample on four workers.
  const sampleMs = 400;
  expect((changed * 60) / 4).toBeGreaterThan(sampleMs);
  const { root, run } = fixture([
    'const { EventEmitter } = require("node:events");',
    'const { readFileSync } = require("node:fs");',
    "workers.Worker = class extends EventEmitter {",
    "  postMessage({ arena, id, zone }) {",
    '    const file = "src/data/certified/" + zone + ".json";',
    '    const list = JSON.parse(readFileSync(file, "utf8"));',
    "    const entry = (arena ? list.arenas : list.entries).find((found) => found.id === id);",
    "    const proof = { work: 1, ...entry, evidence: [], problems: [] };",
    '    setTimeout(() => this.emit("message", proof), 60);',
    "  }",
    "  async terminate() {}",
    "};",
  ]);
  const git = (...args: readonly string[]) =>
    spawnSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.invalid", ...args], {
      cwd: root,
      encoding: "utf8",
    });
  expect(git("init", "--quiet").status).toBe(0);
  expect(git("commit", "--quiet", "--allow-empty", "--message", "base").status).toBe(0);
  const result = run(
    ["verify", "--zone", "blue", "--changed-since", "HEAD", "--sample-ms", String(sampleMs)],
    60_000,
  );
  expect(result.stderr).toContain(`proving ${changed} entries changed since HEAD`);
  expect(result.stderr).toMatch(/sampled [1-9]\d* of /);
  expect(result.stdout).toBe("");
  expect(result.status).toBe(0);
}, 60_000);

// Runs recertify in a fixture whose fake proofs answer with their recorded results, but for the
// one fault, and reports the run and whether any list or its folder changed.
function recertifyWith(fault: { readonly id: string; readonly kind: "problem" | "trace" }) {
  const certified = fileURLToPath(new URL("../data/certified", import.meta.url));
  const files = readdirSync(certified).filter((name) => name.endsWith(".json"));
  const { root, run } = fixture([
    'const { EventEmitter } = require("node:events");',
    'const { readFileSync } = require("node:fs");',
    'const passed = { problems: [], status: "passed" };',
    "const evidence = {",
    "  challenge: passed, functional: { evade: passed, pathOut: passed, requiredRoutes: passed },",
    "  static: passed,",
    "};",
    `const fault = ${JSON.stringify(fault)};`,
    "workers.Worker = class extends EventEmitter {",
    "  postMessage({ arena, id, zone }) {",
    '    const file = "src/data/certified/" + zone + ".json";',
    '    const list = JSON.parse(readFileSync(file, "utf8"));',
    "    const found = (arena ? list.arenas : list.entries).find((other) => other.id === id);",
    '    const changed = id === fault.id && fault.kind === "trace";',
    '    const problems = id === fault.id && fault.kind === "problem" ? ["no way out"] : [];',
    "    const proof = arena",
    '      ? { evidence, hash: found.hash, problems, trace: "0000000000000000:1", work: 1 }',
    "      : { problems, proof: found.proof, work: found.work,",
    '          trace: changed ? "0000000000000000:" + found.work : found.trace };',
    '    setImmediate(() => this.emit("message", proof));',
    "  }",
    "  async terminate() {}",
    "};",
  ]);
  const path = (name: string) => join(root, "src/data/certified", name);
  // A list whose input hash a clean run would rewrite.
  const stale = files.find((name) => name !== "blue.json")!;
  writeFileSync(
    path(stale),
    readFileSync(path(stale), "utf8").replace(
      /"data": "[a-f0-9]{16}"/,
      '"data": "0000000000000000"',
    ),
  );
  const read = () => files.map((name) => readFileSync(path(name), "utf8"));
  const before = read();
  const result = run(["recertify"], 60_000);
  return {
    result,
    untouched:
      read().every((contents, index) => contents === before[index]) &&
      readdirSync(path("")).sort().join() === readdirSync(certified).sort().join(),
  };
}

it("recertify names a changed trace or a rejected arena, exits 1 and leaves every list as it was", () => {
  const blue = JSON.parse(
    readFileSync(new URL("../data/certified/blue.json", import.meta.url), "utf8"),
  ) as CertifiedChunks;
  const entry = blue.entries[0]!;
  const arena = blue.arenas[0]!;
  for (const [fault, named] of [
    [{ id: entry.id, kind: "trace" }, `blue/${entry.id}: trace changed from ${entry.trace} to `],
    [{ id: arena.id, kind: "problem" }, `blue/${arena.id}: incomplete native proof: no way out`],
  ] as const) {
    const { result, untouched } = recertifyWith(fault);
    expect(result.stdout).toContain(named);
    expect(result.stdout).toContain("No list written");
    expect(result.status).toBe(1);
    expect(untouched).toBe(true);
  }
}, 120_000);
