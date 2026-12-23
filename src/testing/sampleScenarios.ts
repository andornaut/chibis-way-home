import { TILE } from "../data/screen.ts";
import type { AntagonistKind, Instance, ZoneLayout } from "../data/types/index.ts";
import type { ZoneInput } from "../rules/zone/index.ts";
import type { BossScenario } from "../sim/index.ts";
import { sampleArenaCase } from "./arenas.ts";
import { chunksLayout, ENCOUNTER_TICKS, withInstances } from "./encounterLayouts.ts";

// Each boss's sample arena: a floor, a deck six rows up and under it a nook every boss is too
// tall to enter, its two-row step from col 28 to col 38. Two boss-free chunks of the arena's
// height follow, so col 140 is on the far chunk's floor.
const SAMPLE_BOSSES = {
  Archie: "dog-antagonist",
  Bini: "bear-antagonist",
  Fert: "ferret-antagonist",
  Kiwi: "raccoon-antagonist",
  Pebble: "pigeon-antagonist",
  Trixi: "goose-antagonist",
} as const satisfies Readonly<Record<string, AntagonistKind>>;
type Boss = keyof typeof SAMPLE_BOSSES;
const SAMPLE_FILLERS: Readonly<Record<Boss, string>> = {
  Archie: "blue-vertical",
  Bini: "woodland-vertical",
  Fert: "apartment-tall",
  Kiwi: "home-vertical",
  Pebble: "industrial-tunnel",
  Trixi: "countryside-vertical",
};

interface Sample {
  readonly floor: number;
  readonly layout: () => ZoneLayout;
  readonly name: string;
}

export function sample(boss: Boss, extra: readonly Instance[] = []): Sample {
  const found = sampleArenaCase(SAMPLE_BOSSES[boss]);
  const id = found.arena.id;
  const library = extra.length > 0 ? withInstances(id, extra, found.library) : found.library;
  const fillers = ["broad-mesa", "low-central-crossing"].map(
    (base) => `${SAMPLE_FILLERS[boss]}-${base}`,
  );
  return {
    floor: found.arena.entry.row * TILE,
    layout: () => chunksLayout(found.recipe.theme, [id, ...fillers], library),
    name: `${id} ${found.recipe.theme}`,
  };
}

const STILL: ZoneInput = { jumpHeld: false, move: 0, useHeld: false };

// Chibi stands still where he is placed at tick 0, on the sample arena's entry floor.
export function standing(boss: Boss, label: string, col: number, ticks: number): BossScenario {
  const { floor, layout, name } = sample(boss);
  return {
    controller: () => () => STILL,
    layout,
    name: `${label} ${name} ${col} seed 1`,
    place: (tick) => (tick === 0 ? { x: col * TILE, y: floor } : undefined),
    seed: 1,
    ticks,
  };
}

// A perch eight rows above the sample arena's right deck, out of reach of any boss's jump. A
// synthetic placement.
const PERCH = { col: 43, cols: 4, rise: 14 } as const;
// A later placement: back on the perch, or at a column of the entry floor or of the floor the
// boss starts on.
type Stand = "perch" | { readonly col: number; readonly floor: "boss" | "entry" };
type Stands = readonly (readonly [tick: number, stand: Stand])[];

// Chibi stands on the perch from tick 0 and at each later stand from its tick.
export function perched(
  boss: Boss,
  label: string,
  later: Stands = [],
  ticks = ENCOUNTER_TICKS,
): BossScenario {
  const row = sampleArenaCase(SAMPLE_BOSSES[boss]).arena.entry.row - PERCH.rise;
  const { floor, layout, name } = sample(boss, [
    { character: "platform-ledge", col: PERCH.col, cols: PERCH.cols, role: "ledge", row },
  ]);
  const perch = { x: (PERCH.col + 1) * TILE, y: row * TILE };
  const body = layout().areas.main!.objects.find(
    ({ character }) => character === SAMPLE_BOSSES[boss],
  )!;
  const floors = { boss: body.origin.y + body.height, entry: floor };
  return {
    controller: () => () => STILL,
    layout,
    name: `${label} perch ${name} seed 1`,
    place: (tick) => {
      const stand = tick === 0 ? "perch" : later.find(([at]) => at === tick)?.[1];
      if (stand === undefined || stand === "perch") {
        return stand && perch;
      }
      return { x: stand.col * TILE, y: floors[stand.floor] };
    },
    seed: 1,
    ticks,
  };
}

// Dodge scenarios: each stands Chibi where one attack's gate and score hold as the attack
// cooldown ends, so the attack is told and its named dodges fork from the tell. The opening
// attack is told at the perch; a still Chibi on a boss's floor is reached before the cooldown
// ends, so he waits it out on the perch. Synthetic placements.

// Kiwi climbs and drops only at a Chibi above her, lined up under a clear climb.
export const KIWI_DROP = perched("Kiwi", "kiwi drop");
// Trixi opens with her charge, so her trap is due as the cooldown ends with Chibi beside her.
export const TRIXI_TRAP = perched("Trixi", "trixi trap", [[600, { col: 42, floor: "entry" }]], 900);
// Fert opens with his parcel, so his charge outscores it as the cooldown ends with Chibi on his
// floor inside the charge's band.
export const FERT_CHARGE = perched(
  "Fert",
  "fert charge",
  [[600, { col: 52, floor: "entry" }]],
  960,
);
// Bini opens with his growl unscored, so a special is due first: his maul, with Chibi beside
// him on the entry floor. Chibi waits out the next cooldown on the perch and stands on Bini's
// floor inside the charge's band as it ends, where the charge outscores both specials.
export const BINI_MAUL_CHARGE = perched(
  "Bini",
  "bini maul and charge",
  [
    [600, { col: 56, floor: "entry" }],
    [800, "perch"],
    [1300, { col: 62, floor: "entry" }],
    [1583, { col: 44, floor: "boss" }],
  ],
  1860,
);
// Pebble flies his swoop setup after a drop burst and swoops once the cooldown ends with him back
// in sight on that approach; from this stand his relocation lands in sight.
export const PEBBLE_SWOOP = standing("Pebble", "pebble swoop", 5, 1700);
