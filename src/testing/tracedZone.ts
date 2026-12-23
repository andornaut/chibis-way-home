// The zone rules with their step recorded. The cold encounter thread loads this in place of
// src/rules/zone/index.ts, through which every module outside the zone rules takes the step, so
// it records the steps the trace tests record by mocking zone.ts.
import * as actual from "../rules/zone/index.ts";
import { tracedZone } from "./behaviourTraceHook.ts";

export * from "../rules/zone/index.ts";
export const { stepZone } = tracedZone(actual);
