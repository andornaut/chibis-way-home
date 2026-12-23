import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it, vi } from "vitest";

import {
  choiceOption,
  commandFailure,
  numberOption,
  parseCommand,
  parseOptions,
  replaceFiles,
  requiredOption,
  UsageError,
} from "./command.ts";

const OPTIONS = { fast: { type: "boolean" }, move: { type: "string" } } as const;

describe("parseOptions", () => {
  it.each([
    [[], {}],
    [["--fast"], { fast: true }],
    [["--no-fast"], { fast: false }],
    [["--move=-1"], { move: "-1" }],
    [["-h"], { help: true }],
  ])("reads %j as %j", (args, values) => {
    expect(parseOptions(OPTIONS, args)).toEqual(values);
  });

  it.each([
    [["--fast", "true"], "Unexpected argument"],
    [["--slow"], "Unknown option"],
    [["--move"], "argument missing"],
    [["--move", "-1"], "ambiguous"],
    [["--move", " "], "--move needs a value"],
    [["--move", "1", "--move", "0"], "Repeated option --move"],
    [["--fast", "--no-fast"], "Repeated option --fast"],
  ])("rejects %j as a usage error", (args, message) => {
    const parse = () => parseOptions(OPTIONS, args);
    expect(parse).toThrow(UsageError);
    expect(parse).toThrow(message);
  });
});

it("names a rejected value and what is allowed", () => {
  expect(() => choiceOption("simulation profile", ["quick", "validation"], "fast")).toThrow(
    "Unknown simulation profile fast; allowed: quick, validation",
  );
  expect(() => numberOption("runs", "two")).toThrow("--runs takes a number, not two");
});

describe("parseOptions with a multiple option", () => {
  const options = { zone: { multiple: true, type: "string" } } as const;

  it("collects each value of a repeated multiple option", () => {
    expect(parseOptions(options, ["--zone", "a", "--zone", "b"])).toEqual({ zone: ["a", "b"] });
  });

  it("still refuses an empty value", () => {
    expect(() => parseOptions(options, ["--zone", "a", "--zone="])).toThrow("--zone needs a value");
  });
});

describe("parseCommand", () => {
  const commands = {
    certify: { all: { type: "boolean" } },
    verify: { seed: { type: "string" } },
  } as const;

  it("parses a command's options against its own table", () => {
    expect(parseCommand(commands, ["verify", "--seed", "s"])).toEqual({
      command: "verify",
      values: { seed: "s" },
    });
    expect(parseCommand(commands, ["certify", "-h"]).values).toEqual({ help: true });
    expect(parseCommand(commands, ["--help"])).toEqual({
      command: undefined,
      values: { help: true },
    });
  });

  it.each([
    [["verify", "--all"], "Unknown option '--all'"],
    [["certify", "--seed", "s"], "Unknown option '--seed'"],
    [[], "Unknown command (none); allowed: certify, verify"],
    [["prove"], "Unknown command prove"],
    [["--seed", "s", "verify"], "Unknown command --seed"],
    [["toString"], "Unknown command toString"],
  ])("rejects %j as a usage error", (args, message) => {
    const parse = () => parseCommand(commands, args);
    expect(parse).toThrow(UsageError);
    expect(parse).toThrow(message);
  });
});

it("names an option that was left out", () => {
  expect(requiredOption("out", "file")).toBe("file");
  expect(() => requiredOption("out", undefined)).toThrow(UsageError);
  expect(() => requiredOption("out", undefined)).toThrow("Missing --out");
});

it("exits 2 for a usage error, with the usage, and for any other error, without it", () => {
  const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  try {
    expect(commandFailure("USAGE", new UsageError("bad flag"))).toBe(2);
    expect(error).toHaveBeenLastCalledWith("bad flag\n\nUSAGE");
    expect(commandFailure("USAGE", new Error("no such file"))).toBe(2);
    expect(error).toHaveBeenLastCalledWith("no such file");
  } finally {
    error.mockRestore();
  }
});

describe("replaceFiles", () => {
  const folder = () => {
    const root = mkdtempSync(join(tmpdir(), "replace-files-"));
    writeFileSync(join(root, "a.json"), "old a");
    writeFileSync(join(root, "b.json"), "old b");
    return { root, url: (name: string) => pathToFileURL(join(root, name)) };
  };

  it("replaces every file and leaves nothing beside them", () => {
    const { root, url } = folder();
    replaceFiles([
      [url("a.json"), "new a"],
      [url("b.json"), "new b"],
    ]);
    expect(readdirSync(root).sort()).toEqual(["a.json", "b.json"]);
    expect(readFileSync(join(root, "a.json"), "utf8")).toBe("new a");
    expect(readFileSync(join(root, "b.json"), "utf8")).toBe("new b");
  });

  it("restores the files already replaced when a later one cannot be", () => {
    const { root, url } = folder();
    // A folder that holds a file cannot be replaced by a file.
    mkdirSync(join(root, "c.json"));
    writeFileSync(join(root, "c.json", "kept"), "");
    expect(() =>
      replaceFiles([
        [url("a.json"), "new a"],
        [url("b.json"), "new b"],
        [url("c.json"), "new c"],
      ]),
    ).toThrow();
    expect(readdirSync(root).sort()).toEqual(["a.json", "b.json", "c.json"]);
    expect(readFileSync(join(root, "a.json"), "utf8")).toBe("old a");
    expect(readFileSync(join(root, "b.json"), "utf8")).toBe("old b");
  });
});
