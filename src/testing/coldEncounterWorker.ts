// A thread that runs one stage's canonical cold encounter with every zone step traced, and posts
// its result and trace. The resolve hook must precede every import of the zone rules, so the
// run's modules load dynamically after it.
import { registerHooks } from "node:module";
import { parentPort, workerData } from "node:worker_threads";

const zone = new URL("../rules/zone/index.ts", import.meta.url).href;
const traced = new URL("./tracedZone.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    const found = next(specifier, context);
    return found.url === zone && context.parentURL !== traced ? { ...found, url: traced } : found;
  },
});

const { traceRecorder } = await import("../ai/index.ts");
const { coveringTrace, runColdEncounter } = await import("./arenaApproaches.ts");
const { TRACE } = await import("./behaviourTraceHook.ts");

const recorder = traceRecorder({ retain: false });
TRACE.active = recorder;
const { result } = runColdEncounter(workerData as string);
TRACE.active = undefined;
parentPort!.postMessage({ result, trace: coveringTrace(result, recorder) });
