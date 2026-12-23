// Certify, verify and report each zone's middle chunks and arenas (src/data/certified/<zone>.json),
// every arena proved on every certify and sampled by verify. Run in
// the check container with no network: `npm run pairs -- <command>`. Proofs run on at most four
// worker threads, longest recorded work first; output is sorted and holds no timings, so it is
// identical for any worker count or machine.
import { execFileSync } from "node:child_process";
import {
  closeSync,
  existsSync,
  fsyncSync,
  openSync,
  readFileSync,
  realpathSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { ARENAS } from "../data/arenas/index.ts";
import type {
  CertifiedArena,
  CertifiedChunks,
  CertifiedEntry,
  ZoneKey,
} from "../data/types/index.ts";
import {
  commandFailure,
  numberOption,
  parseCommand,
  readJson,
  replaceFiles,
  requiredOption,
  type RunResult,
  UsageError,
} from "../sim/index.ts";
import {
  approachStages,
  ARENA_COST,
  type Candidate,
  canonicalApproachTrace,
  canonicalColdEncounter,
  certificateFeasibilityProblems,
  certifiedArena,
  completeArenaApproachQualification,
  completeCurrentListProposal,
  completePairProposal,
  CURRENT_LIST_HEAP,
  type CurrentListResult,
  dataHash,
  distinctLayouts,
  entryOf,
  feasibilityProblems,
  GAME_CONTEXT,
  hashOf,
  layoutOf,
  newEntryProofProfile,
  ORDINARY_PROOF_PROFILE,
  prepareCurrentListProposal,
  preparePairProposal,
  type ProofJob,
  proofsHash,
  proveAll,
  type proveArena,
  recertifiedLists,
  routeHash,
  structuralProblems,
  verifyArenas,
  verifyStructure,
  zoneArenas,
  zoneCandidates,
  ZONES,
} from "../testing/index.ts";

const DEFAULT_SAMPLE_MS = 20_000;

const USAGE = `Usage:
  npm run pairs -- certify [--zone ZONE]... [--all]
      prove every candidate of each zone (all zones by default) and write its certified list;
      entries whose layout and route are unchanged keep their proofs unless --all or the proofs
      hash changed; every arena of the zone is proved: its static checks, required route, path
      out and evade playtest
  npm run pairs -- verify [--zone ZONE]... [--changed-since REF] [--sample-ms N] [--seed S]
      check every list's input hashes and structure against the tree, fully prove entries that
      differ from REF's lists (needs git), then prove a sample ordered by S (the lists' input
      hashes by default), starting only proofs whose recorded work fits within N ms of the start
      (above 0, default ${DEFAULT_SAMPLE_MS}); a sample that proves no entry cannot pass
  npm run pairs -- propose --zone ZONE --id ID... --profile ordinary --out SCRATCH_PATH
      [--reprove-existing | --new-single]
      write a scratch ordinary proposal for selected new pairs, new singles or legacy entries only
  npm run pairs -- qualify-approach --zone ZONE --stage STAGE --input PENDING_CERTIFICATE
      --result CANONICAL_RESULT --trace CANONICAL_RAW_TRACE --out SCRATCH_PATH
      record existing canonical cold-encounter evidence against the explicit pending certificate;
      validate the complete result and write exclusively; never simulate
  npm run pairs -- propose-current --out SCRATCH_PATH
      reprove only the current lists and their recorded profiles and arenas;
      write scratch evidence, blocking any missing, failed or changed proof
  npm run pairs -- recertify
      after a dependency or behaviour change, reprove exactly the current lists (every recorded
      entry with its profile, every arena), renew each certified arena approach from its
      canonical cold encounter and write every list; a missing, failed or changed proof names
      itself and no list is written; never admits or drops an entry (certify does)
  npm run pairs -- report [--zone ZONE]... --out PATH
      write rejections, grade and encounter counts and distinct layouts per zone; refuses an
      existing PATH
Exits 1 when a proof or check fails, and 2 on a usage error or when the command cannot run.`;

// An entry verify proves: a pair or single, or an arena.
type Target =
  | { readonly entry: CertifiedEntry; readonly zone: ZoneKey }
  | { readonly entry: CertifiedArena; readonly zone: ZoneKey };
type ArenaResult = ReturnType<typeof proveArena>;
const listUrl = (zone: ZoneKey) => new URL(`../data/certified/${zone}.json`, import.meta.url);

function readList(zone: ZoneKey): CertifiedChunks | undefined {
  const url = listUrl(zone);
  return existsSync(url) ? (readJson(url) as CertifiedChunks) : undefined;
}

// Writes the lists, every one or none. A list keeps the layout its file has: objects one field
// to a line where the file reads that way, else on one line where they fit.
async function writeLists(lists: readonly CertifiedChunks[]): Promise<void> {
  const prettier = await import("prettier");
  const files = lists.map(async (list) => {
    const path = listUrl(list.zone);
    const options = { ...(await prettier.resolveConfig(path)), filepath: path.pathname };
    const format = (value: unknown, indent?: number) =>
      prettier.format(JSON.stringify(value, null, indent), options);
    const previous = existsSync(path) ? readFileSync(path, "utf8") : undefined;
    const spread = previous !== undefined && (await format(JSON.parse(previous), 2)) === previous;
    return [path, await format(list, spread ? 2 : undefined)] as const;
  });
  replaceFiles(await Promise.all(files));
}

const ENCOUNTER_COST = 1_000_000;
const costOf = (candidate: Candidate, previous: CertifiedEntry | undefined) =>
  previous?.work ?? (candidate.chunk.encounters > 0 ? ENCOUNTER_COST : 0);

async function certify(zones: readonly ZoneKey[], all: boolean): Promise<number> {
  const proofs = proofsHash();
  const plans = zones.map((zone) => {
    const { candidates, rejected } = zoneCandidates(GAME_CONTEXT, zone);
    for (const { id, problems } of rejected) {
      console.log(`${zone} module ${id} rejected: ${problems.join("; ")}`);
    }
    const previous = readList(zone);
    const newProfile = newEntryProofProfile(previous);
    const reuse = !all && previous?.inputs.proofs === proofs;
    const before = new Map((previous?.entries ?? []).map((entry) => [entry.id, entry]));
    const entries: CertifiedEntry[] = [];
    const pending: { candidate: Candidate; cost: number; job: ProofJob; layout: string }[] = [];
    let failed = false;
    for (const candidate of candidates) {
      const problems = structuralProblems(zone, candidate);
      if (problems.length > 0) {
        console.log(`${zone} ${candidate.id} rejected: ${problems.join("; ")}`);
        failed ||= candidate.kind === "single";
        continue;
      }
      const { layout, themes } = layoutOf(zone, candidate);
      const old = before.get(candidate.id);
      if (reuse && old && old.layout === layout && old.route === routeHash(candidate)) {
        entries.push(entryOf(candidate, layout, old));
        continue;
      }
      const proof = old?.proof ?? newProfile;
      pending.push({
        candidate,
        cost: costOf(candidate, old),
        job: {
          id: candidate.id,
          ...(proof !== undefined && { proof }),
          themes,
          zone,
        },
        layout,
      });
    }
    console.error(`${zone}: ${entries.length} reused, ${pending.length} to prove`);
    const arenas = zoneArenas(ARENAS, zone);
    return { arenas, candidates, entries, failed, pending, previous, zone };
  });
  const queued = plans.flatMap(({ pending }) => pending);
  const arenaJobs = plans.flatMap(({ arenas, zone }) =>
    arenas.map((found) => ({ found, job: { arena: true as const, id: found.arena.id, zone } })),
  );
  const results = await proveAll(
    { costs: [...queued.map(({ cost }) => cost), ...arenaJobs.map(() => ARENA_COST)] },
    [...queued.map(({ job }) => job), ...arenaJobs.map(({ job }) => job)],
  );
  const proven = new Map(queued.map((item, index) => [item, results[index]!]));
  const arenaProofs = new Map(
    arenaJobs.map(({ found }, index) => [found, results[queued.length + index] as ArenaResult]),
  );
  const lists = plans.flatMap(
    ({ arenas, candidates, entries, failed, pending, previous, zone }) => {
      let singleFailed = failed;
      for (const item of pending) {
        const proof = proven.get(item)!;
        if (proof.problems.length > 0) {
          console.log(`${zone} ${item.candidate.id} rejected: ${proof.problems.join("; ")}`);
          singleFailed ||= item.candidate.kind === "single";
        } else {
          entries.push(entryOf(item.candidate, item.layout, proof));
        }
      }
      entries.sort((a, b) => (a.id < b.id ? -1 : 1));
      const feasibility = feasibilityProblems(GAME_CONTEXT, zone, entries);
      for (const problem of feasibility) {
        console.log(`${zone} assembly: ${problem}`);
      }
      if (singleFailed || feasibility.length > 0) {
        console.log(`${zone}: not written; a single failed or a recipe cannot assemble`);
        return [undefined];
      }
      const admitted: CertifiedArena[] = [];
      for (const found of arenas) {
        const proof = arenaProofs.get(found)!;
        console.error(JSON.stringify({ arena: found.arena.id, evidence: proof.evidence }));
        if (proof.problems.length > 0) {
          console.log(`${zone} ${found.arena.id} rejected: ${proof.problems.join("; ")}`);
        } else {
          admitted.push(certifiedArena(found, proof));
        }
      }
      console.log(`${zone}: ${entries.length} certified, ${admitted.length} arenas`);
      const next: CertifiedChunks = {
        ...(previous?.approaches === undefined ? {} : { approaches: previous.approaches }),
        arenas: admitted,
        entries,
        inputs: { data: dataHash(GAME_CONTEXT, zone, candidates), proofs },
        version: 1,
        zone,
      };
      const problems = verifyStructure(GAME_CONTEXT, next);
      if (problems.length > 0) {
        console.log(`${zone}: not written; ${problems.join("; ")}`);
        return [undefined];
      }
      return [next];
    },
  );
  await writeLists(lists.flatMap((list) => list ?? []));
  return lists.includes(undefined) ? 1 : 0;
}

// REF's list for the zone: undefined when REF has none, and an error when git cannot read REF.
function baseList(ref: string, zone: ZoneKey): CertifiedChunks | undefined {
  const git = (args: readonly string[]) =>
    execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  try {
    git(["rev-parse", "--verify", `${ref}^{commit}`]);
  } catch {
    throw new Error(`git cannot read --changed-since ${ref}`);
  }
  try {
    return JSON.parse(git(["show", `${ref}:src/data/certified/${zone}.json`])) as CertifiedChunks;
  } catch {
    return undefined;
  }
}

// A deterministic order for a sample seed: entries sorted by their hash with it.
const sampleOrder = (seed: string, list: CertifiedChunks) =>
  [...list.entries].sort((a, b) => {
    const ka = hashOf([seed, a.id]);
    const kb = hashOf([seed, b.id]);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });

interface VerifyOptions {
  readonly changedSince: string | undefined;
  readonly sampleMs: number;
  // Seeds the sample's order; the lists' input hashes by default, so it rotates as they change.
  readonly seed: string | undefined;
}

async function verify(options: VerifyOptions, zones: readonly ZoneKey[]): Promise<number> {
  const { changedSince, sampleMs } = options;
  const problems: string[] = [];
  const lists = zones.flatMap((zone) => {
    const list = readList(zone);
    if (!list) {
      problems.push(`${zone}: no certified list`);
      return [];
    }
    problems.push(...verifyStructure(GAME_CONTEXT, list), ...verifyArenas(list));
    return [list];
  });
  const check = async (targets: readonly Target[], deadline = Infinity): Promise<number> => {
    const jobs = targets.map((target) =>
      "hash" in target.entry
        ? { arena: true as const, id: target.entry.id, zone: target.zone }
        : {
            id: target.entry.id,
            ...(target.entry.proof !== undefined && { proof: target.entry.proof }),
            zone: target.zone,
          },
    );
    const results = await proveAll(
      { costs: targets.map(({ entry }) => ("hash" in entry ? ARENA_COST : entry.work)), deadline },
      jobs,
    );
    results.forEach((proof, index) => {
      const target = targets[index]!;
      if ("hash" in target.entry) {
        const arena = proof as ArenaResult | undefined;
        if (arena) {
          console.error(JSON.stringify({ arena: target.entry.id, evidence: arena.evidence }));
        }
        if (arena && (arena.problems.length > 0 || arena.hash !== target.entry.hash)) {
          problems.push(
            `${target.zone} ${target.entry.id}: arena proof differs: ${JSON.stringify({
              ...arena,
              recorded: target.entry.hash,
            })}`,
          );
        }
        return;
      }
      const { entry, zone } = target as { entry: CertifiedEntry; zone: ZoneKey };
      if (
        proof &&
        (proof.problems.length > 0 || proof.trace !== entry.trace || proof.work !== entry.work)
      ) {
        problems.push(
          `${zone} ${entry.id}: proof differs: ${JSON.stringify({ ...proof, recorded: entry.trace })}`,
        );
      }
    });
    return results.filter((proof) => proof !== undefined).length;
  };
  if (problems.length === 0 && changedSince !== undefined) {
    const changed = lists.flatMap((list): Target[] => {
      const old = baseList(changedSince, list.zone);
      const base = new Map((old?.entries ?? []).map((entry) => [entry.id, entry]));
      const arenas = new Map((old?.arenas ?? []).map((entry) => [entry.id, entry]));
      return [
        ...(list.arenas ?? [])
          .filter((entry) => JSON.stringify(arenas.get(entry.id)) !== JSON.stringify(entry))
          .map((entry) => ({ entry, zone: list.zone })),
        ...list.entries
          .filter((entry) => JSON.stringify(base.get(entry.id)) !== JSON.stringify(entry))
          .map((entry) => ({ entry, zone: list.zone })),
      ];
    });
    console.error(`proving ${changed.length} entries changed since ${changedSince}`);
    await check(changed);
  }
  if (problems.length === 0) {
    // Zones interleaved, so a short budget spans every zone.
    const seed = options.seed ?? hashOf(lists.map(({ inputs }) => inputs));
    const orders = lists.map((list): Target[] => [
      ...(list.arenas ?? []).map((entry) => ({ entry, zone: list.zone })),
      ...sampleOrder(seed, list).map((entry) => ({ entry, zone: list.zone })),
    ]);
    const longest = Math.max(0, ...orders.map((order) => order.length));
    const queue = Array.from({ length: longest }, (_, index) =>
      orders.flatMap((order) => order.slice(index, index + 1)),
    ).flat();
    // The sample's clock starts here, after the changed entries' proofs.
    const proved = await check(queue, performance.now() + sampleMs);
    console.error(`sampled ${proved} of ${queue.length} entries with seed ${seed}`);
    if (proved === 0 && queue.length > 0) {
      throw new Error(`The sample proved none of ${queue.length} entries within ${sampleMs} ms`);
    }
  }
  for (const problem of problems) {
    console.log(problem);
  }
  return problems.length > 0 ? 1 : 0;
}

function report(zones: readonly ZoneKey[], out: string): number {
  if (existsSync(out)) {
    throw new Error(`Refusing existing --out ${out}`);
  }
  const result = Object.fromEntries(
    zones.map((zone) => {
      const { candidates, rejected } = zoneCandidates(GAME_CONTEXT, zone);
      const list = readList(zone);
      const listed = new Set(list?.entries.map(({ id }) => id));
      const layouts = list ? distinctLayouts(list) : undefined;
      const count = (key: "encounters" | "grade") =>
        Object.fromEntries(
          [...new Set(list?.entries.map((entry) => entry[key]))]
            .sort()
            .map((value) => [value, list!.entries.filter((entry) => entry[key] === value).length]),
        );
      return [
        zone,
        {
          candidates: candidates.length,
          distinctLayouts: layouts && {
            grades: Object.fromEntries(layouts.grades),
            total: layouts.total,
          },
          encounters: count("encounters"),
          entries: list?.entries.length ?? 0,
          grades: count("grade"),
          modulesRejected: rejected,
          unlisted: candidates
            .filter(({ id }) => !listed.has(id))
            .map((candidate) => ({
              id: candidate.id,
              problems: structuralProblems(zone, candidate),
            })),
        },
      ];
    }),
  );
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" });
  return 0;
}

function scratchOutput(subject: string): string {
  const out = resolve(subject);
  const scratch = realpathSync(tmpdir());
  const parent = realpathSync(dirname(out));
  const checkout = realpathSync(fileURLToPath(new URL("../../", import.meta.url)));
  const inside = (root: string, path: string) => {
    const part = relative(root, path);
    return !isAbsolute(part) && part !== ".." && !part.startsWith(`..${sep}`);
  };
  if (!inside(scratch, parent) || inside(checkout, parent) || existsSync(out)) {
    throw new Error(
      "Proposal output must be a new file within the scratch directory and outside the checkout",
    );
  }
  return out;
}

type CurrentPlan = ReturnType<typeof prepareCurrentListProposal>;
const currentPlan = (dataHashes: "frozen" | "renewed"): CurrentPlan =>
  prepareCurrentListProposal(
    ZONES.map((zone) => ({ contents: readFileSync(listUrl(zone), "utf8"), zone })),
    dataHashes,
  );

// Proves every recorded entry and arena of the plan and completes its proposal. A list that
// changed on disk meanwhile blocks it.
async function reproveCurrent(plan: CurrentPlan, record?: (result: CurrentListResult) => void) {
  const results: CurrentListResult[] = [];
  let failure: string | undefined;
  try {
    await proveAll(
      {
        costs: plan.jobs.map((job) => (job.kind === "arena" ? ARENA_COST : job.previous.work)),
        heap: CURRENT_LIST_HEAP,
        observe: (index, proof, error) => {
          const job = plan.jobs[index]!;
          const identity = { id: job.previous.id, zone: job.zone };
          if (proof === undefined) {
            results.push({ ...identity, error: String(error), kind: "error" });
          } else if (job.kind === "arena") {
            results.push({ ...identity, kind: "arena", proof: proof as ArenaResult });
          } else {
            results.push({ ...identity, kind: "entry", proof });
          }
          record?.(results.at(-1)!);
        },
      },
      plan.jobs.map((job) => ({
        id: job.previous.id,
        zone: job.zone,
        ...(job.kind === "arena"
          ? { arena: true as const }
          : {
              ...(job.previous.proof !== undefined && { proof: job.previous.proof }),
              themes: job.themes,
            }),
      })),
    );
  } catch (error) {
    failure = String(error);
  }
  const changed = plan.lists.filter(
    ({ contents, current }) => readFileSync(listUrl(current.zone), "utf8") !== contents,
  );
  const completed = completeCurrentListProposal(plan, results);
  const proposal =
    changed.length === 0
      ? completed
      : {
          ...completed,
          problems: [
            ...completed.problems,
            ...changed.map(
              ({ current }) => `${current.zone}: certificate preimage changed during execution`,
            ),
          ],
          proposed: undefined,
          status: "blocked" as const,
        };
  return { failure, proposal };
}

async function proposeCurrent(subject: string): Promise<number> {
  const out = scratchOutput(subject);
  const plan = currentPlan("frozen");
  console.error(
    JSON.stringify({
      inventory: plan.lists.map(({ current, sha256 }) => ({
        arenas: current.arenas,
        entries: current.entries.map(({ id, proof }) => ({
          id,
          ...(proof !== undefined && { proof }),
        })),
        inputs: current.inputs,
        sha256,
        zone: current.zone,
      })),
      jobs: plan.jobs.length,
    }),
  );
  writeFileSync(out, `${JSON.stringify({ plan, status: "running" }, null, 2)}\n`, { flag: "wx" });
  const journal = openSync(`${out}.results.jsonl`, "wx");
  let reproved: Awaited<ReturnType<typeof reproveCurrent>>;
  try {
    reproved = await reproveCurrent(plan, (result) => {
      writeSync(journal, `${JSON.stringify(result)}\n`);
      fsyncSync(journal);
    });
  } finally {
    closeSync(journal);
  }
  const { failure, proposal } = reproved;
  writeFileSync(
    out,
    `${JSON.stringify({ ...proposal, ...(failure !== undefined && { failure }) }, null, 2)}\n`,
  );
  return proposal.status === "proposal" && failure === undefined ? 0 : 1;
}

// Reproves the recorded lists, renews each opted-in recipe's arena approach from its canonical
// cold encounter and writes every list, or names each problem and writes none.
async function recertify(): Promise<number> {
  const { failure, proposal } = await reproveCurrent(currentPlan("renewed"));
  const renewed = recertifiedLists(proposal);
  const problems = [...(failure === undefined ? [] : [failure]), ...renewed.problems];
  const reproved = problems.length === 0 ? renewed.lists : [];
  const stages = reproved.flatMap(({ zone }) => approachStages(zone));
  const runs = await Promise.allSettled(stages.map((stage) => canonicalColdEncounter(stage)));
  const lists = reproved.map((list) => {
    let next = list;
    for (const stage of approachStages(list.zone)) {
      const run = runs[stages.indexOf(stage)]!;
      try {
        if (run.status === "rejected") {
          throw run.reason;
        }
        const qualified = qualifiedApproach(next, { ...run.value, stage });
        if ("problems" in qualified) {
          problems.push(...qualified.problems.map((problem) => `${stage}: ${problem}`));
        } else {
          next = qualified.list;
        }
      } catch (error) {
        problems.push(`${stage}: arena approach refused: ${String(error)}`);
      }
    }
    return next;
  });
  if (problems.length === 0) {
    problems.push(...lists.flatMap((list) => verifyStructure(GAME_CONTEXT, list)));
  }
  if (problems.length > 0) {
    console.log([...problems, "No list written"].join("\n"));
    return 1;
  }
  await writeLists(lists);
  for (const { after, before, field, id, zone } of proposal.differences) {
    console.log(`${zone}/${id}: ${field} renewed from ${before} to ${after}`);
  }
  for (const { approaches, arenas, entries, zone } of lists) {
    const counts = `${entries.length} entries, ${arenas.length} arenas`;
    console.log(`${zone}: ${counts}, ${approaches?.length ?? 0} approaches recertified`);
  }
  return 0;
}

const ZONE = { multiple: true, type: "string" } as const;
const COMMANDS = {
  certify: { all: { type: "boolean" }, zone: ZONE },
  propose: {
    id: { multiple: true, type: "string" },
    "new-single": { type: "boolean" },
    out: { type: "string" },
    profile: { type: "string" },
    "reprove-existing": { type: "boolean" },
    zone: { type: "string" },
  },
  "propose-current": { out: { type: "string" } },
  "qualify-approach": {
    input: { type: "string" },
    out: { type: "string" },
    result: { type: "string" },
    stage: { type: "string" },
    trace: { type: "string" },
    zone: { type: "string" },
  },
  recertify: {},
  report: { out: { type: "string" }, zone: ZONE },
  verify: {
    "changed-since": { type: "string" },
    "sample-ms": { type: "string" },
    seed: { type: "string" },
    zone: ZONE,
  },
} as const;

// The zones named, every zone when none is; a usage error names an unknown one.
function zonesOf(named: readonly string[] | undefined): ZoneKey[] {
  const unknown = (named ?? []).filter((zone) => !(ZONES as readonly string[]).includes(zone));
  if (unknown.length > 0) {
    throw new UsageError(`Unknown zone ${unknown.join(", ")}; allowed: ${ZONES.join(", ")}`);
  }
  return (named ?? ZONES) as ZoneKey[];
}

// The list with the stage's approach qualified by its canonical run, or why it is refused.
function qualifiedApproach(
  list: CertifiedChunks,
  run: { readonly result: RunResult; readonly stage: string; readonly trace: string },
): { readonly list: CertifiedChunks } | { readonly problems: readonly string[] } {
  const next = completeArenaApproachQualification(run, list, run.result);
  const problems = [...verifyArenas(next), ...certificateFeasibilityProblems(GAME_CONTEXT, next)];
  return problems.length > 0 ? { problems } : { list: next };
}

async function qualifyApproach(values: {
  readonly input: string;
  readonly out: string;
  readonly result: string;
  readonly stage: string;
  readonly trace: string;
  readonly zone: ZoneKey;
}): Promise<number> {
  const out = scratchOutput(values.out);
  const list = readJson(values.input) as CertifiedChunks;
  if (list.zone !== values.zone) {
    throw new Error("Pending certificate zone does not match --zone");
  }
  const result = readJson(values.result) as RunResult;
  const trace = await canonicalApproachTrace(result, values.trace);
  const qualified = qualifiedApproach(list, { result, stage: values.stage, trace });
  if ("problems" in qualified) {
    console.error(qualified.problems.join("; "));
    return 1;
  }
  writeFileSync(out, `${JSON.stringify(qualified.list, null, 2)}\n`, { flag: "wx" });
  return 0;
}

async function propose(
  zone: ZoneKey,
  mode: "pair" | "reprove-existing" | "single",
  ids: readonly string[],
  subject: string,
): Promise<number> {
  const out = scratchOutput(subject);
  const preimage = readFileSync(listUrl(zone), "utf8");
  const current = JSON.parse(preimage) as CertifiedChunks;
  const plan = preparePairProposal(zone, current, ids, mode);
  const results = await proveAll(
    { costs: plan.selected.map(({ previous }) => previous?.work ?? 0) },
    plan.selected.map(({ candidate, themes }) => ({
      id: candidate.id,
      proof: ORDINARY_PROOF_PROFILE,
      themes,
      zone,
    })),
  );
  const proofs = results.map((proof) => {
    if (proof === undefined) {
      throw new Error("Selected proof did not run");
    }
    return proof;
  });
  const selected = plan.selected.map(({ candidate, layout, previous, themes }, index) => ({
    id: candidate.id,
    layout,
    ...(previous !== undefined && { previous }),
    proof: proofs[index],
    themes,
  }));
  let proposed: CertifiedChunks | undefined;
  let failure: string | undefined;
  try {
    if (mode !== "pair" && readFileSync(listUrl(zone), "utf8") !== preimage) {
      throw new Error("Certificate preimage changed during execution");
    }
    proposed = completePairProposal(plan, proofs);
  } catch (error) {
    if (mode === "pair") {
      throw error;
    }
    failure = String(error);
  }
  const result =
    failure === undefined
      ? { proposed, selected, status: "proposal" }
      : { error: failure, selected, status: "blocked" };
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" });
  return failure === undefined ? 0 : 1;
}

// Runs the command args name: 0, or 1 when a proof or check it ran failed. A usage error or a
// command that could not run throws.
async function main(args: readonly string[]): Promise<number> {
  const parsed = parseCommand(COMMANDS, args);
  if (parsed.values.help) {
    console.log(USAGE);
    return 0;
  }
  switch (parsed.command) {
    case "certify":
      return certify(zonesOf(parsed.values.zone), parsed.values.all ?? false);
    case "verify": {
      const { "changed-since": changedSince, "sample-ms": sample, seed, zone } = parsed.values;
      const sampleMs = sample === undefined ? DEFAULT_SAMPLE_MS : numberOption("sample-ms", sample);
      if (!(sampleMs > 0)) {
        throw new UsageError(`--sample-ms takes a positive number of milliseconds, not ${sample}`);
      }
      return verify({ changedSince, sampleMs, seed }, zonesOf(zone));
    }
    case "propose": {
      const { id, "new-single": single, out, profile, "reprove-existing": reprove } = parsed.values;
      const [zone] = zonesOf([requiredOption("zone", parsed.values.zone)]);
      if (id === undefined || profile !== "ordinary" || (single && reprove)) {
        throw new UsageError(
          "propose requires IDs, the ordinary profile and at most one selection mode",
        );
      }
      const mode = reprove ? "reprove-existing" : single ? "single" : "pair";
      return propose(zone!, mode, id, requiredOption("out", out));
    }
    case "qualify-approach": {
      const { input, out, result, stage, trace } = parsed.values;
      const [zone] = zonesOf([requiredOption("zone", parsed.values.zone)]);
      return qualifyApproach({
        input: requiredOption("input", input),
        out: requiredOption("out", out),
        result: requiredOption("result", result),
        stage: requiredOption("stage", stage),
        trace: requiredOption("trace", trace),
        zone: zone!,
      });
    }
    case "propose-current":
      return proposeCurrent(requiredOption("out", parsed.values.out));
    case "recertify":
      return recertify();
    case "report":
      return report(zonesOf(parsed.values.zone), requiredOption("out", parsed.values.out));
    default:
      throw new UsageError("Missing command");
  }
}

process.exitCode = await main(process.argv.slice(2)).catch((error: unknown) =>
  commandFailure(USAGE, error),
);
