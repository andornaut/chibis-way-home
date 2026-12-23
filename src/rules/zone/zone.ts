import { rectsOverlap } from "@andornaut/game-kit/runtime/rect";

import {
  collisionCandidates,
  EDGE,
  rectAt,
  spriteFrameOrigin,
  STEP_SECONDS,
} from "../../core/index.ts";
import type {
  AreaLayout,
  AreaLink,
  BirdTuning,
  DialogueLine,
  ObjectLayout,
  Point,
  Rect,
  Size,
  ZoneDeath,
  ZoneLayout,
} from "../../data/types/index.ts";
import {
  beginCrumblingFrame,
  birdBox,
  birdFrameRect,
  type BirdInput,
  type BirdState,
  endCrumblingFrame,
  finishPlatformBird,
  type ForcePulse,
  forcePulseVelocity,
  initialCrumblingWorld,
  motionTrack,
  orbitHostLegs,
  orbitPosition,
  ordinaryJumpApexFeetY,
  preparePlatformBird,
  type SceneryPlaybackState,
  standsOn,
  startBird,
  startsDash,
  stepBirdWithSupport,
  stepSceneryPlayback,
  type Track,
} from "../bird/index.ts";
import {
  type BehaviourObservation,
  type BehaviourPlatformFrame,
  type BehaviourState,
  type BehaviourWorld,
  bossDeath,
  clockPresent,
  contactBox,
  type CrumblingPrediction,
  currentScreen,
  type EncounterEvent,
  type EncounterStep,
  hazardOccupancy,
  type PreparedZone,
  prepareZone,
  settleEncounter,
  type SpawnEvent,
  stepEncounter,
  stepTransients,
  type SupportSampler,
  type Transient,
} from "../boss/index.ts";
import { type AreaObjects, areaObjects, type ObjectFrame } from "./areaObjects.ts";
import { behaviourEffect } from "./behaviourEffects.ts";
import { birdContact, liveHazards } from "./birdContact.ts";
import { deathSupport } from "./death.ts";
import {
  forcedTransitBankAdmissions,
  type ForcedTransitState,
  stepForcedTransit,
} from "./forcedTransit.ts";
import {
  type ForcedTransitForecast,
  forcedTransitTakeoffBody,
  forcedTransitTakeoffOrigin,
  forecastForcedTransit,
} from "./forcedTransitForecast.ts";
import { ordinaryTransitControl } from "./forcedTransitProfile.ts";
import { centreOf, objectStep, pathAt } from "./objectPaths.ts";
import { futureSupportSampler } from "./supportSampler.ts";
export { preparedZone } from "../boss/index.ts";
import { validateWalkEntries } from "../stage/index.ts";
import {
  clockedSupportPrediction,
  crumblingActors,
  crumblingPrediction,
  joinedPrediction,
  presentTerrain,
  supportPresent,
  type ZoneCrumblingWorld,
} from "./zoneCrumbling.ts";
import { zoneDecisionStreams, zoneStream } from "./zoneStreams.ts";

function behaviourGeometry(
  area: AreaLayout,
  terrain: readonly Rect[],
  present: (index: number) => boolean,
  zone: ZoneState,
): BehaviourWorld {
  const cached = areaObjects(area);
  if (
    cached.geometry &&
    terrain === area.solids &&
    cached.platforms.every((index) => {
      const at = zone.objects[index] ?? area.objects[index]!.origin;
      const origin = area.objects[index]!.origin;
      return at.x === origin.x && at.y === origin.y && present(index);
    })
  ) {
    return cached.geometry;
  }
  const platforms = cached.platforms.filter(present).map((index) => {
    const object = area.objects[index]!;
    return {
      collision: object.collision as "solid" | "ledge",
      owner: object,
      rect: rectAt(object, zone.objects[index] ?? object.origin),
    };
  });
  return { platforms, solids: terrain };
}

// What the player asks of the zone this step: the bird's input, and whether Use is held. Use
// acts on the step it goes down.
export interface ZoneInput extends BirdInput {
  readonly useHeld: boolean;
}

// area: the area he is in. attempt: 0, and one more after each restart; it reseeds the random
// motion, so a restart does not replay it. objects: each of the area's objects' top-left corner.
// seconds: time since he entered the area, which places the objects on their tracks. door: the
// index among the area's objects of the door he used, which holds the zone still while it
// opens and its room shows, until leaveRoom. cleared: he reached the area's last column, and
// turnedBack: he went back into its first column; either holds it still for good, cleared
// completing the zone and turnedBack leaving it as it was.
export interface ZonePulse extends ForcePulse {
  readonly id: number;
  readonly visual?: {
    readonly art: string;
    readonly animation: string;
    readonly offset: Point;
    readonly span?: true;
    readonly at: Point;
    readonly actor: ObjectLayout;
  };
}

export interface ZoneBark extends DialogueLine {
  readonly owner: {
    readonly area: string;
    readonly attempt: number;
    readonly objectIndex: number;
  };
}

// Why a boss's pursuit ended as an escape: Chibi got beyond its escape distance (or past an
// authored unreachable grace), or he entered a room door.
type ZoneEscapeCause = "distance" | "door";

// A boss's pursuit ending as an escape on one step. A death step reports none, and a boss's own
// death is never one.
interface ZoneEscape {
  readonly cause: ZoneEscapeCause;
  readonly owner: ZoneBark["owner"];
}

export interface ZoneState {
  // Crumbling support phases and contacts at the latest boundary; reset on area entry.
  readonly crumbling?: ZoneCrumblingWorld | undefined;
  readonly forcedTransit?: ForcedTransitState;
  readonly forcedTransitForecast?: ForcedTransitForecast | undefined;
  readonly sceneryPlayback?: readonly (SceneryPlaybackState | undefined)[] | undefined;
  readonly spotted: Readonly<Record<string, readonly number[]>>;
  // Per area, the bosses that have died this attempt; area links keep them dead, and a retry
  // restores them with the rest of the area.
  readonly defeated?: Readonly<Record<string, readonly number[]>>;
  readonly barks: readonly ZoneBark[];
  // The escapes of the step that produced this state. A held zone returns itself unchanged, so
  // read them when `steps` advances, as barks are.
  readonly escapes: readonly ZoneEscape[];
  readonly nextPulseId: number;
  readonly pulses: readonly ZonePulse[];
  readonly transients: readonly Transient[];
  readonly nextTransientId: number;
  readonly area: string;
  readonly attempt: number;
  readonly behaviours: readonly (BehaviourState | undefined)[];
  readonly bird: BirdState;
  readonly cleared: boolean;
  readonly death: ZoneDeath | undefined;
  readonly door: number | undefined;
  readonly objects: readonly Point[];
  readonly restarts: number;
  readonly seconds: number;
  readonly seed: number;
  readonly steps: number;
  readonly tracks: readonly Track[];
  readonly turnedBack: boolean;
  readonly useHeld: boolean;
}

export function areaOf(layout: ZoneLayout, area: string): AreaLayout {
  const found = layout.areas[area];
  if (!found) {
    throw new Error(`No area ${area}`);
  }
  return found;
}

// He arrives at the entry `link` names, the area's objects at the start of their tracks. The
// tracks draw from the attempt's motion streams, so each attempt rolls them afresh.
export function enterArea(
  tuning: BirdTuning,
  layout: ZoneLayout,
  link: AreaLink,
  zone: Pick<ZoneState, "attempt" | "restarts" | "seed" | "steps"> &
    Partial<Pick<ZoneState, "defeated" | "spotted">>,
): ZoneState {
  const area = areaOf(layout, link.area);
  const entry = area.entries[link.entry];
  if (!entry) {
    throw new Error(`No entry ${link.entry} in area ${link.area}`);
  }
  const bird = startBird(tuning, entry);
  const tracks = area.objects.map((object, index) =>
    motionTrack(object.motion, object.phase, zoneStream(zone, "motion", link.area, index)),
  );
  const positions = area.objects.map((object, index) =>
    object.behaviour ? object.origin : pathAt(object, tracks[index]!, 0),
  );
  const objects = positions.map((at, index) => {
    const object = area.objects[index]!;
    if (!object.orbit) {
      return at;
    }
    const host = area.objects[object.orbit.host]!;
    return orbitPosition(0, rectAt(host, positions[object.orbit.host]!), object.orbit, object);
  });
  return {
    ...zone,
    area: link.area,
    barks: [],
    behaviours: area.objects.some((object) => object.behaviour)
      ? area.objects.map((object, index) =>
          object.behaviour
            ? stepEncounter({ object, tuning }, undefined, {
                ...(zone.defeated?.[link.area]?.includes(index) && { defeated: true }),
                kind: "enter",
                target: bird,
              }).state
            : undefined,
        )
      : [],
    bird,
    cleared: false,
    crumbling: area.crumbling ? initialCrumblingWorld(area.crumbling) : undefined,
    death: undefined,
    door: undefined,
    escapes: [],
    nextPulseId: 0,
    nextTransientId: 0,
    objects,
    pulses: [],
    sceneryPlayback: undefined,
    seconds: 0,
    spotted: zone.spotted ?? {},
    tracks,
    transients: [],
    turnedBack: false,
    // Use must go down after he arrives, so a press held from before does not act.
    useHeld: true,
  };
}

// He leaves the room he is in for its door, standing where he was, the zone going on from
// where it held still. Use must go down again before it acts.
export function leaveRoom(zone: ZoneState): ZoneState {
  return { ...zone, door: undefined, useHeld: true };
}

// A conversation can activate its patrol only after closing. Re-entering the area creates a
// fresh inactive state again for every patrol with a scene.
export function activateBehaviour(index: number, zone: ZoneState): ZoneState {
  const behaviour = zone.behaviours[index];
  const active =
    behaviour && settleEncounter({ activated: true }, { events: [], state: behaviour }).state;
  return active === behaviour
    ? zone
    : {
        ...zone,
        behaviours: zone.behaviours.map((state, at) => (at === index ? active : state)),
      };
}

// The door Use opens: of the doors (Use objects) whose drawn rect, placed at, his drawn frame
// intersects at all, the one whose centre is nearest his; undefined where none is. A door is
// drawn over its whole rect (art's door sprites, tiles and placeholders fill it), so its rect is
// its drawn rect.
export function doorAt(
  tuning: BirdTuning,
  frame: Size,
  objects: readonly ObjectLayout[],
  at: readonly Point[],
  bird: BirdState,
): number | undefined {
  const drawn = birdFrameRect(tuning, frame, bird);
  const hers = centreOf(birdBox(tuning, bird));
  let nearest: { distance: number; index: number } | undefined;
  objects.forEach((object, index) => {
    const placed = at[index];
    if (object.collision !== "use" || placed === undefined) {
      return;
    }
    const rect = rectAt(object, placed);
    if (!rectsOverlap(drawn, rect)) {
      return;
    }
    const mine = centreOf(rect);
    const distance = Math.hypot(mine.x - hers.x, mine.y - hers.y);
    if (nearest === undefined || distance < nearest.distance) {
      nearest = { distance, index };
    }
  });
  return nearest?.index;
}

// The room behind the door he used, if he used one.
export function roomOf(layout: ZoneLayout, zone: ZoneState): string | undefined {
  return zone.door === undefined ? undefined : areaOf(layout, zone.area).objects[zone.door]?.room;
}

// Zone start prepares every area's pursuit maps, so no play step builds one.
export function startZone(tuning: BirdTuning, layout: ZoneLayout, seed: number): ZoneState {
  validateWalkEntries(tuning, layout);
  prepareZone(layout);
  return enterArea(tuning, layout, layout.start, { attempt: 0, restarts: 0, seed, steps: 0 });
}

// A failed attempt remains frozen until Retry is chosen. Reusing its layout keeps assembled
// terrain while the new attempt reseeds object motion and resets conversations.
export function retryZone(tuning: BirdTuning, layout: ZoneLayout, zone: ZoneState): ZoneState {
  return zone.death === undefined
    ? zone
    : enterArea(tuning, layout, layout.start, {
        attempt: zone.attempt + 1,
        restarts: zone.restarts + 1,
        seed: zone.seed,
        steps: zone.steps,
      });
}

// Observes only this tick's present supports: terrain and platforms that crumbling has not removed.
function transitObservation(
  skillProfiles: readonly BirdTuning[],
  tuning: BirdTuning,
  area: AreaLayout,
  kinds: AreaObjects,
  seconds: number,
  terrain: readonly Rect[],
  presentPlatforms: readonly number[],
  zone: ZoneState,
): ForcedTransitState | undefined {
  if (kinds.forcedTransit.length === 0 && !zone.forcedTransit) {
    return undefined;
  }
  const supports = presentPlatforms.map((index) => ({
    index,
    object: area.objects[index]!,
    rect: rectAt(area.objects[index]!, zone.objects[index] ?? area.objects[index]!.origin),
  }));
  const support = supports.find(({ rect }) => standsOn(tuning, zone.bird, rect));
  const box = birdBox(tuning, zone.bird);
  const terrainContact =
    zone.bird.grounded &&
    collisionCandidates(terrain, box).some((rect) => standsOn(tuning, zone.bird, rect));
  // Grounded only on a present support; a removed support's former top is not ground.
  const grounded = terrainContact || (zone.bird.grounded && support !== undefined);
  const bankAdmissions = grounded
    ? forcedTransitBankAdmissions(
        kinds.forcedTransit.map((index) => area.objects[index]!.forcedTransit!),
        box,
      )
    : [];
  const safeGround =
    grounded &&
    (terrainContact ||
      supports.some(
        ({ object, rect }) => !object.forcedTransit && standsOn(tuning, zone.bird, rect),
      ));
  const takeoffOrigin =
    support &&
    forcedTransitTakeoffOrigin(
      { area: zone.area, attempt: zone.attempt, dtSeconds: seconds, seconds: zone.seconds },
      zone.bird,
      {
        ...support,
        owner: support.object,
        state: zone.behaviours[support.index],
        track: zone.tracks[support.index]!,
      },
      zone.forcedTransitForecast,
    );
  const takeoffBody =
    support &&
    forcedTransitTakeoffBody(
      { area: zone.area, attempt: zone.attempt, dtSeconds: seconds, seconds: zone.seconds },
      {
        bird: zone.bird,
        skillProfiles,
        terrainSolids: terrain,
        tuning,
        unknownPush: zone.pulses.length > 0,
      },
      {
        ...support,
        owner: support.object,
        state: zone.behaviours[support.index],
        track: zone.tracks[support.index]!,
      },
      zone.forcedTransitForecast,
    );
  return stepForcedTransit(
    {
      bankAdmissions,
      grounded,
      ordinaryControl: ordinaryTransitControl(skillProfiles, tuning, zone.bird),
      riderBodyOrigin: { x: zone.bird.x, y: zone.bird.y },
      safeGround,
      ...(support && {
        support: {
          index: support.index,
          ordinaryJumpApexFeetY: takeoffBody
            ? ordinaryJumpApexFeetY(tuning, takeoffBody.takeoff.y)
            : undefined,
          ordinaryTakeoffOrigin: takeoffOrigin,
          origin: { x: support.rect.x, y: support.rect.y },
          ...(support.object.forcedTransit && { transit: support.object.forcedTransit }),
        },
      }),
    },
    zone.forcedTransit,
  );
}

// The physical part of one live zone step: object frames, with every behaviour object's perceive,
// decide and act, crumbling, forced transit, Chibi's body, transients, contact and death.
// stepZone adds spotting and escape barks, walk links and the stage exit to it.
interface ZoneBodyStep {
  // Each behaviour object's events this step, by object index.
  readonly events: readonly (readonly EncounterEvent[] | undefined)[];
  // The zone after the step, without its barks, walk link or exit; a death freezes it.
  readonly zone: ZoneState;
}

// Requires a live zone: no death, door, clear or turn back.
export function stepZoneBodies(
  prepared: PreparedZone,
  skillProfiles: readonly BirdTuning[],
  tuning: BirdTuning,
  layout: ZoneLayout,
  seconds: number,
  input: ZoneInput,
  zone: ZoneState,
): ZoneBodyStep {
  return stepZoneBodiesInternal(
    undefined,
    prepared,
    skillProfiles,
    tuning,
    layout,
    seconds,
    input,
    zone,
  );
}

function stepZoneBodiesInternal(
  observed: BehaviourObservation[] | undefined,
  prepared: PreparedZone,
  skillProfiles: readonly BirdTuning[],
  tuning: BirdTuning,
  layout: ZoneLayout,
  seconds: number,
  input: ZoneInput,
  zone: ZoneState,
): ZoneBodyStep {
  const world = stepWorld(prepared, skillProfiles, tuning, layout, seconds, zone);
  const {
    area,
    bodies,
    crumbling,
    forcedTransit,
    kinds,
    present,
    presentPlatforms,
    sceneryPlayback,
    terrain,
    time,
  } = world;
  const { objects, supportSampler } = resolveObjectFrames(observed, tuning, seconds, world, zone);
  const positions = objects.map((frame, index): Point =>
    frame === kinds.fixed[index] ? frame.object.origin : { x: frame.after.x, y: frame.after.y },
  );
  const platforms = presentPlatforms.map((index) => objects[index]!);
  const fixedSolids =
    terrain === area.solids &&
    kinds.fixedSolids &&
    kinds.solids.every((index) => objects[index] === kinds.fixed[index] && present(index));
  const solids = fixedSolids
    ? kinds.fixedSolids!
    : [...terrain, ...kinds.solids.filter(present).map((index) => objects[index]!.after)];
  const preparedBird = preparePlatformBird(tuning, terrain, solids, platforms, zone.bird);
  let bird = preparedBird.bird;
  const crushed = preparedBird.crushed;
  const { hazardIndices, hazards } = liveHazards(kinds, objects);
  const { behaviours, defeated, events } = settleBossDeaths(
    area,
    kinds,
    hazardIndices,
    hazards,
    positions,
    steppedBehaviours(kinds, objects, zone),
    objects.map((frame) => frame.behaviour?.events),
    zone,
  );
  const fixedLedges =
    kinds.fixedLedges &&
    kinds.ledges.every((index) => objects[index] === kinds.fixed[index] && present(index));
  const ledges = fixedLedges
    ? kinds.fixedLedges!
    : kinds.ledges.filter(present).map((index) => objects[index]!.after);
  const { nextPulseId, pulses, spawns } = emitEffects(objects, events, zone);
  const push = forcePulseVelocity(solids, seconds, pulses, birdBox(tuning, bird));
  const usePressed = input.useHeld && !zone.useHeld;
  const door = usePressed
    ? doorAt(tuning, layout.birdFrame, area.objects, positions, bird)
    : undefined;
  const playerInput = { ...input, dashPressed: usePressed && door === undefined, push };
  const dashing =
    (bird.dash?.remainingSeconds ?? 0) > EDGE || startsDash(tuning, playerInput, bird);
  const stepped = stepBirdWithSupport(tuning, solids, ledges, seconds, playerInput, bird);
  bird = stepped.bird;
  // The solver's actual collider reference names its owner; equal geometry never does.
  const birdSupport =
    stepped.support &&
    (area.crumbling?.some(({ supportId }) => supportId === stepped.support)
      ? stepped.support
      : area.objects[
          kinds.crumblingObjects.find((index) => objects[index]!.after === stepped.support) ?? -1
        ]);
  const remainingPulses = pulses.flatMap((pulse) => {
    const remaining = pulse.remaining - Math.max(0, seconds - pulse.start);
    return remaining > 0 ? [{ ...pulse, remaining, start: 0 }] : [];
  });
  const transientStep = stepTransients(
    { height: area.height, width: area.width, x: 0, y: 0 },
    solids,
    // Transients pass through path ledges and never come to rest on one.
    kinds.pathLedges.length > 0
      ? kinds.ledges
          .filter((index) => present(index) && !kinds.pathLedges.includes(index))
          .map((index) => objects[index]!.after)
      : ledges,
    seconds,
    birdBox(tuning, zone.bird),
    birdBox(tuning, bird),
    spawns,
    zone.transients,
    zone.nextTransientId,
  );
  bird = finishPlatformBird(seconds, preparedBird, bird);
  const crumblingAfter =
    crumbling &&
    endCrumblingFrame(
      area.crumbling!,
      {
        ...crumblingActors(
          tuning,
          area,
          bodies,
          birdSupport,
          positions,
          transientStep.entities,
          bird,
        ),
        timeSeconds: time,
      },
      crumbling,
    );
  const { bodyContact, bossContact, contact, overlap, swept } = birdContact(
    tuning,
    area,
    kinds,
    objects,
    hazardIndices,
    hazards,
    transientStep.contact,
    crushed,
    dashing,
    seconds,
    bird,
    zone,
  );
  const steps = zone.steps + 1;
  observed?.push({
    amount: 1,
    kind: "work",
    metadata: { area: zone.area, attempt: zone.attempt, tick: zone.steps },
    metric: "simulation_ticks",
  });
  if (
    bodyContact !== undefined ||
    transientStep.lethal ||
    crushed ||
    swept !== undefined ||
    bird.y > area.height ||
    overlap >= 0
  ) {
    const frozen: ZoneState = {
      ...zone,
      ...(defeated && { defeated }),
      ...(forcedTransit && { forcedTransit }),
      behaviours,
      bird,
      crumbling: crumblingAfter,
      nextPulseId,
      nextTransientId: transientStep.nextId,
      objects: positions,
      pulses: remainingPulses,
      sceneryPlayback,
      seconds: time,
      steps,
      transients: transientStep.entities,
      useHeld: input.useHeld,
    };
    return {
      events,
      zone: {
        ...frozen,
        death: {
          ...(contact && { contact }),
          position: { x: bird.x, y: bird.y },
          reason: crushed
            ? "crush"
            : bird.y > area.height
              ? "fall"
              : bossContact
                ? "boss"
                : "hazard",
          support: deathSupport(tuning, layout, frozen, bird),
          velocity: { x: bird.vx, y: bird.vy },
        },
      },
    };
  }
  const carrier = bird.grounded
    ? presentPlatforms.find((index) => standsOn(tuning, bird, objects[index]!.after))
    : undefined;
  const forcedTransitForecast =
    carrier !== undefined && area.objects[carrier]!.forcedTransit && seconds === STEP_SECONDS
      ? forecastForcedTransit(
          { area: zone.area, attempt: zone.attempt, dtSeconds: seconds, seconds: time },
          supportSampler(area.objects[carrier]!),
          {
            bird,
            skillProfiles,
            terrainSolids: terrain,
            tuning,
            unknownPush: remainingPulses.length > 0,
          },
          {
            index: carrier,
            owner: area.objects[carrier]!,
            rect: objects[carrier]!.after,
            state: behaviours[carrier],
            track: zone.tracks[carrier]!,
          },
        )
      : undefined;
  return {
    events,
    zone: {
      ...zone,
      ...(defeated && { defeated }),
      ...(forcedTransit && { forcedTransit }),
      behaviours,
      bird,
      crumbling: crumblingAfter,
      door,
      forcedTransitForecast,
      nextPulseId,
      nextTransientId: transientStep.nextId,
      objects: positions,
      pulses: remainingPulses,
      sceneryPlayback,
      seconds: time,
      steps,
      transients: transientStep.entities,
      useHeld: input.useHeld,
    },
  };
}

// The start of one live step: scenery playback, crumbling's opening phase commit, the supports
// present, the terrain, forced transit and the geometry every behaviour object perceives.
function stepWorld(
  prepared: PreparedZone,
  skillProfiles: readonly BirdTuning[],
  tuning: BirdTuning,
  layout: ZoneLayout,
  seconds: number,
  zone: ZoneState,
) {
  const area = areaOf(layout, zone.area);
  const time = zone.seconds + seconds;
  const playbackView = area.objects.some((object) => object.motion.playback === "once-visible")
    ? currentScreen(tuning, area, zone.bird)
    : undefined;
  const playback =
    playbackView &&
    area.objects.map((object, index) =>
      object.motion.playback === "once-visible"
        ? stepSceneryPlayback(
            { seconds, track: zone.tracks[index]!, view: playbackView },
            object,
            zone.sceneryPlayback?.[index],
          )
        : undefined,
    );
  const sceneryPlayback = playback?.map((frame) => frame?.state);

  const kinds = areaObjects(area);
  const groundMaps = prepared.areas.get(area);
  // A dead boss is no longer a body.
  const bodies = kinds.crumblingActors.filter((index) => !zone.behaviours[index]?.defeat);
  // One shared phase commit at the boundary, before any collider is constructed this tick.
  const prior =
    zone.crumbling ?? (area.crumbling ? initialCrumblingWorld(area.crumbling) : undefined);
  const crumbling =
    prior &&
    beginCrumblingFrame(
      area.crumbling!,
      {
        ...crumblingActors(
          tuning,
          area,
          bodies,
          undefined,
          zone.objects,
          zone.transients,
          zone.bird,
        ),
        timeSeconds: zone.seconds,
      },
      prior,
    );
  // Clocked supports collide by their state at the start of the step.
  const present = (index: number) =>
    (!kinds.crumblingObjects.includes(index) || supportPresent(crumbling, area.objects[index]!)) &&
    (!kinds.clockedSupports.includes(index) ||
      clockPresent(area.objects[index]!, zone.behaviours[index]));
  const terrain = presentTerrain(crumbling, area.solids);
  const presentPlatforms = kinds.platforms.filter(present);
  const forcedTransit = transitObservation(
    skillProfiles,
    tuning,
    area,
    kinds,
    seconds,
    terrain,
    presentPlatforms,
    zone,
  );
  const baseGeometry = {
    ...behaviourGeometry(area, terrain, present, zone),
    chunks: area.chunks,
    hazards: perceivedHazards(tuning, area, kinds, zone),
    targetedAttackWindow: forcedTransit?.attackWindow ?? "allowed",
  };
  const geometry = kinds.perception
    ? { ...baseGeometry, view: currentScreen(tuning, area, zone.bird) }
    : baseGeometry;
  return {
    area,
    bodies,
    crumbling,
    forcedTransit,
    geometry,
    groundMaps,
    kinds,
    playback,
    present,
    presentPlatforms,
    sceneryPlayback,
    terrain,
    time,
  };
}

type StepWorld = ReturnType<typeof stepWorld>;

// What a behaviour object perceives of each live hazard at the start of a step: its contact rect,
// and the occupancy of one that orbits, behaves, moves or reacts.
function perceivedHazards(
  tuning: BirdTuning,
  area: AreaLayout,
  kinds: AreaObjects,
  zone: ZoneState,
) {
  return kinds.hazards.flatMap((index) => {
    const object = area.objects[index]!;
    if (zone.behaviours[index]?.defeat) {
      return [];
    }
    const at = { ...(zone.objects[index] ?? object.origin) };
    const state = zone.behaviours[index];
    const rect = object.contact
      ? { ...spriteFrameOrigin(object.contact.frame, object, at), ...object.contact.frame }
      : contactBox(object, at, state?.facing ?? 1, state?.axis);
    const dynamic =
      object.orbit !== undefined ||
      object.behaviour !== undefined ||
      object.motion.algorithm !== "static" ||
      object.reaction.kind !== "none";
    return [
      {
        ...(dynamic
          ? hazardOccupancy(
              stepEncounter,
              tuning,
              area.objects,
              state,
              at,
              rect,
              zone.seconds,
              object,
            )
          : { rect }),
        owner: object,
      },
    ];
  });
}

// Each object's frame this step, resolved once, an orbit's host before it. The first traversing
// behaviour object resolves the present supports, which builds the support sampler every
// traversal world and the forced-transit forecast share.
function resolveObjectFrames(
  observed: BehaviourObservation[] | undefined,
  tuning: BirdTuning,
  seconds: number,
  world: StepWorld,
  zone: ZoneState,
) {
  const { area, crumbling, geometry, groundMaps, kinds, playback, presentPlatforms, time } = world;
  // Each object's frame this tick, and the objects whose frames are being resolved.
  const frames: (ObjectFrame | undefined)[] = new Array(area.objects.length);
  const resolving = new Uint8Array(area.objects.length);
  let supportFrames: readonly BehaviourPlatformFrame[] | undefined;
  let futureSupports: SupportSampler | undefined;
  // Every perceiver this tick shares the area bounds and the crumbling prediction.
  let traversalShared:
    { readonly bounds: Rect; readonly crumbling: CrumblingPrediction | undefined } | undefined;
  const traversalGeometry = (owner: ObjectLayout): BehaviourWorld => {
    supportFrames ??= presentPlatforms.map((index): BehaviourPlatformFrame => {
      const frame = resolveFrame(index);
      return {
        after: frame.after,
        before: frame.before,
        collision: frame.object.collision as "solid" | "ledge",
        owner: frame.object,
        ...(frame.behaviour && {
          segments: frame.behaviour.segments.map((segment) => ({
            endSeconds: zone.seconds + segment.end,
            from: rectAt(frame.object, segment.from),
            startSeconds: zone.seconds + segment.start,
            to: rectAt(frame.object, segment.to),
          })),
        }),
      };
    });
    futureSupports ??= futureSupportSampler(
      tuning,
      seconds,
      area,
      kinds,
      geometry,
      presentPlatforms,
      supportFrames,
      presentPlatforms.map((index) => resolveFrame(index).behaviour?.state),
      zone,
    );
    traversalShared ??= {
      bounds: { height: area.height, width: area.width, x: 0, y: 0 },
      crumbling: joinedPrediction(
        crumbling && crumblingPrediction(area, crumbling, time),
        kinds.clockedSupports.length > 0
          ? clockedSupportPrediction(area, kinds.clockedSupports, zone.behaviours, zone.seconds)
          : undefined,
      ),
    };
    return {
      ...geometry,
      traversalFrame: {
        ...(traversalShared.crumbling && { crumbling: traversalShared.crumbling }),
        bounds: traversalShared.bounds,
        dtSeconds: seconds,
        platforms: supportFrames.filter((frame) => frame.owner !== owner),
        timeSeconds: zone.seconds,
      },
    };
  };
  // The sampler the traversal worlds share, built with the first of them.
  const supportSampler = (owner: ObjectLayout): SupportSampler | undefined => {
    traversalGeometry(owner);
    return futureSupports;
  };
  const spottedBefore = zone.spotted[zone.area];
  const resolveFrame = (index: number): ObjectFrame => {
    const prior = frames[index];
    if (prior) {
      return prior;
    }
    const object = area.objects[index];
    if (!object || resolving[index]) {
      throw new Error("Invalid runtime orbit relationship");
    }
    resolving[index] = 1;
    const frame: ObjectFrame = (() => {
      if (object.orbit) {
        const host = area.objects[object.orbit.host]!;
        const resolved = resolveFrame(object.orbit.host);
        const before = rectAt(object, zone.objects[index] ?? object.origin);
        const after = rectAt(object, orbitPosition(time, resolved.after, object.orbit, object));
        if (object.collision === "ledge") {
          // A path ledge's static host gives it no legs; it carries by its before and after.
          return { after, before, behaviour: undefined, object };
        }
        const orbitLegs = orbitHostLegs(
          zone.seconds,
          time,
          host,
          zone.tracks[object.orbit.host]!,
          resolved.before,
          resolved.after,
        );
        return { after, before, behaviour: undefined, object, orbitLegs };
      }

      const before = zone.objects[index] ?? object.origin;
      const scenery = playback?.[index];
      if (scenery) {
        return {
          after: rectAt(object, scenery.at),
          before: rectAt(object, before),
          behaviour: undefined,
          object,
        };
      }

      const fixed = kinds.fixed[index];
      if (fixed && before.x === object.origin.x && before.y === object.origin.y) {
        return fixed;
      }
      // Perceive once per object per tick; deciding and acting read only this snapshot. A dead
      // boss perceives nothing.
      const prior = zone.behaviours[index];
      const behaves = object.behaviour !== undefined || prior?.defeat !== undefined;
      const traverses = behaves && !prior?.defeat && kinds.traversal[index];
      // The traversal world resolves the supports first, which builds their sampler.
      const world = traverses ? traversalGeometry(object) : geometry;
      const behaviour = behaves
        ? stepEncounter(
            {
              groundMap: groundMaps?.[index],
              object,
              observe: observed && {
                area: zone.area,
                attempt: zone.attempt,
                objectIndex: index,
                tick: zone.steps,
              },
              streams: zoneDecisionStreams(zone, zone.area, index),
              supports: traverses ? futureSupports : undefined,
              tuning,
            },
            prior ??
              stepEncounter({ object, tuning }, undefined, { kind: "enter", target: zone.bird })
                .state,
            {
              at: before,
              kind: "tick",
              seconds,
              target: zone.bird,
              ...(prior && !spottedBefore?.includes(index) && { unspotted: true }),
              world,
            },
          )
        : undefined;
      // Each step's diagnostics join the zone step's as that step ends.
      observed?.push(...(behaviour?.observations ?? []));
      const path = pathAt(object, zone.tracks[index] as Track, time);
      const after = behaviour?.at ?? objectStep(tuning, object, seconds, path, zone.bird, before);
      return { after: rectAt(object, after), before: rectAt(object, before), behaviour, object };
    })();
    resolving[index] = 0;
    frames[index] = frame;
    return frame;
  };
  return { objects: area.objects.map((_, index) => resolveFrame(index)), supportSampler };
}

// Each behaviour object's state after its step; a zone without behaviours keeps its empty list.
function steppedBehaviours(
  kinds: AreaObjects,
  objects: readonly ObjectFrame[],
  zone: ZoneState,
): ZoneState["behaviours"] {
  if (zone.behaviours.length === 0) {
    return zone.behaviours;
  }
  const next = kinds.emptyBehaviours.slice();
  for (const index of kinds.behaviours) {
    next[index] = objects[index]!.behaviour?.state;
  }
  return next;
}

// A boss on a red hazard or below the level dies as Chibi does; its pursuit ends without an
// escape, and it stays dead for the rest of the attempt.
function settleBossDeaths(
  area: AreaLayout,
  kinds: AreaObjects,
  hazardIndices: readonly number[],
  hazards: readonly Rect[],
  positions: readonly Point[],
  behaviours: ZoneState["behaviours"],
  events: readonly (EncounterStep["events"] | undefined)[],
  zone: ZoneState,
) {
  const killed = kinds.behaviours.flatMap((index) => {
    const state = behaviours[index];
    const killedBy =
      state &&
      bossDeath(
        area,
        hazards.filter((_, at) => hazardIndices[at] !== index),
        area.objects[index]!,
        positions[index]!,
        state,
      );
    return killedBy ? [{ index, killedBy, state }] : [];
  });
  if (killed.length === 0) {
    return { behaviours, defeated: zone.defeated, events };
  }
  const settledBehaviours = behaviours.slice();
  const settledEvents = events.slice();
  for (const { index, killedBy, state } of killed) {
    const settled = settleEncounter({ killedBy }, { events: events[index]!, state });
    settledBehaviours[index] = settled.state;
    settledEvents[index] = settled.events;
  }
  const deaths = settledEvents.flatMap((entries, index) =>
    entries?.some(({ kind }) => kind === "defeated") ? [index] : [],
  );
  return {
    behaviours: settledBehaviours,
    defeated: {
      ...zone.defeated,
      [zone.area]: [...(zone.defeated?.[zone.area] ?? []), ...deaths],
    },
    events: settledEvents,
  };
}

// The effects behaviour objects' actions emit this step: force pulses, numbered on from the
// zone's next pulse id after the pulses still running, and transient spawns.
function emitEffects(
  objects: readonly ObjectFrame[],
  events: readonly (EncounterStep["events"] | undefined)[],
  zone: ZoneState,
) {
  const pulses: ZonePulse[] = [...zone.pulses];
  let nextPulseId = zone.nextPulseId;
  const spawns: SpawnEvent[] = [];
  objects.forEach(({ object }, emitter) => {
    for (const event of events[emitter] ?? []) {
      if (event.kind !== "action") {
        continue;
      }
      const effect = behaviourEffect({ emitter, object }, event.action);
      if (effect.kind === "pulse") {
        pulses.push({ id: nextPulseId++, ...effect.pulse });
      } else {
        spawns.push(effect.spawn);
      }
    }
  });
  return { nextPulseId, pulses, spawns };
}

// One fixed step of the zone. Pure, so the game and a headless simulator run the same rules.
// Solid objects block like terrain and ledge objects only from above; standing on a moving one,
// he moves with it, and leaving it by a jump or a walk off its edge he keeps its speed along x
// until he lands. A solid one running into his side pushes him ahead of it. Touching a hazard,
// being pushed into a solid or falling out of the area freezes a death snapshot until an
// explicit retry starts the next attempt. His box reaching the last column clears the zone, and
// reaching back into its first column ends it uncleared (turnedBack).
// Use with his drawn frame over a door sets `door` (doorAt), and the zone holds still until
// leaveRoom.
// skillProfiles holds the bird tuning under each skill selection (SKILL_PROFILES in progress);
// only a tuning among them admits ordinary forced-transit control. prepared holds the pursuit
// maps zone start built (prepareZone); the step reads no cache of its own.
export function stepZone(
  prepared: PreparedZone,
  skillProfiles: readonly BirdTuning[],
  tuning: BirdTuning,
  layout: ZoneLayout,
  seconds: number,
  input: ZoneInput,
  zone: ZoneState,
): ZoneState {
  return stepZoneInternal(undefined, prepared, skillProfiles, tuning, layout, seconds, input, zone);
}

// A zone step with the behaviour diagnostics it gathered, in the order they arose.
interface ObservedZoneStep {
  readonly observations: readonly BehaviourObservation[];
  readonly zone: ZoneState;
}

// The same step as stepZone, returning its diagnostics beside the zone without adding them to
// saved or input state: each behaviour object's, then one simulation tick of work.
export function stepZoneObserved(
  prepared: PreparedZone,
  skillProfiles: readonly BirdTuning[],
  tuning: BirdTuning,
  layout: ZoneLayout,
  seconds: number,
  input: ZoneInput,
  zone: ZoneState,
): ObservedZoneStep {
  const observed: BehaviourObservation[] = [];
  return {
    observations: observed,
    zone: stepZoneInternal(observed, prepared, skillProfiles, tuning, layout, seconds, input, zone),
  };
}

function stepZoneInternal(
  observed: BehaviourObservation[] | undefined,
  prepared: PreparedZone,
  skillProfiles: readonly BirdTuning[],
  tuning: BirdTuning,
  layout: ZoneLayout,
  seconds: number,
  input: ZoneInput,
  zone: ZoneState,
): ZoneState {
  if (zone.death !== undefined || zone.cleared || zone.turnedBack || zone.door !== undefined) {
    return zone;
  }
  const area = areaOf(layout, zone.area);
  const body = stepZoneBodiesInternal(
    observed,
    prepared,
    skillProfiles,
    tuning,
    layout,
    seconds,
    input,
    zone,
  );
  const ownerOf = (objectIndex: number) => ({
    area: zone.area,
    attempt: zone.attempt,
    objectIndex,
  });
  const barks: ZoneBark[] = [];
  const seen = new Set(zone.spotted[zone.area] ?? []);
  body.events.forEach((events, index) => {
    for (const event of events ?? []) {
      if (event.kind === "spotted") {
        seen.add(index);
        barks.push({ ...event.bark, owner: ownerOf(index) });
      }
    }
  });
  const spotted = barks.length ? { ...zone.spotted, [zone.area]: [...seen] } : zone.spotted;
  const escapes: ZoneEscape[] = [];
  body.events.forEach((events, index) => {
    for (const event of events ?? []) {
      if (event.kind === "escaped" && event.cause === "distance") {
        barks.push({ ...event.bark, owner: ownerOf(index) });
        escapes.push({ cause: event.cause, owner: ownerOf(index) });
      }
    }
  });
  // An escape on a death step does not count.
  if (body.zone.death) {
    return { ...body.zone, barks, escapes: [], spotted };
  }
  const { bird, steps } = body.zone;
  const box = birdBox(tuning, bird);
  const atStageExit =
    layout.stageExit !== undefined &&
    layout.stageExit.area === zone.area &&
    rectsOverlap(box, layout.stageExit.rect);
  const link = atStageExit
    ? undefined
    : box.x < area.backX
      ? area.walkLinks?.left
      : box.x + box.width > area.exitX
        ? area.walkLinks?.right
        : undefined;
  if (link) {
    const arrival = enterArea(tuning, layout, link, {
      attempt: zone.attempt,
      ...(body.zone.defeated && { defeated: body.zone.defeated }),
      restarts: zone.restarts,
      seed: zone.seed,
      spotted,
      steps,
    });
    return {
      ...arrival,
      barks,
      bird: {
        ...arrival.bird,
        airJumpUsed: bird.airJumpUsed,
        dash: bird.dash,
        facing: bird.facing,
        jumpHeld: input.jumpHeld,
      },
      escapes,
    };
  }
  const door = atStageExit ? undefined : body.zone.door;
  // Entering a room door ends every engaged pursuit in the area as an escape, without a bark.
  const behaviours =
    door === undefined
      ? body.zone.behaviours
      : body.zone.behaviours.map((state, index) => {
          if (!state) {
            return state;
          }
          const settled = settleEncounter({ door: true }, { events: [], state });
          for (const event of settled.events) {
            if (event.kind === "escaped") {
              escapes.push({ cause: event.cause, owner: ownerOf(index) });
            }
          }
          return settled.state;
        });
  return {
    ...body.zone,
    barks,
    behaviours,
    cleared: layout.stageExit ? atStageExit : box.x + box.width > area.exitX,
    door,
    escapes,
    spotted,
    turnedBack: !atStageExit && box.x < area.backX,
  };
}
