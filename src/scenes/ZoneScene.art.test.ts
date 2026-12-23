import type { Scene } from "phaser";
import { afterEach, expect, it, vi } from "vitest";

import { CHARACTERS } from "../data/characters.ts";
import { ZONE_MAP } from "../data/map.ts";
import type { PreparedStageGift } from "../progress/index.ts";

type Prepare = () => ReadonlySet<string>;
const gate = vi.hoisted(() => {
  const stop = vi.fn();
  return {
    enterWithArt: vi.fn<
      (scene: Scene, prepare: Prepare, enter: () => void, busy: () => unknown) => () => void
    >(() => stop),
    namesIn: vi.fn((_: unknown, plan: unknown) => new Set([plan as string])),
    stop,
  };
});
const strips = vi.hoisted(() => ({
  begin: vi.fn<(stage: string) => { finish(): void }>(() => ({ finish: () => undefined })),
}));
const save = vi.hoisted(() => ({
  commitStageGift: vi.fn(),
  prepareStageGift: vi.fn((): PreparedStageGift | undefined => undefined),
  recentStageChunks: vi.fn((): readonly (readonly string[])[] => []),
  recordStageChunks: vi.fn(),
}));
vi.mock("phaser", () => ({
  Input: {},
  Scale: {},
  Scene: class {},
  Scenes: { Events: { PRE_RENDER: "prerender" } },
}));
vi.mock("../ui/input/frameTurn.ts", () => ({ frameTurn: () => ({}) }));
vi.mock("./save.ts", () => save);
vi.mock("./startup/stageArt.ts", () => gate);
vi.mock("../loading/index.ts", async (original) => ({
  ...(await original<object>()),
  afterLoadingPaint: (ready: () => void) => {
    ready();
    return () => undefined;
  },
  beginStageLoading: strips.begin,
}));
vi.mock("../rules/stage/tiles.ts", async (original) => ({
  ...(await original<object>()),
  zoneLayout: (...args: unknown[]) => args.at(-1),
}));
vi.mock("../progress/save/runSummary.ts", () => ({ wholeRunSummary: () => ({}) }));

import { type ZoneData, ZoneScene } from "./ZoneScene.ts";

const NODE = ZONE_MAP.start;
const GIFT: PreparedStageGift = {
  giftRoom: null,
  previousVisit: null,
  stage: NODE,
  visit: { seed: 7, zone: ZONE_MAP.destinations[0]!.id },
};

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

// A played stage created up to the art gate, whose createReady only starts the stage.
function created() {
  vi.stubGlobal("window", { location: { search: "?assembly=0" } });
  save.prepareStageGift.mockReturnValue(GIFT);
  const shutdown: unknown[] = [];
  const loadPlan = vi.fn();
  const scene = Object.assign(new ZoneScene() as object, {
    cache: {},
    createReady(this: { startStage(): void }) {
      this.startStage();
    },
    drawBird: vi.fn(),
    drawObjects: vi.fn(),
    drawProgress: vi.fn(),
    events: {
      off: vi.fn(),
      on: vi.fn(),
      once: (event: string, listener: unknown) => event === "shutdown" && shutdown.push(listener),
    },
    game: { events: { off: vi.fn(), once: vi.fn() } },
    input: { enabled: true },
    loadPlan,
    manifest: { tilesets: [] },
  }) as unknown as { create(): void; init(data: ZoneData): void; startStage(): void };
  scene.init({ node: NODE });
  scene.create();
  const [, prepare, enter, busy] = gate.enterWithArt.mock.calls[0]!;
  return { busy, enter, loadPlan, prepare, scene, shutdown };
}

it("commits nothing and builds nothing until the art gate enters the stage", () => {
  const { enter, loadPlan, prepare, scene, shutdown } = created();
  expect(gate.enterWithArt).toHaveBeenCalledOnce();
  expect(shutdown).toContain(gate.stop);
  expect(save.prepareStageGift).not.toHaveBeenCalled();

  // The gate plans the entry to name its tilesets: nothing is saved or built.
  const [plan] = prepare();
  expect(gate.namesIn).toHaveBeenCalledExactlyOnceWith(CHARACTERS, plan);
  expect(loadPlan).not.toHaveBeenCalled();
  expect(save.commitStageGift).not.toHaveBeenCalled();
  expect(save.recordStageChunks).not.toHaveBeenCalled();

  // The stage that enters is the one the gate checked.
  enter();
  expect(loadPlan).toHaveBeenCalledExactlyOnceWith(plan);
  expect(save.prepareStageGift).toHaveBeenCalledOnce();
  expect(save.commitStageGift).toHaveBeenCalledExactlyOnceWith(GIFT);
  expect(save.recordStageChunks).toHaveBeenCalledOnce();

  // A later entry of the scene plans afresh.
  scene.startStage();
  expect(save.prepareStageGift).toHaveBeenCalledTimes(2);
});

it("plans afresh for another entry than the one the gate checked", () => {
  const { prepare, scene } = created();
  prepare();
  scene.init({ node: NODE });
  scene.startStage();
  expect(save.prepareStageGift).toHaveBeenCalledTimes(2);
});

it("plans the stage as it enters when the gate had no need to", () => {
  const { enter, loadPlan } = created();
  enter();
  expect(save.prepareStageGift).toHaveBeenCalledOnce();
  expect(loadPlan).toHaveBeenCalledOnce();
  expect(save.commitStageGift).toHaveBeenCalledExactlyOnceWith(GIFT);
});

it("gives the gate the stage's loading strip for a Retry", () => {
  const { busy } = created();
  expect(strips.begin).not.toHaveBeenCalled();
  expect(busy()).toBe(strips.begin.mock.results[0]!.value);
  expect(strips.begin).toHaveBeenCalledExactlyOnceWith(NODE);
});
