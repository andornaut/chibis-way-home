import type { ZoneRecipe } from "../../data/types/index.ts";
import {
  assembleStage,
  chunkOf,
  eligibleChunks,
  type NothingFits,
  type PlannedAssembly,
  recipeChunkPool,
} from "./assemble.ts";
import type { ChunkLibrary, StageAssemblyContext } from "./assemblyContext.ts";

// The seam steps every run of the zone key's recipe takes, each as its sources: the pool chunks
// able to make it, in pool order. Judged on seam rows alone. A run is a walk over seam rows from
// the start's exit row to the finish's entry row, each chunk one step from its entry row to its
// exit row. A stage with an arena also walks to the arena's entry row, through one of its
// approach predecessors when it names them, and on from the arena's exit row. A step is required
// when such a walk exists with its chunks and none without them, such as each step of a single
// loop of rows and the chain that reaches an arena's approach. Its sources are those of its
// chunks that alone restore a walk: all of them, or only the approach predecessors where the step
// leads into the arena. Lengths, slots, encounters and maxPerZone are ignored, so every run
// holds a source of every step named. The cost is one pass over the pool for each step and each
// chunk of a required one.
export function requiredSteps(
  library: ChunkLibrary,
  key: string,
  recipe: ZoneRecipe,
): readonly (readonly string[])[] {
  const arenaId = library.arenas?.[key];
  const arena = arenaId === undefined ? undefined : chunkOf(library, arenaId);
  const predecessors = recipe.arenaApproach?.predecessors;
  const start = chunkOf(library, recipe.start);
  const finish = chunkOf(library, recipe.finish);
  // An arena's run draws only chunks without encounters (arenaRun).
  const steps = eligibleChunks(library, recipe, recipeChunkPool(library, recipe)).flatMap((id) => {
    const { encounters, entry, exit } = chunkOf(library, id);
    return arena !== undefined && (id === arenaId || encounters > 0)
      ? []
      : [{ entryRow: entry.row, exitRow: exit.row, id }];
  });
  type Step = (typeof steps)[number];
  // Whether the caps alone make a run: they join and fill the least length.
  const bare =
    recipe.start !== recipe.finish &&
    start.exit.row === finish.entry.row &&
    start.cols + finish.cols >= recipe.length.min - (arena?.cols ?? 0);
  // The rows a walk from row reaches, or with backward the rows a walk reaches row from.
  const reach = (walk: readonly Step[], backward: boolean, row: number) => {
    const rows = new Set([row]);
    for (let grew = true; grew;) {
      grew = false;
      for (const { entryRow, exitRow } of walk) {
        const [from, to] = backward ? [exitRow, entryRow] : [entryRow, exitRow];
        if (rows.has(from) && !rows.has(to)) {
          rows.add(to);
          grew = true;
        }
      }
    }
    return rows;
  };
  const fits = (walk: readonly Step[]) => {
    const fromStart = reach(walk, false, start.exit.row);
    const toFinish = reach(walk, true, finish.entry.row);
    if (
      !bare &&
      !walk.some(({ entryRow, exitRow }) => fromStart.has(entryRow) && toFinish.has(exitRow))
    ) {
      return false;
    }
    if (arena === undefined) {
      return true;
    }
    return (
      toFinish.has(arena.exit.row) &&
      (predecessors === undefined
        ? fromStart.has(arena.entry.row)
        : walk.some(
            ({ entryRow, exitRow, id }) =>
              predecessors.includes(id) && fromStart.has(entryRow) && exitRow === arena.entry.row,
          ))
    );
  };
  if (!fits(steps)) {
    return [];
  }
  const sharing = new Map<string, Step[]>();
  for (const step of steps) {
    const rows = `${step.entryRow}>${step.exitRow}`;
    sharing.set(rows, [...(sharing.get(rows) ?? []), step]);
  }
  return [...sharing.values()].flatMap((members) => {
    const others = steps.filter((step) => !members.includes(step));
    if (fits(others)) {
      return [];
    }
    const sources = members.filter((member) => fits([...others, member])).map(({ id }) => id);
    return sources.length > 0 ? [sources] : [];
  });
}

// The avoided chunks the narrowed pool of the zone key's recipe keeps: for each required step
// (requiredSteps) whose every source is avoided, the source avoided least recently, which is the
// one whose newest entry is oldest, the lowest id among equals.
function keptSources(
  library: ChunkLibrary,
  avoid: AvoidEntries,
  key: string,
  recipe: ZoneRecipe,
): ReadonlySet<string> {
  // The index of the newest entry that names each avoided chunk.
  const newest = new Map<string, number>();
  for (const [index, entry] of avoid.entries()) {
    for (const id of entry) {
      if (!newest.has(id)) {
        newest.set(id, index);
      }
    }
  }
  const kept = new Set<string>();
  for (const sources of requiredSteps(library, key, recipe)) {
    if (sources.every((id) => newest.has(id))) {
      kept.add(
        sources.reduce((oldest, id) => {
          const order = newest.get(id)! - newest.get(oldest)!;
          return order > 0 || (order === 0 && id < oldest) ? id : oldest;
        }),
      );
    }
  }
  return kept;
}

// Whether a stage's avoided chunks were left out of its plan ("honoured"), or no assembly fitted
// without them and every pool was used whole ("fallback").
export type Avoidance = "fallback" | "honoured";

// The chunks to avoid: the middle chunk ids of a zone's recent stage entries, one list an entry,
// newest first.
export type AvoidEntries = readonly (readonly string[])[];

// A zone assembled with chunks to avoid, or that nothing fits even with every pool whole.
type AvoidingAssembly = NothingFits | (PlannedAssembly & { readonly avoidance: Avoidance });

// assembleStage, first with the avoided chunks left out of the middle pool, then, when no
// assembly fits without them, with the pool whole. Where every source of a step the recipe
// cannot do without is avoided, the pool keeps the one avoided least recently (keptSources), so
// a step with one source always keeps it and a step with several takes them in turn.
// Deterministic in (seed, avoid). Recency across stages passes
// the zone's recent stage entries; no entry, or none that names a chunk, assembles as
// assembleStage and counts as honoured. Only the outcome that nothing fits falls back: a narrowed
// pool that is no valid pool, or nothing fitting the narrowed pools. Errors are thrown on.
export function assembleZoneAvoiding(
  library: StageAssemblyContext,
  avoid: AvoidEntries,
  seed: number,
  key: string,
  recipe: ZoneRecipe,
): AvoidingAssembly {
  const avoided = new Set(avoid.flat());
  const whole = (avoidance: Avoidance): AvoidingAssembly => {
    const assembly = assembleStage(library, seed, key, recipe);
    return assembly.outcome === "planned" ? { ...assembly, avoidance } : assembly;
  };
  if (avoided.size === 0) {
    return whole("honoured");
  }
  const kept = keptSources(library, avoid, key, recipe);
  const chunks = recipeChunkPool(library, recipe).filter((id) => !avoided.has(id) || kept.has(id));
  const honoured =
    chunks.length > 0 ? assembleStage(library, seed, key, { ...recipe, chunks }) : undefined;
  return honoured?.outcome === "planned"
    ? { ...honoured, avoidance: "honoured" }
    : whole("fallback");
}
