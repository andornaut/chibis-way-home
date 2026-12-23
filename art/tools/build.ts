// Rebuild the art on art-kit's build runner: run `node art/tools/<set>.ts build` for every set, each
// after the sets in NEEDS, and stop at the first failure.
//
// Each selected producer replaces its fragment. The terminal combines all fragments
// with the independent hand entries and publishes the served manifest.
//
// --check fails when the rebuild changes, removes or adds a file under CHECK_PATHS (art/ and every
// path the builds write), and lists those paths. It also fails on any file there that no set's
// OUTPUTS and no STATIC entry claims, such as a file a set no longer writes, and lists it as
// `!\tpath`; every set's outputs count, selected or not. It needs no git, so it runs in a copy of
// the checkout without .git. Builds are deterministic, so on a clean checkout every difference is a
// generator change.
//
// Run from the repository root in the node:24.24.0 check container. It spawns only node and reaches
// no network.
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";

import { buildCommand, type BuildSets, nodeBuild } from "@andornaut/art-kit/build/build";

import { buildFromSprites, CONTACT_MANIFEST_ENTRY } from "./contactSilhouettes.ts";
import { BACKDROPS_DIR } from "./imageArt.ts";
import { servedFontGlyphInput } from "./inputs/glyphs.ts";
import {
  HAND_IMAGES,
  handImagePath,
  handManifestInput,
  manifestFragmentPath,
  writeManifest,
} from "./manifest.ts";
import * as pixel from "./pixel.ts";

const USAGE = `Usage:
  node art/tools/build.ts [--check] [SET...]   rebuild every set, or each SET and the sets that read
                                               its exports, in dependency order; --check then fails
                                               on any file the rebuild changed, removed or added
                                               under art/ or the paths the builds write
                                               (public/art/, public/favicon.ico, public/icons/),
                                               and on any file there that no set's outputs and no
                                               static entry claims
  node art/tools/build.ts --validate           fail when art-validation.json no longer matches the
                                               declared inputs and shipped files; runs no producer
  node art/tools/build.ts --plan               print as JSON the sets a regeneration would rebuild;
                                               runs no producer
  node art/tools/build.ts --regenerate         rebuild the sets with changed inputs or outputs and
                                               update art-validation.json
  node art/tools/build.ts --regenerate-all     rebuild every set and rewrite art-validation.json`;

// Every set with a build command, each declared after the sets it needs. Declaration order breaks
// ties in the build order.
const SETS = [
  "achievementIcons",
  "antagonists",
  "apartment",
  "apartmentProps",
  "apartmentWayfinding",
  "backgroundFlora",
  "bear",
  "bird",
  "bossRemoval",
  "cast",
  "countryside",
  "depot",
  "ferret",
  "ferretAntagonist",
  "ferretParcel",
  "floor1",
  "fonts",
  "goose",
  "homecity",
  "icons",
  "industrial",
  "industrialUnderwater",
  "largeWildlife",
  "logo",
  "map",
  "obstacles",
  "palette",
  "park",
  "pigeonAntagonist",
  "pigeonPortrait",
  "raccoon",
  "roomBuildings",
  "roomDoors",
  "skillIcons",
  "speakerPortraits",
  "ui",
  "woodland",
  "woodlandFauna",
  "zoneThemes",
  "contactSilhouettes",
  "start",
  "manifest",
] as const;

type ArtSet = (typeof SETS)[number];

const MANIFEST_PRODUCERS: readonly ArtSet[] = [
  "achievementIcons",
  "antagonists",
  "apartment",
  "apartmentProps",
  "apartmentWayfinding",
  "backgroundFlora",
  "bear",
  "bird",
  "bossRemoval",
  "cast",
  "contactSilhouettes",
  "countryside",
  "depot",
  "ferret",
  "ferretAntagonist",
  "ferretParcel",
  "floor1",
  "goose",
  "homecity",
  "industrial",
  "industrialUnderwater",
  "largeWildlife",
  "logo",
  "map",
  "obstacles",
  "palette",
  "park",
  "pigeonAntagonist",
  "pigeonPortrait",
  "raccoon",
  "roomBuildings",
  "roomDoors",
  "skillIcons",
  "speakerPortraits",
  "start",
  "ui",
  "woodland",
  "woodlandFauna",
  "zoneThemes",
];

// The sets each set runs after.
const NEEDS: Readonly<Partial<Record<ArtSet, readonly ArtSet[]>>> = {
  // Reads the exported sheets and manifest entries of every sprite marked contact="silhouette".
  contactSilhouettes: [
    "antagonists",
    "bear",
    "ferretAntagonist",
    "goose",
    "pigeonAntagonist",
    "raccoon",
  ],
  // Reads palette.json.
  start: ["palette"],
  manifest: MANIFEST_PRODUCERS,
};

// The modules in art/tools/ that are not sets: shared drawing code, the command line and this file.
const NOT_SETS = [
  "backgroundPalette",
  "backgroundTonePolicy",
  "backgroundTones",
  "build",
  "cli",
  "imageArt",
  "nature",
  "pixel",
  "previewText",
];

// art/, which no build writes, and every path a build writes.
const CHECK_PATHS = ["art", "public/art", "public/favicon.ico", "public/icons"];

// Served file paths for the given keys: one PNG per backdrop, and a PNG sheet and its json data
// per sprite or tileset.
const backdrops = (...keys: readonly string[]): string[] =>
  keys.map((key) => `${BACKDROPS_DIR}/${key}.png`);
const sheets = (directory: string, keys: readonly string[]): string[] =>
  keys.flatMap((key) => [`${directory}/${key}.json`, `${directory}/${key}.png`]);
const sprites = (...keys: readonly string[]): string[] => sheets(pixel.SPRITES, keys);
const tilesets = (...keys: readonly string[]): string[] => sheets(pixel.TILESETS, keys);

const CONTACT_SILHOUETTES = "public/art/contact-silhouettes.json";

// Every shipped file each set writes. Producer fragments are added to the ownership table below.
const OUTPUTS: Readonly<Record<ArtSet, readonly string[]>> = {
  achievementIcons: [...sprites("icon-achievement", "icon-achievements")],
  antagonists: [...sprites("dog-antagonist", "portrait-dog")],
  apartment: [
    ...backdrops(
      "apartment-exterior-mid",
      "apartment-facade",
      "apartment-far",
      "apartment-sky",
      "apartment-wall-lobby",
      "apartment-wall-penthouse",
      "apartment-wall-pool",
      "apartment-wall-residential",
      "apartment-wall-restaurant",
      "apartment-wall-spa",
    ),
    ...sprites("apartment-chandelier", "apartment-chandelier-chain", "apartment-chandelier-mount"),
    ...tilesets("tiles-apartment"),
  ],
  apartmentProps: [
    ...backdrops(
      "apartment-lobby-sofa",
      "apartment-pool-water",
      "apartment-residential-shelf",
      "apartment-restaurant-counter",
      "apartment-spa-screen",
    ),
  ],
  apartmentWayfinding: [...backdrops("apartment-stairwell", "apartment-stairwell-down")],
  backgroundFlora: [...sprites("background-reeds")],
  bear: [...sprites("bear-antagonist", "bear-growl-wave", "portrait-bear")],
  bird: [...sprites("bird", "portrait-bird"), "public/art/images/crash-bird.png"],
  bossRemoval: [...sprites("boss-removal")],
  cast: [...sprites("dog-pug", "pigeon")],
  contactSilhouettes: [CONTACT_SILHOUETTES],
  countryside: [
    ...backdrops(
      "countryside-far",
      "countryside-sky",
      "countryside-windmill",
      "farmland-barn",
      "farmland-fence",
      "farmland-mid",
      "river-mid",
      "river-reeds",
    ),
    ...sprites("windmill-sail-ledge", "windmill-spoke"),
    ...tilesets("tiles-countryside"),
  ],
  depot: [...backdrops("depot-loading-bay", "depot-wall", "parcel-open")],
  ferret: [...sprites("ferret", "portrait-ferret")],
  ferretAntagonist: [...sprites("ferret-antagonist")],
  ferretParcel: [...sprites("ferret-parcel")],
  floor1: [
    ...backdrops(
      "facade-brownstone",
      "facade-one-storey",
      "fire-escape-railing",
      "roofline-brownstone",
      "storefront-cafe",
      "storefront-noodle-bar",
      "street-boundary-mid",
      "street-city-far",
      "street-city-mid",
      "street-sky",
      "walk-signal",
    ),
    ...sprites("crosswalk-signal"),
    ...tilesets("tiles-lobby"),
  ],
  fonts: [
    "art/generated/fonts/font-body.fnt",
    "art/generated/fonts/font-body.png",
    "public/art/fonts/chibi-sans/ChibiSans-Bold.woff2",
    "public/art/fonts/chibi-sans/ChibiSans-Regular.woff2",
    "public/art/fonts/chibi-sans/OFL.txt",
  ],
  goose: [...sprites("goose-antagonist", "goose-trap")],
  homecity: [
    ...backdrops(
      "homecity-awning",
      "homecity-far",
      "homecity-sky",
      "neighbourhood-mid",
      "neighbourhood-wall",
      "outskirts-mid",
      "outskirts-wall",
    ),
    ...sprites("homecity-awning-ledge"),
    ...tilesets("tiles-homecity"),
  ],
  icons: [
    "public/art/favicon-16.png",
    "public/art/favicon.png",
    "public/favicon.ico",
    "public/icons/apple-touch-icon.png",
    "public/icons/icon-192.png",
    "public/icons/icon-512.png",
    "public/icons/icon-maskable-512.png",
  ],
  industrial: [
    ...backdrops(
      "freight-gantry",
      "freight-gantry-rail",
      "freight-mid",
      "industrial-far",
      "industrial-sky",
      "warehouse-loading-bay",
      "warehouse-mid",
      "warehouse-wall",
    ),
    ...sprites("freight-crane-cable", "freight-crane-container"),
    ...tilesets("tiles-industrial"),
  ],
  industrialUnderwater: [...backdrops("industrial-underwater-window")],
  largeWildlife: [...sprites("background-deer-large")],
  logo: ["public/art/logo-icon.png", "public/art/logo-nav.png", "public/art/logo.png"],
  map: [
    ...sprites(
      "map-bird",
      "map-icon-apartment",
      "map-icon-blue-cityscape",
      "map-icon-countryside",
      "map-icon-home-city",
      "map-icon-industrial",
      "map-icon-woodland",
      "map-icon-zone",
      "map-paper",
      "map-region-apartment",
      "map-region-blue-cityscape",
      "map-region-countryside",
      "map-region-home-city",
      "map-region-industrial",
      "map-region-woodland",
      "map-zone",
    ),
  ],
  obstacles: [...tilesets("tiles-platforming")],
  palette: ["public/art/palette.json"],
  park: [
    ...backdrops(
      "park-bandstand",
      "park-bench",
      "park-city",
      "park-clouds",
      "park-far-trees",
      "park-lamp",
      "park-sky",
      "park-tree",
      "park-treetops",
    ),
    ...sprites("park-boat", "park-gate"),
    ...tilesets("tiles-park"),
  ],
  pigeonAntagonist: [...sprites("pigeon-antagonist", "pigeon-poop")],
  pigeonPortrait: [...sprites("portrait-pigeon")],
  raccoon: [...sprites("raccoon-antagonist")],
  roomBuildings: [
    ...backdrops(
      "room-building-blue-cityscape",
      "room-building-countryside",
      "room-building-home-city",
      "room-building-industrial",
      "room-building-woodland",
    ),
  ],
  roomDoors: [
    ...backdrops("apartment-room-door", "apartment-stairwell-door"),
    ...tilesets("tiles-street"),
  ],
  skillIcons: [...sprites("icon-skill-dash", "icon-skill-double-jump", "icon-skill-speedy")],
  speakerPortraits: [
    ...sprites("portrait-goose", "portrait-mallow", "portrait-raccoon", "portrait-tip"),
  ],
  start: ["public/art/images/start-background.png"],
  manifest: [pixel.MANIFEST],
  ui: [
    ...sprites(
      "icon-browser-menu",
      "icon-install",
      "icon-ios-share",
      "icon-reduced-motion",
      "icon-settings-nav",
      "ui-button",
      "ui-button-primary",
      "ui-close",
      "ui-dialogue-box",
      "ui-focus",
      "ui-icon-button",
      "ui-move-hint",
      "ui-move-knob",
      "ui-name-tab",
      "ui-nav-bar",
      "ui-play-mark",
      "ui-portrait-frame",
      "ui-quit",
      "ui-resume",
      "ui-settings-card",
      "ui-switch",
    ),
  ],
  woodland: [
    ...backdrops(
      "forest-mid",
      "forest-mid-birch",
      "forest-mid-conifers",
      "forest-shrub",
      "forest-tree",
      "ravine-mid",
      "ravine-rock",
      "woodland-far",
      "woodland-far-conifers",
      "woodland-sky",
    ),
    ...sprites("woodland-gust-emitter", "woodland-gust-stream"),
    ...tilesets("tiles-woodland"),
  ],
  woodlandFauna: [...sprites("background-deer", "background-swallow")],
  zoneThemes: ["public/art/zone-themes.json"],
};

// Hand-kept paths under CHECK_PATHS that no set writes: documentation, font sources and generator
// sources. The hand-captured stage previews listed in the independent hand image registry are added at run time.
const STATIC = [
  "art/README.md",
  "art/controls.md",
  "art/fonts",
  "art/icons/icon-fps-counter.svg",
  "art/inventory.md",
  "art/layout.md",
  "art/style-guide.md",
  "art/tools",
];

const TOOLS = { directory: "art/tools" };

function buildProducer(set: ArtSet, fragment: string | undefined): void {
  const previousGrouped = process.env.CHIBI_ART_GROUPED;
  const previousFragment = process.env.CHIBI_ART_MANIFEST_FRAGMENT;
  const directory = fragment ? dirname(fragment) : undefined;
  if (directory) {
    mkdirSync(directory, { recursive: true });
  }
  const temporary = directory ? mkdtempSync(join(directory, ".producer-")) : undefined;
  try {
    process.env.CHIBI_ART_GROUPED = "1";
    if (temporary) {
      process.env.CHIBI_ART_MANIFEST_FRAGMENT = join(temporary, "entries.json");
    } else {
      delete process.env.CHIBI_ART_MANIFEST_FRAGMENT;
    }
    nodeBuild(TOOLS, set)();
    if (fragment && temporary) {
      renameSync(join(temporary, "entries.json"), fragment);
    }
  } finally {
    if (previousGrouped === undefined) {
      delete process.env.CHIBI_ART_GROUPED;
    } else {
      process.env.CHIBI_ART_GROUPED = previousGrouped;
    }
    if (previousFragment === undefined) {
      delete process.env.CHIBI_ART_MANIFEST_FRAGMENT;
    } else {
      process.env.CHIBI_ART_MANIFEST_FRAGMENT = previousFragment;
    }
    if (temporary) {
      rmSync(temporary, { recursive: true, force: true });
    }
  }
}

function buildContacts(fragment: string): void {
  const sprites = NEEDS.contactSilhouettes!.flatMap((set) => {
    const entries = JSON.parse(readFileSync(manifestFragmentPath(set), "utf8")) as {
      sprites: pixel.ManifestEntry[];
    };
    return entries.sprites;
  });
  buildFromSprites(sprites);
  pixel.writeJson({}, fragment, { data: [CONTACT_MANIFEST_ENTRY] });
}

// Runtime-local tool imports used by each producer, including transitive helpers.
const TOOL_INPUTS: Partial<Record<ArtSet, readonly string[]>> = {
  achievementIcons: ["fonts", "imageArt", "previewText"],
  antagonists: ["imageArt"],
  apartment: ["backgroundTonePolicy", "fonts", "imageArt", "previewText"],
  apartmentProps: ["backgroundTonePolicy", "fonts", "imageArt", "previewText"],
  apartmentWayfinding: ["backgroundTonePolicy", "floor1", "imageArt", "roomDoors", "ui"],
  bird: ["imageArt"],
  countryside: ["backgroundTonePolicy", "fonts", "imageArt", "previewText"],
  depot: [
    "apartmentWayfinding",
    "backgroundTonePolicy",
    "floor1",
    "fonts",
    "imageArt",
    "previewText",
    "roomDoors",
    "ui",
  ],
  ferretAntagonist: ["bird", "ferret", "imageArt"],
  floor1: ["apartmentWayfinding", "backgroundTonePolicy", "imageArt", "roomDoors", "ui"],
  goose: ["bird", "imageArt", "obstacles"],
  homecity: ["backgroundTonePolicy", "fonts", "imageArt", "nature", "previewText"],
  icons: ["bird", "imageArt"],
  industrial: ["backgroundTonePolicy", "fonts", "imageArt", "previewText"],
  industrialUnderwater: ["imageArt"],
  logo: ["bird", "imageArt"],
  obstacles: ["imageArt"],
  park: ["backgroundTonePolicy", "imageArt", "nature"],
  pigeonAntagonist: ["imageArt"],
  roomBuildings: [
    "apartmentWayfinding",
    "backgroundTonePolicy",
    "floor1",
    "imageArt",
    "roomDoors",
    "ui",
  ],
  roomDoors: ["apartmentWayfinding", "backgroundTonePolicy", "floor1", "imageArt", "ui"],
  woodland: ["backgroundTonePolicy", "fonts", "imageArt", "nature", "previewText"],
};

const SHARED_INPUTS = [
  ".nvmrc",
  "art/tools/backgroundPalette.ts",
  "art/tools/build.ts",
  "art/tools/cli.ts",
  "art/tools/pixel.ts",
  "art/tools/zoneThemes.ts",
  "package-lock.json",
  "package.json",
  "src/data/screen.ts",
  "tests/container/Dockerfile",
];

// Runtime closure of the glyph collector, excluding its projected authored files.
const FONT_RAW_INPUTS = [
  "art/fonts/liberation",
  "art/tools/inputs/glyphs.ts",
  "src/data/archetypes.ts",
  "src/data/backgrounds.ts",
  "src/data/behaviours.ts",
  "src/data/bird.ts",
  "src/data/bossScorers.ts",
  "src/data/chunkTemplates.ts",
  "src/data/chunks.ts",
  "src/data/forcedTransit.ts",
  "src/data/hazardChunks.ts",
  "src/data/map.ts",
  "src/data/obstacleBehaviours.ts",
  "src/data/obstacleCharacters.ts",
  "src/data/obstacleTuning.ts",
  "src/data/orbitHazardChunks.ts",
  "src/data/skills.ts",
  "src/data/stageProgress.ts",
  "src/data/valleyFloors.ts",
  "src/data/woodlandScenery.ts",
  "src/data/zone1.ts",
  "src/data/zone2.ts",
  "src/data/zone3.ts",
  "src/data/zone4.ts",
  "src/data/zone5.ts",
  "src/data/zone6.ts",
  "src/progress/achievements.ts",
  "src/progress/gifts.ts",
  "src/progress/index.ts",
  "src/progress/map.ts",
  "src/progress/mapDestinations.ts",
  "src/progress/opening.ts",
  "src/progress/recentChunks.ts",
  "src/progress/save/achievements.ts",
  "src/progress/save/progress.ts",
  "src/progress/save/runSummary.ts",
  "src/progress/save/stats.ts",
  "src/progress/skills.ts",
  "src/progress/stageCompletion.ts",
  "src/progress/tips.ts",
  "src/ui/chrome/uiFontCodePoints.ts",
];

const HAND_PATHS = HAND_IMAGES.map(handImagePath);
const VALIDATION_OUTPUTS = ["art/generated", "public/art", "public/favicon.ico", "public/icons"];
const VALIDATION_MODES = new Set(["--plan", "--validate", "--regenerate", "--regenerate-all"]);
const BODY_SPRITES = {
  antagonists: "dog-antagonist",
  bear: "bear-antagonist",
  ferretAntagonist: "ferret-antagonist",
  goose: "goose-antagonist",
  pigeonAntagonist: "pigeon-antagonist",
  raccoon: "raccoon-antagonist",
};

const NEEDS_OUTPUTS: Partial<Record<ArtSet, Readonly<Record<string, readonly string[]>>>> = {
  contactSilhouettes: Object.fromEntries(
    Object.entries(BODY_SPRITES).map(([set, key]) => [
      set,
      [...sprites(key), manifestFragmentPath(set)],
    ]),
  ),
  manifest: Object.fromEntries(MANIFEST_PRODUCERS.map((set) => [set, [manifestFragmentPath(set)]])),
  start: { palette: ["public/art/palette.json"] },
};

function artInputs(set: ArtSet): string[] {
  const helpers = TOOL_INPUTS[set] ?? [];
  return [
    `art/tools/${set}.ts`,
    ...helpers.map((name) => `art/tools/${name}.ts`),
    ...(helpers.includes("backgroundTonePolicy") ? ["art/tools/backgroundTones.ts"] : []),
    ...(set === "fonts" ? FONT_RAW_INPUTS : []),
    ...(set === "roomBuildings" ? ["src/data/roomBuildings.ts"] : []),
  ];
}

const VALIDATION_INPUTS = [
  ...new Set([
    ...SHARED_INPUTS.filter((path) => !path.startsWith("art/tools/")),
    "art/tools",
    "art/fonts/liberation",
    ...FONT_RAW_INPUTS.filter((path) => path.startsWith("src/")),
    ...servedFontGlyphInput.paths,
    "src/data/roomBuildings.ts",
    ...HAND_PATHS,
  ]),
];

const BUILD_SETS: BuildSets = Object.fromEntries(
  SETS.map((set) => {
    const fragment = MANIFEST_PRODUCERS.includes(set) ? manifestFragmentPath(set) : undefined;
    const build =
      set === "manifest"
        ? () => writeManifest(MANIFEST_PRODUCERS, pixel.MANIFEST)
        : set === "contactSilhouettes"
          ? () => buildContacts(fragment!)
          : () => buildProducer(set, fragment);
    return [
      set,
      {
        build,
        needs: NEEDS[set] ?? [],
        needsOutputs: NEEDS_OUTPUTS[set] ?? {},
        inputs: artInputs(set),
        ...(set === "fonts" ? { derivedInput: servedFontGlyphInput } : {}),
        ...(set === "manifest"
          ? { derivedInput: { paths: HAND_PATHS, read: handManifestInput } }
          : {}),
        outputs: fragment ? [...OUTPUTS[set], fragment] : OUTPUTS[set],
      },
    ];
  }),
);

if (import.meta.main) {
  const argv = process.argv.slice(2);
  const validating = VALIDATION_MODES.has(argv[0] ?? "");
  process.exitCode = await buildCommand(
    {
      check: {
        outputs: true,
        paths: validating ? VALIDATION_OUTPUTS : CHECK_PATHS,
        static: validating ? HAND_PATHS : [...STATIC, ...HAND_PATHS],
      },
      modules: { ...TOOLS, nonSets: NOT_SETS },
      sets: BUILD_SETS,
      strictOrder: true,
      usage: USAGE,
      validation: {
        manifest: "art-validation.json",
        inputPaths: VALIDATION_INPUTS,
        sharedInputs: SHARED_INPUTS,
      },
    },
    argv,
  );
}
