import { clamp01, lerp } from "@andornaut/game-kit/runtime/numbers";

import { EDGE, rectAt } from "../../core/index.ts";
import { BEHAVIOUR_TRAVERSAL_SEARCH } from "../../data/behaviours.ts";
import type { AreaLayout, BirdTuning, Rect } from "../../data/types/index.ts";
import type { BirdState, Track } from "../bird/index.ts";
import {
  type BehaviourPlatformFrame,
  type BehaviourState,
  type BehaviourWorld,
  stepEncounter,
  type SupportSampler,
} from "../boss/index.ts";
import type { AreaObjects } from "./areaObjects.ts";
import { objectStep, pathAt } from "./objectPaths.ts";

// What the sampler reads of the zone at the start of the step.
interface SampledZone {
  readonly bird: BirdState;
  readonly seconds: number;
  readonly tracks: readonly Track[];
}

// The present supports' future frames for traversal search, re-stepped tick by tick from their
// frames and states this step, clipped to the asked interval and memoized by start and duration.
// Undefined past the search horizon, and past this tick when a support is not predictable.
export function futureSupportSampler(
  tuning: BirdTuning,
  seconds: number,
  area: AreaLayout,
  kinds: AreaObjects,
  geometry: BehaviourWorld,
  presentPlatforms: readonly number[],
  supportFrames: readonly BehaviourPlatformFrame[],
  initialStates: readonly (BehaviourState | undefined)[],
  zone: SampledZone,
): SupportSampler {
  const samples = [supportFrames];
  let states = initialStates;
  const predictable = presentPlatforms.every((index) => kinds.predictable[index]);
  const atTime = (frame: BehaviourPlatformFrame, at: number): Rect => {
    const legs = frame.segments;
    if (!legs?.length) {
      const fraction = clamp01((at - zone.seconds) / seconds);
      return {
        ...frame.before,
        x: lerp(frame.before.x, frame.after.x, fraction),
        y: lerp(frame.before.y, frame.after.y, fraction),
      };
    }
    const leg = legs.find(({ endSeconds }) => at <= endSeconds) ?? legs.at(-1)!;
    const fraction = clamp01((at - leg.startSeconds) / (leg.endSeconds - leg.startSeconds));
    return {
      ...leg.from,
      x: lerp(leg.from.x, leg.to.x, fraction),
      y: lerp(leg.from.y, leg.to.y, fraction),
    };
  };
  const sample = (start: number, dt: number) => {
    const offset = (start - zone.seconds) / seconds;
    const tick = Math.floor(offset + EDGE);
    if (
      tick < 0 ||
      tick > BEHAVIOUR_TRAVERSAL_SEARCH.budget.horizonSteps ||
      dt <= 0 ||
      start + dt > zone.seconds + (tick + 1) * seconds + EDGE
    ) {
      return undefined;
    }
    if (tick > 0 && !predictable) {
      return undefined;
    }
    while (samples.length <= tick) {
      const previous = samples.at(-1)!;
      const time = zone.seconds + samples.length * seconds;
      const futureGeometry = {
        ...geometry,
        platforms: previous.map(({ after, collision, owner }) => ({
          collision,
          owner,
          rect: after,
        })),
      };
      const nextStates: (BehaviourState | undefined)[] = [];
      samples.push(
        presentPlatforms.map((index, slot) => {
          const object = area.objects[index]!;
          const before = previous[slot]!.after;
          const state = states[slot];
          const behaviour =
            object.behaviour && state
              ? stepEncounter({ object, tuning }, state, {
                  at: before,
                  kind: "tick",
                  seconds,
                  target: zone.bird,
                  world: futureGeometry,
                })
              : undefined;
          nextStates.push(behaviour?.state);
          const after = rectAt(
            object,
            behaviour?.at ??
              objectStep(
                tuning,
                object,
                seconds,
                pathAt(object, zone.tracks[index]!, time + seconds),
                zone.bird,
                before,
              ),
          );
          return {
            after,
            before,
            collision: object.collision as "solid" | "ledge",
            owner: object,
            segments: behaviour
              ? behaviour.segments.map((leg) => ({
                  endSeconds: time + leg.end,
                  from: rectAt(object, leg.from),
                  startSeconds: time + leg.start,
                  to: rectAt(object, leg.to),
                }))
              : [{ endSeconds: time + seconds, from: before, startSeconds: time, to: after }],
          };
        }),
      );
      states = nextStates;
    }
    return samples[tick]!.map((frame) => {
      const startTick = zone.seconds + tick * seconds;
      const whole = frame.segments ?? [
        {
          endSeconds: startTick + seconds,
          from: frame.before,
          startSeconds: startTick,
          to: frame.after,
        },
      ];
      // Clip the exact fixed-step chords at animation/graph slice boundaries.
      const framed = { ...frame, segments: whole };
      const before = atTime(framed, start);
      const after = atTime(framed, start + dt);
      const legs = whole
        .filter((leg) => leg.endSeconds > start && leg.startSeconds < start + dt)
        .map((leg) => ({
          endSeconds: Math.min(start + dt, leg.endSeconds),
          from: atTime(framed, Math.max(start, leg.startSeconds)),
          startSeconds: Math.max(start, leg.startSeconds),
          to: atTime(framed, Math.min(start + dt, leg.endSeconds)),
        }));
      return { ...frame, after, before, segments: legs };
    });
  };
  const clipped = new Map<number, Map<number, readonly BehaviourPlatformFrame[] | undefined>>();
  return (start: number, dt: number) => {
    let durations = clipped.get(start);
    if (durations?.has(dt)) {
      return durations.get(dt);
    }
    const result = sample(start, dt);
    if (!durations) {
      durations = new Map();
      clipped.set(start, durations);
    }
    durations.set(dt, result);
    return result;
  };
}
