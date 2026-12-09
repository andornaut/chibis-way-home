// Deterministic agent traces: a canonical text form for each tick and a compact running hash.
// Equal hashes prove equal per-tick output; a retained trace locates the first divergent tick.
import { fnv1a64Hasher } from "@andornaut/game-kit/runtime/fnv1a64";

// The kit's FNV-1a 64 over UTF-8 bytes, which the trace hashes and certificates are written in.
export { fnv1a64 } from "@andornaut/game-kit/runtime/fnv1a64";

// Names a shared reference (such as a layout object) instead of serializing it again.
type TraceReference = (value: object) => string | undefined;

const PLAIN = new Set([Object.prototype, null]);

// Non-JSON values use #-prefixed tags, which no JSON value can produce.
function canonicalNumber(value: number): string {
  if (Number.isNaN(value)) {
    return "#NaN";
  }
  if (!Number.isFinite(value)) {
    return value > 0 ? "#Infinity" : "#-Infinity";
  }
  return Object.is(value, -0) ? "-0" : String(value);
}

// Keys are sorted and undefined members are omitted, so construction order is not observable.
// Undefined array entries and holes are both #undefined.
export function canonicalTrace(reference: TraceReference, value: unknown): string {
  const open = new Set<object>();
  const write = (item: unknown): string => {
    if (item === null) {
      return "null";
    }
    switch (typeof item) {
      case "boolean":
        return item ? "true" : "false";
      case "number":
        return canonicalNumber(item);
      case "string":
        return JSON.stringify(item);
      case "undefined":
        return "#undefined";
      case "object":
        break;
      default:
        throw new Error(`Untraceable ${typeof item} value`);
    }
    const named = reference(item);
    if (named !== undefined) {
      return `@${JSON.stringify(named)}`;
    }
    if (open.has(item)) {
      throw new Error("Cyclic trace value");
    }
    open.add(item);
    let text: string;
    if (Array.isArray(item)) {
      const entries: string[] = [];
      for (let index = 0; index < item.length; index++) {
        entries.push(write(item[index]));
      }
      text = `[${entries.join(",")}]`;
    } else if (PLAIN.has(Object.getPrototypeOf(item))) {
      const record = item as Readonly<Record<string, unknown>>;
      text = `{${Object.keys(record)
        .filter((key) => record[key] !== undefined)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${write(record[key])}`)
        .join(",")}}`;
    } else {
      throw new Error("Untraceable class instance");
    }
    open.delete(item);
    return text;
  };
  return write(value);
}

export interface TraceRecorder {
  readonly hash: () => string;
  readonly lines: () => readonly string[] | undefined;
  readonly record: (line: string) => void;
  readonly ticks: () => number;
}

// The running digest covers each recorded line followed by a newline byte.
export function traceRecorder({ retain }: { readonly retain: boolean }): TraceRecorder {
  const hasher = fnv1a64Hasher();
  let ticks = 0;
  const kept: string[] | undefined = retain ? [] : undefined;
  return {
    hash: () => `${hasher.digest()}:${ticks}`,
    lines: () => kept,
    record: (line) => {
      hasher.feedText(line);
      hasher.feed(10);
      ticks++;
      kept?.push(line);
    },
    ticks: () => ticks,
  };
}
