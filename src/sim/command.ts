import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

// A command-line mistake: commandFailure prints it and the usage to stderr.
export class UsageError extends Error {}

type OptionTypes = Readonly<
  Record<string, { readonly multiple?: true; readonly type: "boolean" | "string" }>
>;
type OptionValues<T extends OptionTypes> = {
  readonly [Name in keyof T]?: T[Name]["type"] extends "boolean"
    ? boolean
    : T[Name] extends { readonly multiple: true }
      ? string[]
      : string;
} & { readonly help?: boolean };

// Parses args against options, each named without its leading dashes, plus -h and --help. A
// boolean is set by its presence and cleared by --no-<name>; a string value starting with a dash
// is passed as --name=<value>; a multiple option collects each value it is given. An unknown or
// empty option, a repeated option that is not multiple or a positional argument is a usage error.
export function parseOptions<T extends OptionTypes>(
  options: T,
  args: readonly string[],
): OptionValues<T> {
  let parsed;
  try {
    parsed = parseArgs({
      allowNegative: true,
      args: [...args],
      options: { ...options, help: { short: "h", type: "boolean" } },
      strict: true,
      tokens: true,
    });
  } catch (error) {
    throw new UsageError(error instanceof Error ? error.message : String(error));
  }
  const seen = new Set<string>();
  for (const token of parsed.tokens) {
    if (token.kind !== "option") {
      continue;
    }
    if (seen.has(token.name) && !options[token.name]?.multiple) {
      throw new UsageError(`Repeated option --${token.name}`);
    }
    seen.add(token.name);
    if (options[token.name]?.type === "string" && (token.value ?? "").trim() === "") {
      throw new UsageError(`--${token.name} needs a value`);
    }
  }
  return parsed.values as OptionValues<T>;
}

type ParsedCommand<T extends Readonly<Record<string, OptionTypes>>> = {
  [Name in keyof T]: { readonly command: Name; readonly values: OptionValues<T[Name]> };
}[keyof T];

// The command args start with and its options, parsed against that command's own table, so an
// option of another command is unknown. Without a command, -h or --help alone asks for help;
// anything else is a usage error.
export function parseCommand<T extends Readonly<Record<string, OptionTypes>>>(
  commands: T,
  args: readonly string[],
): ParsedCommand<T> | { readonly command: undefined; readonly values: { readonly help: true } } {
  const [command, ...rest] = args;
  if (command !== undefined && Object.hasOwn(commands, command)) {
    return { command, values: parseOptions(commands[command]!, rest) } as never;
  }
  if ((command === "-h" || command === "--help") && rest.length === 0) {
    return { command: undefined, values: { help: true } };
  }
  throw new UsageError(
    `Unknown command ${command ?? "(none)"}; allowed: ${Object.keys(commands).join(", ")}`,
  );
}

// The option's value; a usage error names an option that was left out.
export function requiredOption(name: string, value: string | undefined): string {
  if (value === undefined) {
    throw new UsageError(`Missing --${name}`);
  }
  return value;
}

// The number value holds; a usage error names a value that is not a finite number.
export function numberOption(name: string, value: string): number {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new UsageError(`--${name} takes a number, not ${value}`);
  }
  return number;
}

// Value, when it is one of allowed; a usage error names any other value and lists allowed.
export function choiceOption<T extends string>(
  what: string,
  allowed: readonly T[],
  value: string,
): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new UsageError(`Unknown ${what} ${value}; allowed: ${allowed.join(", ")}`);
  }
  return value as T;
}

// The parsed JSON file at path; an error names the file and the cause.
export function readJson(path: string | URL): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`Cannot read ${String(path)}: ${String(error)}`, { cause: error });
  }
}

// Replaces every file with its new contents, or leaves every one as it was: each is written
// beside its target first, and a failed replacement restores the targets already replaced.
export function replaceFiles(files: readonly (readonly [path: URL, contents: string])[]): void {
  const pending = files.map(([path, contents]) => ({
    contents,
    path,
    scratch: new URL(`${path.href}.${process.pid}.new`),
  }));
  const replaced: { path: URL; previous: string | undefined }[] = [];
  try {
    for (const { contents, scratch } of pending) {
      writeFileSync(scratch, contents, { flag: "wx" });
    }
    for (const { path, scratch } of pending) {
      const previous = existsSync(path) ? readFileSync(path, "utf8") : undefined;
      renameSync(scratch, path);
      replaced.push({ path, previous });
    }
  } catch (error) {
    for (const { path, previous } of replaced) {
      if (previous === undefined) {
        rmSync(path, { force: true });
      } else {
        writeFileSync(path, previous);
      }
    }
    for (const { scratch } of pending) {
      rmSync(scratch, { force: true });
    }
    throw error;
  }
}

// Prints why a command could not run and returns its exit status, 2: a UsageError with the
// usage, any other error as its message alone, without a stack trace.
export function commandFailure(usage: string, error: unknown): number {
  const message = error instanceof Error ? error.message : String(error);
  console.error(error instanceof UsageError ? `${message}\n\n${usage}` : message);
  return 2;
}

// Runs cli on this process's arguments when moduleUrl is the script Node was started with, and
// exits with the status cli returns: 0, or 1 when the check it ran failed. An error exits 2
// through commandFailure.
export function runMain(
  moduleUrl: string,
  usage: string,
  cli: (args: readonly string[]) => number,
): void {
  const script = process.argv[1];
  if (script === undefined || resolve(script) !== fileURLToPath(moduleUrl)) {
    return;
  }
  try {
    process.exitCode = cli(process.argv.slice(2));
  } catch (error) {
    process.exitCode = commandFailure(usage, error);
  }
}
