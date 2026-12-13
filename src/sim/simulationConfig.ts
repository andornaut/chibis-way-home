import { isNonnegativeSafeInteger, isPositive } from "@andornaut/game-kit/runtime/json";

import { type BotPolicy, type BotSkill, validateNavigation } from "./bot.ts";
import { type TraceOptions, VALIDATION_LIMITS } from "./diagnostics.ts";
import type { SimulationStart } from "./start.ts";

export interface SimulationSeeds {
  readonly bot: number;
  readonly layout: number;
  readonly motion: number;
}
export interface SimulationProvenance {
  readonly build?: string;
  readonly data?: string;
  readonly stage?: string;
}

export interface SimulationConfig {
  readonly goal?: { readonly area: string; readonly x: number };
  readonly provenance?: SimulationProvenance;
  readonly seeds?: Partial<SimulationSeeds>;
  readonly start?: SimulationStart;
  readonly trace?: TraceOptions;
  readonly witness?: { readonly maxSegments: number };
  readonly maxWallTimeMs?: number;
  readonly stopAfterStallTicks?: number;
  readonly maxRetries: number;
  readonly maxSteps: number;
  readonly policy: BotPolicy;
  readonly seed: number;
  readonly skill: BotSkill;
}

export function simulationSeeds(config: Pick<SimulationConfig, "seed" | "seeds">): SimulationSeeds {
  return {
    bot: config.seeds?.bot ?? config.seed,
    layout: config.seeds?.layout ?? config.seed,
    motion: config.seeds?.motion ?? config.seed,
  };
}

export function validateSimulation(config: SimulationConfig): void {
  if (
    config.skill.navigation?.profile === "validation" &&
    (config.maxSteps > VALIDATION_LIMITS.maxSteps ||
      config.maxRetries > VALIDATION_LIMITS.maxRetries ||
      config.maxWallTimeMs === undefined ||
      config.maxWallTimeMs > VALIDATION_LIMITS.maxWallTimeMs ||
      config.stopAfterStallTicks === undefined ||
      config.stopAfterStallTicks > VALIDATION_LIMITS.stopAfterStallTicks)
  ) {
    throw new Error("Validation profile exceeds its execution limits");
  }
  if (
    config.witness &&
    (!Number.isSafeInteger(config.witness.maxSegments) ||
      config.witness.maxSegments < 1 ||
      config.witness.maxSegments > config.maxSteps)
  ) {
    throw new Error("Invalid witness segment budget");
  }
  if (config.policy.jump === "planned" || config.skill.navigation !== undefined) {
    validateNavigation(config.skill.navigation);
  }
  for (const [name, value] of [
    ["maxWallTimeMs", config.maxWallTimeMs],
    ["stopAfterStallTicks", config.stopAfterStallTicks],
  ] as const) {
    if (
      value !== undefined &&
      (!isPositive(value) || (name === "stopAfterStallTicks" && !Number.isSafeInteger(value)))
    ) {
      throw new Error(`Invalid ${name}`);
    }
  }
  for (const [name, value, min] of [
    ["maxSteps", config.maxSteps, 1],
    ["maxRetries", config.maxRetries, 0],
    ["seed", config.seed, 0],
    ["reactionTicks", config.skill.reactionTicks, 0],
    ["jumpHoldTicks", config.skill.jumpHoldTicks, 1],
  ] as const) {
    if (!Number.isSafeInteger(value) || value < min) {
      throw new Error(`Invalid ${name}`);
    }
  }
  if (
    (config.skill.maxWaitTicks !== undefined &&
      (!Number.isSafeInteger(config.skill.maxWaitTicks) || config.skill.maxWaitTicks < 0)) ||
    (config.skill.minJumpHoldTicks !== undefined &&
      (!Number.isSafeInteger(config.skill.minJumpHoldTicks) ||
        config.skill.minJumpHoldTicks < 1 ||
        config.skill.minJumpHoldTicks > config.skill.jumpHoldTicks))
  ) {
    throw new Error("Invalid adaptive bot timing");
  }
  for (const value of Object.values(simulationSeeds(config))) {
    if (!isNonnegativeSafeInteger(value) || value > 0xffffffff) {
      throw new Error("Invalid simulation seed");
    }
  }
  if (
    config.trace &&
    (!Number.isSafeInteger(config.trace.maxEvents) ||
      config.trace.maxEvents < 1 ||
      config.trace.maxEvents > 10000 ||
      !Number.isSafeInteger(config.trace.stallTicks) ||
      config.trace.stallTicks < 1 ||
      (config.trace.sampleEveryTicks !== undefined &&
        (!Number.isSafeInteger(config.trace.sampleEveryTicks) ||
          config.trace.sampleEveryTicks < 1)))
  ) {
    throw new Error("Invalid trace budget");
  }
  if (
    config.seed > 0xffffffff ||
    !Number.isFinite(config.skill.lookAheadPx) ||
    config.skill.lookAheadPx <= 0 ||
    !Number.isFinite(config.skill.errorRate) ||
    config.skill.errorRate < 0 ||
    config.skill.errorRate > 1
  ) {
    throw new Error("Invalid bot skill or seed");
  }
  if (
    !["continuous", "never", "reactive", "planned"].includes(config.policy.jump) ||
    ![-1, 0, 1].includes(config.policy.move)
  ) {
    throw new Error("Invalid bot policy");
  }
}
