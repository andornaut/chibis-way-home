/**
 * UI art: the dialogue box, touch controls, start screen and cards, at the 720x360 base resolution.
 *
 * Usage:
 *   node art/tools/ui.ts build             write public/art/sprites/<key>.png + .json and list them in
 *                                          the manifest
 *   node art/tools/ui.ts preview OUT.png   a contact sheet of every frame
 *
 * Run from the repository root. Text is never baked in: the game sets it as HTML text in the roles
 * of the style guide's typography scale. Placement, sizes on screen and press areas belong to the
 * runtime layout (src/data/layout.ts, src/ui/layout/), art/layout.md and art/controls.md; this
 * header describes the drawn frames. Offsets are in base pixels, from the frame's top-left.
 *
 * Nine-slice textures carry their margins (left, top, right, bottom) as a sheet slice named
 * after the key and as "slice" in the manifest entry. Single-state art has one tag, "rest", at
 * 100ms. Every tag loops.
 *
 * Dialogue
 * - ui-dialogue-box, 480x60. Navy, ink border with cut corners, slate rim top-left, dslate
 *   bottom-right. Body text cream.
 * - ui-portrait-frame, 52x52. Recessed dslate well round the 48px portrait slot, 2px in.
 * - ui-name-tab, nine-slice 12x20, margins 2,2,2,2; tags amber, green, pink, tan (the fill; one per
 *   speaker). Name ink.
 *
 * Touch controls (the game draws the live move hint and knob as SVG; Use and Jump are Game Kit HUD
 * discs)
 * - ui-move-hint, 75x75, centre pixel 37,37: an open ring 73px across with no face, a 2px cream
 *   band between 1px ink lines, and a 2x chevron (8x10) each side, 22px from the centre, fringed in
 *   ink, so it reads on any ground, sky, character or prop. Tags rest; held-left and held-right
 *   (the dragged side's chevron white); one frame each.
 * - ui-move-knob, 11x11, centre pixel 5,5: a 9px knob fringed in ink. Tags rest (cream), held
 *   (white).
 *
 * Play mark
 * - ui-play-mark, 5x10: rest is ink for pale/green faces; light is cream for dark primary faces.
 *   Both static 100ms tags share the same triangle.
 *
 * Start screen
 * - ui-nav-bar, nine-slice 12x48, margins 1,1,1,3: a navy band ending in a slate line over an ink
 *   line.
 * - ui-icon-button, 36x36, tags normal and pressed (the face sinks 2px): an ink line with cut
 *   corners, a dslate face with a slate top highlight on a navy lip. A 20x20 icon goes at button
 *   + (8,6), or (8,8) pressed. The game draws its nav buttons as Game Kit HUD discs instead.
 * - Nav icons, 20x20: icon-settings-nav (the cog) and ui-quit's normal frame (Exit: the doorway
 *   and arrow).
 *
 * Cards and controls
 * - ui-settings-card, nine-slice 16x16, margins 2,2,2,2: an ink border with cut corners round an
 *   lgrey face (pale steel), a white rim on the top and left and a grey rim on the bottom and
 *   right; no header. Ink text is 11.0:1 on lgrey, dslate text 5.83:1.
 * - ui-close, 24x24: tags normal (ink X), pressed (white X on dslate).
 * - ui-focus, nine-slice 16x16, margins 4,4,4,4: a focus ring, a 2px yellow band between 1px ink
 *   lines with cut corners. One tag, rest.
 * - ui-switch, 32x16, dog-walker-game's switch: an ink-rimmed track with a white knob, at the right
 *   with a white tick on dgreen when on, at the left with a white cross on slate when off, so the
 *   state reads by knob side and glyph as well as colour. Tags on, off.
 * - ui-quit, 20x20: the doorway with an arrow leaving it, the nav's Exit icon. Tags normal (cream),
 *   pressed (white, the arrow 2px further out).
 * - ui-button, nine-slice 16x28, margins 2,4,2,6: the secondary button, dog-walker-game's shape
 *   with no outline, cut upper corners and square lower face/lip corners: a grey face, with an lgrey
 *   highlight on its top row and a slate lip 4px deep. Label ink (6.39:1 on grey). Tags normal,
 *   pressed (the face sinks 2px and the lip is gone, so its label moves down 2). The appended
 *   disabled tag keeps normal alpha geometry with one flat opaque lgrey fill.
 * - ui-button-primary, nine-slice 16x28, margins 2,4,2,6: the primary button, ui-button's
 *   geometry, tags and press in dark steel: a dslate face, a slate highlight and a navy lip. Label
 *   white (9.55:1 on dslate). Its appended disabled tag matches ui-button's flat lgrey face; runtime
 *   disabled labels use dslate.
 * - 16x16 row icons, one tag, rest: icon-install (an arrow down into a tray), icon-ios-share
 *   (Safari's Share button), icon-browser-menu (three stacked dots) and icon-reduced-motion (a ball
 *   with three speed lines). All are flat dslate; line icons use 2px strokes (5.83:1 on the
 *   card's lgrey).
 * - ui-resume, 160x44: a green button, the Celebration screen's Continue face. Tags normal,
 *   pressed (the face sinks 2px into its lip).
 */

import { run } from "./cli.ts";
import * as pixel from "./pixel.ts";
import { darker, Grid } from "./pixel.ts";

type Colour = string | null;
type Points = [number, number][];

const USAGE = "Usage: ui.ts build | preview OUT.png";

// Name tab fills, one tag each: hues the panels do not use. Ink text holds at least 6.6:1 on each,
// and each holds at least 5:1 as text on the navy panels, so a speaker's name can be set in the
// same colour.
const TAB_FILLS = ["amber", "green", "pink", "tan"];

/** A bitmap from strings: '#' is set. */
function bm(...rows: readonly string[]): Points {
  const points: Points = [];
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === "#") {
        points.push([x, y]);
      }
    });
  });
  return points;
}

function stamp(g: Grid, pts: Points, x: number, y: number, c: Colour): void {
  for (const [px, py] of pts) {
    g.p(x + px, y + py, c);
  }
}

/**
 * A box: a 1px border with cut corners, and a 1px rim inside it (the first colour on the top and
 * left, the second on the bottom and right).
 */
function panel(
  {
    border = "ink",
    rim = ["slate", "dslate"],
  }: { border?: string; rim?: readonly Colour[] | null },
  g: Grid,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
): void {
  g.rect(x, y, w, h, border);
  for (const [cx, cy] of [
    [x, y],
    [x + w - 1, y],
    [x, y + h - 1],
    [x + w - 1, y + h - 1],
  ] as const) {
    g.p(cx, cy, null);
  }
  g.rect(x + 1, y + 1, w - 2, h - 2, fill);
  if (rim) {
    const [lt, rb] = rim;
    if (lt) {
      g.rect(x + 1, y + 1, w - 2, 1, lt);
      g.rect(x + 1, y + 1, 1, h - 2, lt);
    }
    if (rb) {
      g.rect(x + 1, y + h - 2, w - 2, 1, rb);
      g.rect(x + w - 2, y + 2, 1, h - 3, rb);
    }
  }
}

/** A right-pointing triangle h tall (even), stepping 1px per column: h/2 wide. */
function triRight(g: Grid, x: number, y: number, h: number, c: string): void {
  for (let i = 0; i < Math.floor(h / 2); i++) {
    g.rect(x + i, y + i, 1, h - 2 * i, c);
  }
}

/** Distance from the origin; the squares here are exact, so one square root is correctly rounded. */
function hypot(dx: number, dy: number): number {
  return Math.sqrt(dx * dx + dy * dy);
}

// ---------------------------------------------------------------- dialogue

function dialogueBox(): pixel.Frame {
  const g = new Grid(480, 60);
  panel({}, g, 0, 0, 480, 60, "navy");
  return g.px;
}

/** Recessed: the shade on the top and left, the light on the bottom and right. */
function portraitFrame(): pixel.Frame {
  const g = new Grid(52, 52);
  panel({ rim: ["navy", "slate"] }, g, 0, 0, 52, 52, "dslate");
  return g.px;
}

function nameTab(fill: string): pixel.Frame {
  const g = new Grid(12, 20);
  panel({ rim: [null, darker(fill)] }, g, 0, 0, 12, 20, fill);
  return g.px;
}

// ---------------------------------------------------------------- touch controls

type ButtonKey = "jump" | "use";

const BUTTON_R = 36;
// 21x11, 2px strokes.
const CARET: Points = [];
for (let y = 0; y < 11; y++) {
  for (const x of [10 - y, 11 - y, 9 + y, 10 + y]) {
    CARET.push([x, y]);
  }
}
const DOT = bm("..###..", ".#####.", "#######", "#######", "#######", ".#####.", "..###..");
// 25x7.
const DOTS: Points = [];
for (let i = 0; i < 3; i++) {
  for (const [x, y] of DOT) {
    DOTS.push([x + i * 9, y]);
  }
}
// Bitmap, top row relative to the centre.
const ICON: Record<ButtonKey, readonly [Points, number]> = {
  use: [DOTS, -3],
  jump: [CARET, -5],
};

/**
 * Use or Jump at rest, 75x75 with centre pixel 37,37, for generator previews: the move hint's open
 * ring, 73px across with no face, a 2px cream band between 1px ink lines, with its icon centred in
 * 2px strokes and fringed in ink: three round dots (25x7) on Use, their top 3px above the centre,
 * and a caret (21x11) on Jump, its top 5px above. No label.
 */
export function touchButtonRest(key: ButtonKey): pixel.Frame {
  const r = BUTTON_R;
  const c = BUTTON_R + 1;
  const band = "cream";
  const g = new Grid(2 * c + 1, 2 * c + 1);
  const [pts, top] = ICON[key];
  const w = Math.max(...pts.map(([x]) => x)) + 1;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const d = hypot(x - c, y - c);
      if (r - 3.5 < d && d <= r + 0.5) {
        g.p(x, y, d > r - 0.5 || d <= r - 2.5 ? "ink" : band);
      }
    }
  }
  const marks = new Grid(g.w, g.h);
  stamp(marks, pts, c - Math.floor(w / 2), c + top, band);
  fringed(g, marks);
  return g.px;
}

// ---------------------------------------------------------------- settings

/**
 * 16x16 nine-slice: an ink border with cut corners round an lgrey face (pale steel), lit top-left:
 * a white rim on the top and left, a grey rim on the bottom and right. No header.
 */
function settingsCard(): pixel.Frame {
  const g = new Grid(16, 16);
  panel({ rim: ["white", "grey"] }, g, 0, 0, 16, 16, "lgrey");
  return g.px;
}

/**
 * 160x44: an ink border, a green face and a dark green lip 4px deep; pressed, the face sinks 2px
 * into it. No triangle or label is drawn in: the game draws ui-play-mark and the label, centred as
 * one group.
 */
function resume(state: string): pixel.Frame {
  const top = state === "normal" ? 0 : 2;
  const g = new Grid(160, 44);
  panel({ rim: null }, g, 0, top, 160, 44 - top, "dgreen");
  g.rect(1, top + 1, 158, 38, "green");
  // The full-width lip meets both sides; its square ink bottom stays on row 43.
  const lipTop = top + 39;
  g.rect(0, lipTop, 160, 43 - lipTop, "dgreen");
  g.rect(0, 43, 160, 1, "ink");
  return g.px;
}

const X: Points = [];
for (let i = 0; i < 12; i++) {
  X.push([i, i]);
}
for (let i = 0; i < 11; i++) {
  X.push([i + 1, i]);
}
for (let i = 0; i < 12; i++) {
  X.push([11 - i, i]);
}
for (let i = 0; i < 11; i++) {
  X.push([10 - i, i]);
}

/**
 * 16x28 nine-slice: no outline, cut upper corners and square lower face/lip corners, with a 1px
 * top highlight and a lip 4px deep; pressed, the face sinks 2px and the lip is gone.
 */
function plate(
  { face, hi, lip }: { face: string; lip: string; hi: string },
  state: string,
): pixel.Frame {
  const disabled = state === "disabled";
  const [f, l, h] = disabled ? ["lgrey", "lgrey", "lgrey"] : [face, lip, hi];
  const g = new Grid(16, 28);
  const top = disabled || state === "normal" ? 0 : 2;
  if (!top) {
    g.rect(0, 24, 16, 4, l);
  }
  g.rect(1, top, 14, 24, f);
  g.rect(0, top + 1, 16, 23, f);
  g.rect(2, top + 1, 12, 1, h);
  return g.px;
}

/** The secondary button: a grey face, an lgrey highlight and a slate lip, one step darker than the card. */
function button(state: string): pixel.Frame {
  return plate({ face: "grey", lip: "slate", hi: "lgrey" }, state);
}

/** The primary button: a dslate face, a slate highlight and a navy lip. */
function buttonPrimary(state: string): pixel.Frame {
  return plate({ face: "dslate", lip: "navy", hi: "slate" }, state);
}

/**
 * 32x16, dog-walker-game's switch on the card: an ink-rimmed track, the white knob at the right
 * and a white tick on dgreen when on, at the left with a white cross on slate when off.
 */
function toggle(on: boolean): pixel.Frame {
  const [track, sh] = on ? ["dgreen", "forest"] : ["slate", "dslate"];
  const g = new Grid(32, 16);
  for (let dy = 0; dy < 16; dy++) {
    const inset = Math.abs(dy - 7.5) < 8 ? pixel.round(8 - Math.sqrt(64 - (dy - 7.5) ** 2)) : 8;
    g.rect(inset, dy, 32 - 2 * inset, 1, "ink");
    if (dy > 0 && dy < 15) {
      const inner = Math.abs(dy - 7.5) < 7 ? pixel.round(8 - Math.sqrt(49 - (dy - 7.5) ** 2)) : 8;
      g.rect(inner + 1, dy, 30 - 2 * inner, 1, dy === 1 ? sh : track);
    }
  }
  const kx = on ? 23.5 : 8.5;
  g.ell(kx, 8, 6, 6, "ink");
  g.ell(kx, 8, 5, 5, "white", "lgrey");
  if (on) {
    for (const [x, y] of [
      [4, 8],
      [5, 9],
      [6, 10],
      [7, 9],
      [8, 8],
      [9, 7],
      [10, 6],
      [11, 5],
    ] as const) {
      g.rect(x, y, 1, 2, "white");
    }
  } else {
    for (let i = 0; i < 5; i++) {
      g.rect(19 + i, 5 + i, 1, 2, "white");
      g.rect(23 - i, 5 + i, 1, 2, "white");
    }
  }
  return g.px;
}

// 16x16 icons sit on the card's lgrey face: 5.83:1.
const ROW_ICON = "dslate";

/** A 16x16 icon from 16 strings ('#' is ROW_ICON): flat, 2px strokes. */
function icon(rows: readonly string[]): pixel.Frame {
  const g = new Grid(16, 16);
  stamp(g, bm(...rows), 0, 0, ROW_ICON);
  return g.px;
}

const DOT4 = [".##.", "####", "####", ".##."];
const dots = DOT4.map((r) => `......${r}......`);
const ICONS: Record<string, readonly string[]> = {
  // a down arrow into a tray
  "icon-install": [
    ".......##.......",
    ".......##.......",
    ".......##.......",
    ".......##.......",
    "...##..##..##...",
    "....##.##.##....",
    ".....######.....",
    "......####......",
    ".......##.......",
    "................",
    "##............##",
    "##............##",
    "##............##",
    "##............##",
    "################",
    "################",
  ],
  // Safari's Share button: a box open at the top with an arrow rising out of it
  "icon-ios-share": [
    ".......##.......",
    "......####......",
    ".....##..##.....",
    "....##.##.##....",
    ".......##.......",
    ".......##.......",
    "..####.##.####..",
    "..##...##...##..",
    "..##...##...##..",
    "..##...##...##..",
    "..##........##..",
    "..##........##..",
    "..##........##..",
    "..##........##..",
    "..############..",
    "..############..",
  ],
  // a ball moving right with three speed lines behind it
  "icon-reduced-motion": [
    "................",
    "................",
    "................",
    "................",
    "..#####...####..",
    "..#####..######.",
    "........########",
    "######..########",
    "######..########",
    "........########",
    "..#####..######.",
    "..#####...####..",
    "................",
    "................",
    "................",
    "................",
  ],
  // the browser menu button: three round dots stacked on the centre line
  "icon-browser-menu": [
    ...dots,
    ...Array<string>(2).fill("................"),
    ...dots,
    ...Array<string>(2).fill("................"),
    ...dots,
  ],
};

// ui-move-hint's ring: 73 across, like Use and Jump.
const MOVE_R = 36;
// A 4x5 design at 2x: 8x10, pointing left.
const CHEVRON_2X = ["..##", ".##.", "##..", ".##.", "..##"];

/** Stamp marks (a Grid of fills) onto g with a 1px ink fringe round them, so they hold on any ground. */
function fringed(g: Grid, marks: Grid): void {
  const nH = marks.px.length;
  const nW = (marks.px[0] as Colour[]).length;
  const at = (x: number, y: number): Colour => (marks.px[y] as Colour[])[x] ?? null;
  for (let y = 0; y < nH; y++) {
    for (let x = 0; x < nW; x++) {
      if (at(x, y)) {
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && xx < nW && yy >= 0 && yy < nH && !at(xx, yy)) {
            g.p(xx, yy, "ink");
          }
        }
      }
    }
  }
  for (let y = 0; y < nH; y++) {
    for (let x = 0; x < nW; x++) {
      const colour = at(x, y);
      if (colour) {
        g.p(x, y, colour);
      }
    }
  }
}

/**
 * 75x75, centre pixel 37,37: an open ring with no face, a 2px cream band between 1px ink lines, and
 * a 2x chevron each side with an ink fringe. lit is the dragged side (-1 left, 1 right), whose
 * chevron turns white.
 */
function moveHint(lit = 0): pixel.Frame {
  const n = 2 * (MOVE_R + 1) + 1;
  const c = Math.floor(n / 2);
  const g = new Grid(n, n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = hypot(x - c, y - c);
      if (MOVE_R - 3.5 < d && d <= MOVE_R + 0.5) {
        g.p(x, y, d > MOVE_R - 0.5 || d <= MOVE_R - 2.5 ? "ink" : "cream");
      }
    }
  }
  const marks = new Grid(n, n);
  for (const side of [-1, 1]) {
    CHEVRON_2X.forEach((row, y) => {
      [...row].forEach((ch, x) => {
        if (ch === "#") {
          const xx = side > 0 ? 3 - x : x;
          marks.rect(
            c + side * 22 - 4 + xx * 2,
            c - 5 + y * 2,
            2,
            2,
            side === lit ? "white" : "cream",
          );
        }
      });
    });
  }
  fringed(g, marks);
  return g.px;
}

/** 11x11, centre pixel 5,5: a round 9px knob (cream at rest, white while held) with an ink fringe. */
function moveKnob(held: boolean): pixel.Frame {
  const g = new Grid(11, 11);
  const marks = new Grid(11, 11);
  marks.ell(5.5, 5.5, 4.5, 4.5, held ? "white" : "cream");
  fringed(g, marks);
  return g.px;
}

/**
 * 16x16 nine-slice, margins 4: the keyboard focus ring. From the outside in: a 1px ink fringe, a
 * 2px yellow band and a 1px ink line, with cut corners, and a clear centre. Drawn 4px outside the
 * element on every side, so the yellow band sits 2 to 3px outside its edge and the ink holds it
 * apart from any fill on either side.
 */
function focus(): pixel.Frame {
  const g = new Grid(16, 16);
  for (const [k, c] of [
    [0, "ink"],
    [1, "yellow"],
    [3, "ink"],
  ] as const) {
    const w = 16 - 2 * k;
    g.rect(k, k, w, w, c);
    for (const [cx, cy] of [
      [k, k],
      [k + w - 1, k],
      [k, k + w - 1],
      [k + w - 1, k + w - 1],
    ] as const) {
      g.p(cx, cy, k === 0 ? null : k === 1 ? "ink" : "yellow");
    }
  }
  g.rect(4, 4, 8, 8, null);
  return g.px;
}

// The nav icons share their shapes with dog-walker-game's: the cog (icon-settings-nav) and the
// doorway with an arrow leaving it (ui-quit).

/**
 * icon-settings-nav, the cog at 20x20: a 4px-wide tooth on each axis, a 3x3 tooth on each
 * diagonal, a ring and a round hole.
 */
function cog20(): pixel.Frame {
  const g = new Grid(20, 20);
  for (let y = 0; y < 20; y++) {
    for (let x = 0; x < 20; x++) {
      const dx = Math.abs(x + 0.5 - 10);
      const dy = Math.abs(y + 0.5 - 10);
      const r = hypot(dx, dy);
      const diag = dx >= 5.5 && dx <= 7.5 && dy >= 5.5 && dy <= 7.5;
      if (r > 3.6 && (r <= 7.2 || Math.min(dx, dy) <= 1.5 || diag)) {
        g.p(x, y, "cream");
      }
    }
  }
  return g.px;
}

/**
 * 36x36: a nav button for a 20x20 icon at 8,6 (8,8 pressed). An ink line with cut corners, a
 * dslate face with a slate top highlight on a navy lip 4px deep; pressed, the face sinks 2px.
 */
function iconButton(state: string): pixel.Frame {
  const top = state === "normal" ? 0 : 2;
  const g = new Grid(36, 36);
  panel({ rim: null }, g, 0, top, 36, 36 - top, "navy");
  g.rect(1, top + 1, 34, 30, "dslate");
  if (state === "normal") {
    g.rect(2, 1, 32, 1, "slate");
  }
  return g.px;
}

/** 12x48 nine-slice, margins 1,1,1,3: a navy band ending in a slate line over an ink line. */
function navBar(): pixel.Frame {
  const g = new Grid(12, 48);
  g.rect(0, 0, 12, 46, "navy");
  g.rect(0, 46, 12, 1, "slate");
  g.rect(0, 47, 12, 1, "ink");
  return g.px;
}

/** 5x10: the same triangle in ink for pale/green faces or cream for dark primary faces. */
function playIcon(colour = "ink"): pixel.Frame {
  const g = new Grid(5, 10);
  triRight(g, 0, 0, 10, colour);
  return g.px;
}

/**
 * 20x20: a doorway (2px strokes, open on the right) with an arrow leaving through it. Pressed, the
 * arrow steps 2px further out and turns white.
 */
function quitIcon(state: string): pixel.Frame {
  const [c, dx] = state === "pressed" ? ["white", 2] : ["cream", 0];
  const g = new Grid(20, 20);
  g.rect(1, 1, 12, 2, c);
  g.rect(1, 17, 12, 2, c);
  g.rect(1, 1, 2, 18, c);
  g.rect(11, 1, 2, 5, c);
  g.rect(11, 14, 2, 5, c);
  g.rect(6 + dx, 9, 7, 2, c);
  triRight(g, 13 + dx, 5, 10, c);
  return g.px;
}

function close(state: string): pixel.Frame {
  const g = new Grid(24, 24);
  if (state === "pressed") {
    panel({ border: "dslate", rim: null }, g, 0, 0, 24, 24, "dslate");
  }
  stamp(g, X, 6, 6, state === "pressed" ? "white" : "ink");
  return g.px;
}

// ---------------------------------------------------------------- the set

export const SLICES: Record<string, pixel.Margins> = {
  "ui-name-tab": [2, 2, 2, 2],
  "ui-nav-bar": [1, 1, 1, 3],
  "ui-button": [2, 4, 2, 6],
  "ui-button-primary": [2, 4, 2, 6],
  "ui-focus": [4, 4, 4, 4],
  "ui-settings-card": [2, 2, 2, 2],
};

const states = (names: readonly string[], frame: (state: string) => pixel.Frame): pixel.Tags =>
  names.map((state) => [state, [frame(state)], 100]);

export function* sprites(): Generator<pixel.SpriteEntry> {
  const one = (frame: pixel.Frame, tag = "rest"): pixel.Tags => [[tag, [frame], 100]];
  for (const key of Object.keys(ICONS).sort()) {
    yield [key, one(icon(ICONS[key] as string[]))];
  }
  yield ["icon-settings-nav", one(cog20())];
  yield ["ui-button", states(["normal", "pressed", "disabled"], button)];
  yield ["ui-button-primary", states(["normal", "pressed", "disabled"], buttonPrimary)];
  yield ["ui-switch", states(["on", "off"], (state) => toggle(state === "on"))];
  yield ["ui-close", states(["normal", "pressed"], close)];
  yield ["ui-dialogue-box", one(dialogueBox())];
  yield ["ui-focus", one(focus())];
  yield ["ui-icon-button", states(["normal", "pressed"], iconButton)];
  yield [
    "ui-move-hint",
    [
      ["rest", [moveHint()], 100],
      ["held-left", [moveHint(-1)], 100],
      ["held-right", [moveHint(1)], 100],
    ],
  ];
  yield [
    "ui-move-knob",
    [
      ["rest", [moveKnob(false)], 100],
      ["held", [moveKnob(true)], 100],
    ],
  ];
  yield ["ui-name-tab", TAB_FILLS.map((c) => [c, [nameTab(c)], 100])];
  yield ["ui-nav-bar", one(navBar())];
  yield [
    "ui-play-mark",
    [
      ["rest", [playIcon()], 100],
      ["light", [playIcon("cream")], 100],
    ],
  ];
  yield ["ui-portrait-frame", one(portraitFrame())];
  yield ["ui-quit", states(["normal", "pressed"], quitIcon)];
  yield ["ui-resume", states(["normal", "pressed"], resume)];
  yield ["ui-settings-card", one(settingsCard())];
}

const OPTIONS: pixel.MainOptions = { slices: SLICES, usage: USAGE };

export function build(): Promise<void> {
  return pixel.build(OPTIONS, [...sprites()]);
}

if (import.meta.main) {
  run(() => pixel.main(OPTIONS, sprites));
}
