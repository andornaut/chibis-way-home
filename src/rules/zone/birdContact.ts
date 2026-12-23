import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";

import { contactFrameAt, silhouetteContact, sweptContact } from "../../core/index.ts";
import type { AreaLayout, BirdTuning, DeathContact, Rect } from "../../data/types/index.ts";
import { birdBox, type BirdState, orbitSweptContact } from "../bird/index.ts";
import {
  contactBox,
  effectiveCollision,
  effectiveHazardPhase,
  isBoss,
  timedHazardRect,
} from "../boss/index.ts";
import type { AreaObjects, ObjectFrame } from "./areaObjects.ts";

// What contact reads of the zone at the start of the step.
interface ContactZone {
  readonly bird: BirdState;
  readonly seconds: number;
}

// The hazards Chibi can touch at the end of a step and their objects' indices: a timed hazard in
// its active phase, a fixed hazard's cached rect, a behaviour object's contact box, or its hitbox.
export function liveHazards(kinds: AreaObjects, objects: readonly ObjectFrame[]) {
  const hazardIndices = kinds.hazards.filter((index) => {
    const { behaviour, object } = objects[index]!;
    return !object.contact && effectiveCollision(object, behaviour?.state) === "hazard";
  });
  const hazards = hazardIndices.map((index) => {
    const { after, behaviour, object } = objects[index]!;
    return (
      (effectiveHazardPhase(object, behaviour?.state) !== undefined
        ? timedHazardRect(object, after)
        : undefined) ??
      (objects[index] === kinds.fixed[index] ? kinds.fixedHazards[index] : undefined) ??
      (behaviour
        ? contactBox(object, after, behaviour.state.facing, behaviour.state.axis)
        : object.hitbox
          ? { ...object.hitbox, x: after.x + object.hitbox.x, y: after.y + object.hitbox.y }
          : after)
    );
  });
  return { hazardIndices, hazards };
}

// What Chibi touched this step: a boss's silhouette, a transient, a hazard swept between its
// frames or one he overlaps at the end. A crush or a fall leaves no contact.
export function birdContact(
  tuning: BirdTuning,
  area: AreaLayout,
  kinds: AreaObjects,
  objects: readonly ObjectFrame[],
  hazardIndices: readonly number[],
  hazards: readonly Rect[],
  transientContact: DeathContact | undefined,
  crushed: boolean,
  dashing: boolean,
  seconds: number,
  bird: BirdState,
  zone: ContactZone,
) {
  const box = birdBox(tuning, bird);
  const beforeBox = birdBox(tuning, zone.bird);
  const birdAt = (time: number): Rect => ({
    ...beforeBox,
    x: beforeBox.x + ((box.x - beforeBox.x) * time) / seconds,
    y: beforeBox.y + ((box.y - beforeBox.y) * time) / seconds,
  });
  const swept =
    seconds > 0
      ? sweptHazard(area, kinds, objects, dashing, beforeBox, box, birdAt, zone)
      : undefined;
  const bodyContact = silhouetteContactOf(kinds, objects, box);
  const overlap = hazards.findIndex((hazard) => rectsOverlap(box, hazard));
  const objectContact = (index: number): DeathContact => {
    const { contactCue } = objects[index]!.object;
    return { index, kind: "object", ...(contactCue && { contactCue }) };
  };
  const contact =
    crushed || bird.y > area.height
      ? undefined
      : bodyContact !== undefined
        ? objectContact(bodyContact)
        : (transientContact ??
          (swept !== undefined
            ? objectContact(swept)
            : overlap >= 0
              ? objectContact(hazardIndices[overlap]!)
              : undefined));
  // A boss's body, or a transient a boss emitted, is boss contact; every other contact is a hazard.
  const bossContact =
    contact !== undefined &&
    isBoss(objects[contact.kind === "object" ? contact.index : contact.emitter]!.object);
  return { bodyContact, bossContact, contact, overlap, swept };
}

// The first hazard whose contact sweeps through Chibi's box during the step: an orbiter along its
// legs, a dash through a still hazard, or a behaviour object along its segments.
function sweptHazard(
  area: AreaLayout,
  kinds: AreaObjects,
  objects: readonly ObjectFrame[],
  dashing: boolean,
  beforeBox: Rect,
  box: Rect,
  birdAt: (time: number) => Rect,
  zone: ContactZone,
): number | undefined {
  return kinds.hazards.find((index) => {
    const { behaviour, object, orbitLegs } = objects[index]!;
    if (behaviour?.state.defeat) {
      return false;
    }
    if (object.orbit && orbitLegs) {
      const host = area.objects[object.orbit.host]!;
      return orbitLegs.some((leg) =>
        orbitSweptContact(
          object,
          host,
          leg,
          birdAt(leg.start - zone.seconds),
          birdAt(leg.end - zone.seconds),
        ),
      );
    }
    if (!behaviour && dashing) {
      const { after, before } = objects[index]!;
      return sweptContact(
        contactBox(object, before, 1),
        contactBox(object, after, 1),
        beforeBox,
        box,
      );
    }
    return behaviour?.segments.some((segment) => {
      if (segment.hazardPhase !== undefined) {
        return (
          segment.hazardPhase === "active" &&
          sweptContact(
            timedHazardRect(object, segment.from),
            timedHazardRect(object, segment.to),
            birdAt(segment.start),
            birdAt(segment.end),
          )
        );
      }
      if (object.contact) {
        if (!segment.frame) {
          throw new Error(`Missing silhouette sweep frame for ${object.art}`);
        }
        return silhouetteContact(
          object,
          segment.frame,
          (segment.axis ?? object.behaviour?.axis) === "x" && segment.facing === -1,
          segment.from,
          segment.to,
          birdAt(segment.start),
          birdAt(segment.end),
        );
      }
      const before = contactBox(object, segment.from, segment.facing, segment.axis);
      const after = contactBox(object, segment.to, segment.facing, segment.axis);
      return sweptContact(before, after, birdAt(segment.start), birdAt(segment.end));
    });
  });
}

// The first live boss whose current silhouette pose overlaps Chibi's box.
function silhouetteContactOf(
  kinds: AreaObjects,
  objects: readonly ObjectFrame[],
  box: Rect,
): number | undefined {
  return kinds.hazards.find((index) => {
    const { after, behaviour, object } = objects[index]!;
    if (!object.contact || behaviour?.state.defeat) {
      return false;
    }
    const state = behaviour?.state;
    if (!state?.animationTag) {
      throw new Error(`Missing silhouette pose for ${object.art}`);
    }
    const frame = contactFrameAt(
      object.contact,
      state.animationTag,
      state.animationSeconds ?? 0,
    ).frame;
    return silhouetteContact(
      object,
      frame,
      (state.axis ?? object.behaviour?.axis) === "x" && state.facing === -1,
      after,
      after,
      box,
      box,
    );
  });
}
