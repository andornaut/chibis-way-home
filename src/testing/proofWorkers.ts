// The certification CLI's worker threads: the pool that proves pairs, singles and arenas, and the
// thread that runs an arena approach's canonical cold encounter.
import { availableParallelism } from "node:os";
import { isMainThread, parentPort, Worker, workerData } from "node:worker_threads";

import type { OrdinaryProofProfile, ZoneKey } from "../data/types/index.ts";
import type { RunResult } from "../sim/index.ts";
import { gameArenaOf, proveArena } from "./arenaCertify.ts";
import {
  type Candidate,
  GAME_CONTEXT,
  layoutOf,
  type Proof,
  proveForProfile,
  zoneCandidates,
} from "./pairCertify.ts";

const MAX_WORKERS = 4;
// Marks a thread of the proof pool, so no other thread that loads this module takes its jobs.
const PROOFS = "proofs";
// A thread's V8 sizes its heap from the whole container's memory, so the threads together let
// garbage grow past the check container's 4 GiB. A cap in megabytes makes each collect well
// before that: the current lists' proofs, whose largest live heap is between 512 and 768, and the
// cold encounter.
export const CURRENT_LIST_HEAP = 768;
const COLD_ENCOUNTER_HEAP = 1024;
const heapOf = (megabytes: number | undefined) =>
  megabytes === undefined ? {} : { resourceLimits: { maxOldGenerationSizeMb: megabytes } };

// themes: the themes to walk, computed by the worker when left out. arena: the job proves an
// arena rather than a pair or single.
export interface Job {
  readonly arena?: true;
  readonly id: string;
  readonly proof?: OrdinaryProofProfile;
  readonly themes?: readonly string[];
  readonly zone: ZoneKey;
}

const candidatesByZone = new Map<ZoneKey, Map<string, Candidate>>();
function candidateOf(zone: ZoneKey, id: string): Candidate {
  let byId = candidatesByZone.get(zone);
  if (!byId) {
    byId = new Map(
      zoneCandidates(GAME_CONTEXT, zone).candidates.map((candidate) => [candidate.id, candidate]),
    );
    candidatesByZone.set(zone, byId);
  }
  const candidate = byId.get(id);
  if (!candidate) {
    throw new Error(`No candidate ${id} in ${zone}`);
  }
  return candidate;
}

// Recorded walk steps a worker proves per millisecond, a conservative start for the estimate a
// deadline uses; the observed rate replaces it as proofs finish.
const WORK_PER_MS = 4;

// Runs every job on up to MAX_WORKERS threads, the costliest first. Given a deadline, jobs run in
// order and a worker starts only one whose estimated time (its cost over the observed rate) ends
// before the deadline, skipping the rest; results by job index, undefined for a job not started.
// heap caps each thread's heap in megabytes.
export async function proveAll(
  {
    costs,
    deadline = Infinity,
    heap,
    observe,
  }: {
    readonly costs: readonly number[];
    readonly deadline?: number;
    readonly heap?: number;
    readonly observe?: (index: number, result: Proof | undefined, error?: unknown) => void;
  },
  jobs: readonly Job[],
): Promise<(Proof | undefined)[]> {
  const bounded = deadline !== Infinity;
  const order = jobs
    .map((_, index) => index)
    .sort((a, b) => (bounded ? 0 : costs[b]! - costs[a]!) || a - b);
  const results = new Array<Proof | undefined>(jobs.length);
  const count = Math.min(MAX_WORKERS, availableParallelism(), order.length);
  let next = 0;
  let done = 0;
  let work = 0;
  let spent = 0;
  const fits = (index: number) =>
    !bounded ||
    performance.now() + costs[index]! / (spent > 0 ? work / spent : WORK_PER_MS) <= deadline;
  const take = async (worker: Worker): Promise<void> => {
    while (next < order.length && !fits(order[next]!)) {
      next++;
    }
    if (next >= order.length) {
      return undefined;
    }
    const index = order[next++]!;
    const started = performance.now();
    try {
      results[index] = await new Promise<Proof>((resolve, reject) => {
        worker.once("message", resolve);
        worker.once("error", reject);
        worker.postMessage(jobs[index]);
      });
      observe?.(index, results[index]);
    } catch (error) {
      observe?.(index, undefined, error);
      throw error;
    }
    worker.removeAllListeners("error");
    work += results[index].work;
    spent += performance.now() - started;
    done++;
    if (done % 20 === 0 || done === order.length) {
      console.error(`proved ${done} of ${order.length}`);
    }
    return take(worker);
  };
  const workers = Array.from({ length: count }, async () => {
    const worker = new Worker(new URL(import.meta.url), {
      ...heapOf(heap),
      workerData: PROOFS,
    });
    try {
      await take(worker);
    } finally {
      await worker.terminate();
    }
  });
  if (observe === undefined) {
    await Promise.all(workers);
  } else {
    const settled = await Promise.allSettled(workers);
    const failed = settled.find((result) => result.status === "rejected");
    if (failed?.status === "rejected") {
      throw failed.reason;
    }
  }
  return results;
}

// The stage's canonical cold encounter and its trace, run on its own thread: the trace covers
// every zone step, which only a thread that loads the traced zone module records.
export function canonicalColdEncounter(
  stage: string,
): Promise<{ readonly result: RunResult; readonly trace: string }> {
  const worker = new Worker(new URL("./coldEncounterWorker.ts", import.meta.url), {
    ...heapOf(COLD_ENCOUNTER_HEAP),
    workerData: stage,
  });
  return new Promise((resolve, reject) => {
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", (code) => reject(new Error(`Cold encounter thread exited with ${code}`)));
  });
}

if (!isMainThread && workerData === PROOFS) {
  parentPort!.on("message", (job: Job) => {
    if (job.arena) {
      parentPort!.postMessage(proveArena(gameArenaOf(job.id)));
      return;
    }
    const candidate = candidateOf(job.zone, job.id);
    parentPort!.postMessage(
      proveForProfile(job.proof, candidate, job.themes ?? layoutOf(job.zone, candidate).themes),
    );
  });
}
