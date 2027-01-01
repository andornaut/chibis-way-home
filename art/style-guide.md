# Art Style Guide

The visual rules for Chibi's Way Home. [Art](README.md) owns the drawing pipeline and navigation; [controls](controls.md), [inventory](inventory.md) and [layout](layout.md) retain their specific contracts.

## Direction

- Pixel art: minimalist, cute, a little retro, refined.
- Game artwork and native UI glyphs use pixel art laid out at one logical resolution, 720x360. The game renders the 2:1 view at its fit scale times min(devicePixelRatio, 2), which may be fractional, and samples world art nearest-neighbour at that scale; above DPR 2 the browser upscales the canvas with `image-rendering: pixelated`. HTML portraits, icons and HUD glyphs keep their native logical pixel dimensions and pixelated image sampling. HTML text and SVG circles, live touch-control chrome and filled action-help illustrations render with native antialiasing. Fractional scaling can make some art pixels one device pixel wider than others. On a landscape phone 1 base pixel is about 1 CSS pixel. Judge art at a fractional scale as well as at 3x, and avoid 1px patterns (checks, dashes, alternating rows) that turn uneven when pixels vary in width.
- Playable and speaking characters use chibi proportions: the head at least as big as the body, so a character reads from head shape and markings alone. All natural background objects, including foliage, bushes, trees and animals, use realistic or naturalistic proportions, forms, silhouettes and motion within the pixel-art style and muted pastel palette. Avoid cute cartoon shapes, oversized eyes, clothing and character expressions in background nature. Playable and speaking chibi characters remain the exception. Fert is a speaking character without chibi proportions: he is modelled on a natural ferret.

### Naturalistic animal anatomy

- Build silhouettes from species references. In quadrupeds, hindlimbs attach to the pelvis near the rump, not the middle of the flank; forelimbs connect through the shoulder and chest.
- Keep a continuous back and rump contour. Show anatomical landmarks without adding separate round humps at limb roots.
- Taper broad upper limbs into narrower lower limbs, with correctly placed elbows, stifles, knees and hocks. Check joints and limb attachments in enlarged crops and the complete silhouette at native size.
- Ground each pose through its supporting hooves or feet. For planted idle and grazing cycles, keep support points fixed while the neck, head, ears and tail articulate; do not rotate the torso or slide the roots to lower the head.

## Zone design guide

- Accents: retain muted pastel zone themes, using brighter, more saturated colours for points of interest and highlight areas. Amber remains a door accent; a timed hazard's warning state may also use an amber border. Reserve canonical bright red for hazard signalling in these callouts, so a point of interest never falsely reads as a dangerous contact surface. Existing character costume colours do not define collision.
- Colour: each V1 destination uses its canonical muted primary from [Zone primary colours](#zone-primary-colours), carried through atmosphere, materials, map identity and progress. Keep distant colours close to the sky and spend saturation on a few useful accents. The park remains a separate prototype outside the V1 route.
- Detail: decorative foliage and rocks use adjacent material shades rather than heavy dark contour bands. Buildings retain complete, distinct wall faces and tonal material boundaries; doors and windows attach to their enclosing walls. Distant scenery uses broad silhouettes without window grids. Near architecture uses sparse window groups and quiet surfaces. Avoid repeated stripes and single-pixel texture that compete with the bird.
- Layouts: every stage, including the first and final stages, assembles seeded middle chunks between fixed start and finish sections. Reusable tiles, scenery and gameplay chunks assemble independently; a background image never encodes a required route. Every stage is four screens tall (1440px, 120 rows).
- Obstacles: use ledges, cliffs, walls and ceilings. Short-clearance jumps and full-height jumps share the same visual vocabulary. Ladders are not part of the obstacle set. Difficulty and jump requirements belong to gameplay data, with variation around a common configurable difficulty.
- Readability: safe walkable tops use a dark edge and a bright two-pixel lip. On darker scenery the lip holds at least 2:1 against its backdrop; against a pale sky the dark edge supplies the separation, so retain both parts of the edge. Dangerous faces instead use the shared red band, without spikes or a safe light lip. Text keeps 4.5:1 and meaningful UI marks 3:1 contrast.

### Parallax building blocks

Sky, distant skyline and middle-distance scenery are separate repeating images. Architecture that supports a ledge, and every attached door, railing or other prop, stays on the same plane as terrain. All physical surfaces move together, so the art never suggests that a landing slides away from its building.

Every room entrance belongs to a larger building facade outdoors or an opaque themed wall and trim indoors. `art/tools/roomBuildings.ts` supplies five outdoor `room-building-*` skins, each 180x180, for the blue cityscape, industrial, countryside, woodland and home-city settings. Their local transparent opening at 60,96,60,84 aligns with the unchanged 60x84 door: place the facade at door col minus 5 and row minus 8. Keep it behind the entry on the same 1,1 world plane, with its visible base meeting the actual ground. Distant parallax buildings do not enclose an interactive door. These facades add no collision, safe lip, light or interaction; indoor entrances reuse the existing wall skins rather than an exterior building.

The design starts with horizontal camera factors of 0 for sky, 0.15 for the far skyline, 0.4 for middle scenery and 1 for play. Gameplay owns the runtime values; initial far and middle vertical factors are 0.05 and 0.15. Vertical movement should be weaker on distant layers to keep climbs legible. Windows between near buildings reveal the distant layers; do not fill every opening with foreground decoration. Repeating layers must cover camera travel without exposing an empty edge.

Maintain an interesting backdrop throughout every stage's camera travel; sky and clouds can supply quiet stretches. V1 background sections use an independently seeded stream, separate from terrain and physical motion. Preserve authored scenery and species: append complementary coverage clipped to uncovered spans on the required parallax planes rather than replacing existing scenery. Keep one consistent weather treatment per zone in V1; changing weather and additional weather effects remain parked for V2. Interior wall materials, framed windows and occlusion remain intact, so background motion is not necessarily visible behind opaque walls. Coverage contracts are not a browser visibility check.

Outdoor generated repeated far and middle backdrops opt into `groundAnchor: "start"`, referencing a valid entry in their area. Resolve their vertical offset from the stable entrance-ground baseline: `G - (1 - py) * C0 - artHeight`, where `G` is that entry's ground line, `C0` its existing clamped entry-camera scroll and `py` the layer's vertical parallax factor. Add this to the authored row offset. Preserve horizontal and weak vertical parallax; the reference does not follow individual platforms or use asset-specific corrective offsets. Weather and authored Woodland and Apartment stacks retain their existing placement contracts.

Generated outdoor backdrop spans extend to the viewport's lower edge from their final pixel row, as [Scenery](../src/README.md#scenery) describes, so draw them as repeat-X art whose bottom row can continue.

Interior decorative depth planes use `backdropPlane: "interior"`, `backdropSpan: true` and a valid `groundAnchor: "start"` entry. Their authored col, row, cols and rows define a fixed world rectangle: its quad scrolls at 1,1 and draws at depth -3.5, above the opaque base walls and below props and terrain. Only the repeated texture's phase moves with parallax relative to the existing clamped entry-camera reference; do not apply the outdoor ground-anchor position offset. Derive the authored texture top as `textureTop = backdrop.y - backdrop.height`; vertical texture phase is `bounds.y - textureTop + (parallax.y - 1) * (scroll.y - reference.y)`. Clipped subrectangles continue the parent texture coordinates rather than restarting the pattern at each clip edge. Derive these rectangles from actual wall bands and exclude window openings. Preserve the base walls, physical props, terrain and seeded layout; absent the interior opt-in, legacy outdoor and weather rendering is unchanged. Gameplay owns placement and parallax factors.

### Stage scenery identity

Stage cards use captures of actual stage scenery. Keep each zone’s stages inside its zone palette while selecting different existing middle-distance silhouettes and near materials. Interior scenes remain enclosed rooms; exterior silhouettes appear only in exterior sections or through framed depth windows. The bindings below describe appearance, not platform geometry or thumbnail-only illustrations.

| Zone                 | Stage                  | Scenery building blocks                                                        |
| -------------------- | ---------------------- | ------------------------------------------------------------------------------ |
| Blue cityscape       | Depot and streets      | Depot opening, `street-city-mid`, complete street facades                      |
| Blue cityscape       | City boundary          | `street-boundary-mid`, sparse street facades, open skyline                     |
| Industrial outskirts | Warehouse district     | `warehouse-mid`, warehouse walls and closed loading bays                       |
| Industrial outskirts | Loading yards          | `warehouse-mid`, warehouse walls and freight gantries                          |
| Industrial outskirts | Freight terminal       | `freight-mid`, service gantries and container materials                        |
| Countryside          | Farmland               | `farmland-mid`, complete barn, timber fence and hay materials                  |
| Countryside          | Country lanes          | `farmland-mid`, timber fences and hay materials                                |
| Countryside          | River crossing         | `river-mid`, reeds, bank and timber materials                                  |
| Woodland             | Forest paths           | `forest-mid-birch`, tonal trees, shrubs and root materials                     |
| Woodland             | Deep woods             | `forest-mid-conifers`, tonal trees, shrubs and root materials                  |
| Woodland             | Ravine                 | `ravine-mid`, rock silhouettes and stone materials                             |
| Home city            | City outskirts         | `outskirts-mid`, low masonry boundary walls                                    |
| Home city            | Back streets           | `outskirts-mid`, neighbourhood facades and low masonry boundary walls          |
| Home city            | Familiar neighbourhood | `neighbourhood-mid`, complete windowed facades and garden crowns               |
| Apartment            | Lobby                  | Lobby walls, wood and plaster, sofa                                            |
| Apartment            | Restaurant             | Restaurant walls, wood and tile, counter                                       |
| Apartment            | Pool                   | Pool walls, tile and stone, contained water panel                              |
| Apartment            | Spa                    | Spa walls, tile and plaster, folding screen                                    |
| Apartment            | Residential floors     | Residential walls, wood and plaster, shelf                                     |
| Apartment            | Penthouse              | Skyline-window opening wall, residential wall skin, stone and wood, lobby sofa |

`street-boundary-mid` is a 720x600 repeating backdrop, bottom-left anchored at y600, with suggested parallax 0.4,0.15. It replaces only the `mid-background` art binding in the City boundary theme; all other existing assets and bindings retain their contracts.

### Reusable element skins

Every stage element separates its behaviour, configuration and placement from its appearance. Reusable layout structures name logical roles; data bindings select their configuration and skin. This applies to terrain, static structures, ledges, hazards, enemies, doors, triggers, props and backdrop layers. Zones mix these elements and structures without introducing zone-specific behaviour types.

Terrain skins bind the common ground and raised looks to tile families. Other visible skins select sprite, tile or backdrop assets. Keep the canonical footprint, collision profile and anchor compatible across skins; changing appearance must not change physics. Animation tags retain their logical state conventions, or use an explicit binding at the skin boundary. Invisible triggers need no artwork. Physical elements and attached art share the gameplay plane; independent backdrop layers keep their data-defined parallax.

## Process: critique and revise

Every asset goes through 2 to 4 loops of render, critique against the checklist, and revise, until nothing on the checklist fails. A higher quality bar means more loops, not one bigger pass.

### Rendering for critique

- Judge every piece at the size it is shown, never zoomed. Anything that scales is judged at its smallest size.
- Render each candidate at 1x and 3x (nearest neighbour), and composited into a real game frame: the actual screen, on the actual ground, beside the neighbouring objects it must be told apart from.

### Checklist

In order:

1. Silhouette: filled solid black, it still says what it is. Fix the shape before any detail.
2. Value: in greyscale, the subject separates from its ground, and its main parts (head and body, rider and mount) separate by lightness, not only by hue.
3. Colour budget: about 6 to 8 fills plus the outline and rim, with one accent. Merge near-duplicate shades.
4. Detail budget: clusters of 2px or more at the smallest size. No single-pixel noise, speckle or dithering on small sprites, and no texture that shimmers when it scrolls.
5. Focal point: one per sprite, card or screen. Background and filler sit lower in contrast and saturation.
6. Clean lines: a closed 1px outline, no doubled or broken edges, no orphan pixels, no jaggy curves, and one light direction everywhere (top-left).
7. Consistency across the set: proportions, outline weight, palette, facing and detail density.
8. Look-alikes: a hazard never reads as a pickup. Pickup shapes and colours are reserved; a round gold or orange blob reads as a coin.

### Options and decisions

- Routine refinements within the approved scope use judgement and contextual review where useful. Obtain explicit user approval for controversial changes.
- When comparing visual directions, show distinct alternatives side by side in context at the same display scale.
- Mocks live in scratch, never in the repo.

### Asset handoff

Include asset keys, frame sizes, animation tags and timings, anchors, hit boxes and a contextual contact sheet. State any requirements for runtime code.

### Rebuild discipline

- After a refactor or rename, confirm every other output is byte- or pixel-identical, and restore any file a build re-saved with no change.
- When the game's layout or camera changes, rebuild whatever derives from it, then check the joins in a real capture.

## Export contracts

- Every manifest sprite entry has `once`: the tags that play once and hold their last frame, `[]` when none. Every other tag loops. A generator declares them in a `ONCE` object beside its `sprites()`.
- A sprite with a hit box carries `hitbox` in its manifest entry, `{"x", "y", "width", "height"}` in frame pixels for the facing it is drawn in. A generator declares them in a `HITBOX` object of `[x, y, width, height]` tuples beside `ONCE`; only sprites that declare one have it, and a box outside the frame fails the build.
- A nine-slice texture carries its margins as a sheet slice named after its key and as `slice` in its manifest entry.
- `art/tools/fonts.ts` rasterises Liberation Sans Regular from `art/fonts/liberation/` into the private preview-label BMFont at `art/generated/fonts/font-body.png` and `.fnt`. Retain its native 16px size, base 15, line height 20, 256x64 atlas, 96 glyphs, grayscale alpha, signed bearings and rounded kerning. Standalone preview commands build this input deterministically before reading it. Keep the bundled Regular and Bold TTFs and `OFL.txt` unchanged; the TTFs are WOFF2 subset inputs and are not served, and `OFL.txt` is served in `public/art/fonts/chibi-sans/`.
- Bitmap-font PNG/FNT pairs are private generator inputs, absent from the served manifest and runtime precache. UI text uses the served Chibi Sans WOFF2 faces, a subset of Liberation Sans; the source TTFs are not served. Never pack fonts into sprite atlases.
- `art/tools/palette.ts` writes `public/art/palette.json`, listed under `data` in the manifest: `colours` maps each palette name to `#rrggbb`, and `darker` maps each colour one ramp step down. Actual modal backdrops apply three `palette.darker` steps through the shared painter. Keys are sorted.
- `art/tools/icons.ts` draws the favicon and app icons, the bird on a muted powder-blue sunburst disc (whole from 32px up, his head and back at 16px on flat zone-blue, where the rays do not hold), as plain PNGs, not sprites or manifest entries: `public/favicon.ico` (16 and 32), `public/art/favicon-16.png` and `public/art/favicon.png`, and in `public/icons/` the 180 apple-touch icon on a full-bleed sunburst square, the 192 and 512 icons on a sunburst disc with a transparent outside, and a 512 maskable icon with the subject inside the central 80%. The 16 and 32 are drawn natively; the larger icons are 64 and 90 drawings scaled by whole numbers.
- `art/inventory.md` lists every asset (key, type, size, tags).
- `art/tools/floor1.ts` draws Zone 1's tilesets and backdrop pieces as plain PNGs, not sprite sheets, so the game builds the zone from stage data instead of a fixed panorama. A chunk theme has its own module, such as `art/tools/park.ts`, with the same `build` and `preview OUT.png` commands; each tool merges its own keys into the manifest's `tilesets` and `backdrops` and keeps the others.
- A tileset is `public/art/tilesets/<key>.png`, 12x12 tiles in rows of 8 with no spacing or margin, plus `<key>.json`: `{"tileSize": 12, "columns": 8, "tiles": {"<name>": <index>}, "pieces": {"<name>": [[<index>, ...], ...]}, "hitboxes": {"<name>": {"x", "y", "width", "height"}}}`. An index counts row by row. A piece is a multi-tile unit as rows of indices, top row first. `hitboxes` is optional and written only when a tile has one: a `hazard-*` tile's hit box in pixels within its 12x12 tile, the same shape as a sprite's `hitbox`. A tile without an entry hits its whole cell. `pixel.writeTileset` writes every tileset. A tile named `one-way-*` is a one-way ledge, which stops only a fall onto its top edge. A tile named `door-*` or `exit-*` is a doorway with no collision. A doorway leads only to a room: where the stage gives it one, the game puts a Use zone over its piece. A zone is cleared at its right edge, never through a doorway. A tile named `pit-*` is a pit with no collision, so Chibi falls through it and out of the stage. A tile named `hazard-*` has no collision and is drawn for a hazard instance placed with a width: touching its hit box restarts him. Every other tile with art is solid. The manifest lists each under `tilesets` as `{"key", "png", "json"}`.
- A backdrop piece is `public/art/backdrops/<key>.png`, drawn behind the play layer. The manifest lists each under `backdrops` as `{"key", "png", "width", "height", "anchor": "bottom-left", "y", "repeat"}`: its bottom edge sits at world `y`, at an x the stage data chooses, and `"repeat": "x"` tiles it across a run while `"none"` places it once.

## Style rules

### Palette

- One fixed house palette, plus a few game-specific ramps that each end on a house colour. The house palette is [Endesga 32](https://lospec.com/palette-list/endesga-32); colour names are the `K` names in `art/tools/pixel.ts`.
- Raster art pixels are fully opaque or fully transparent. Private preview font glyphs use grayscale alpha; runtime HTML text and SVG chrome retain native antialiasing. Live Move, Use and Jump, including the movement knob, render at 85% opacity; Pause and help illustrations retain opaque painted interiors. The pause button, skill discs, card illustrations, live touch chrome, modal Close cross and Settings/Cheats switches are inline SVG, sharp at every device pixel ratio. World art and shared atlases retain nearest-neighbour sampling.
- Background paint in the six active zones uses `art/tools/backgroundPalette.ts` through `art/tools/backgroundTones.ts`. Preserve the flat zone-primary skies. Far, middle and near use OKLab lightness centres 0.035, 0.070 and 0.105 below the sky, with detail half-widths 0.010, 0.014 and 0.018 and OKLCH chroma caps 0.022, 0.030 and 0.038. Retain continuous source lightness differences and source-material colour weights 0.25, 0.40 and 0.60. Apply caps after byte quantisation through the canonical art-kit gamut conversion; do not clip RGB channels.
- Preserve distinct wall panels, joints, window groups, wood, water and birch bark. Local decorative props use the near rank. Keep silhouettes, species, complete buildings, opaque indoor walls and transparent openings unchanged. Functional doors, stair markers, the walk signal and opened parcel retain their authored cues. The inactive Park prototype retains its existing publication policy and two-tone sky.
- The reserved animated-fauna rank uses the zone hue and chroma capped at the smaller of 35% of the zone sky's chroma and 0.028. Choose the lightest quantised paint holding at least 2:1 relative-luminance contrast against every published near-background material, including source-colour residuals and named exceptions. Generators use the `bg-<palette zone>-fauna` tokens: `bg-apartment-fauna`, `bg-countryside-fauna`, `bg-homecity-fauna`, `bg-industrial-fauna`, `bg-street-fauna` and `bg-woodland-fauna`. Draw world fauna after the nearest background and before terrain, retaining ordinary world-camera movement and binary alpha. Modal dimming follows existing house ramps to a strictly darker shade, independently of the depth ranks.
- `node art/tools/backgroundTones.ts build` refreshes background PNGs; individual generators apply the same policy. Room-entrance buildings use the named near ramps directly. Publish the regenerated palette with the approved background and fauna outputs. Foreground tiles, physical actors, portraits and UI retain their own paint.
- Each colour has a one-step-darker mapping (its ramp). Shadows and dimming step each colour down its ramp, never blend with black.
- Greys (lgrey, grey) may be used for environment scenery and characters. Disabled UI keeps its own treatment: greyed with the grey ramp and changed in shape, so it stays recognisable.

### Zone primary colours

Each V1 destination has one muted primary, chosen for its materials and atmosphere. `art/tools/zoneThemes.ts` is the canonical assignment and ramp source. It generates `public/art/zone-themes.json`, registered as manifest data key `zone-themes`: each destination maps to `{ "primary": "palette-token" }`. Runtime code resolves the token through `palette.json`; it does not duplicate the hex values.

| Destination          | Primary token | Base    | Material and atmosphere                  |
| -------------------- | ------------- | ------- | ---------------------------------------- |
| Blue cityscape       | zone-blue     | #a8bfd4 | Powder blue haze and distant buildings   |
| Industrial outskirts | zone-purple   | #b6aecb | Smoky lavender steel and factory shadows |
| Countryside          | zone-yellow   | #d8c994 | Butter-yellow wheat fields               |
| Woodland             | zone-green    | #a9bea0 | Sage foliage                             |
| Home city            | zone-peach    | #d6b39d | Warm peach neighbourhood plaster         |
| Apartment            | zone-red      | #d0a7aa | Dusty rose apartment interior            |

- Application: the primary dominates each map region's silhouette and backs its icon. Essential outlines and symbols remain ink or dslate, so the pastel fill is not responsible for contrast. Locked and unbuilt markers retain the coloured illustration around them.
- Progress: the [loading bar](#loading-bar) fill uses the same primary on a dslate track. The in-play stage strip uses its separate yellow/amber palette. Standard primary buttons remain dslate with white text. Hazard red remains the existing saturated `red`; muted `zone-red` is the apartment interior colour and never signals lethal contact.
- Ramps: every zone primary has one muted `-shade` colour, then joins a house ramp. The six bases and six shades extend the house palette without changing any existing colour. `palette.ts` exports their one-step `darker` mappings with those of every other palette colour.
- Planned stage use: backgrounds follow the destination's primary family, with far silhouettes low in contrast and nearer layers using its shade. Quiet secondary colours provide restrained highlights. Far scenery scrolls more slowly than the gameplay plane; attached ledges, doors and props stay with terrain. This is an art plan for later themes, not a claim that those stages exist.

### Outlines

- Characters and essential interactive marks use coloured outlines: two ramp steps darker than their fill. Natural scenery uses tonal silhouettes without a dark contour around the whole object. Architecture keeps complete wall planes and restrained material seams. Indoor scenes use enclosing room walls, partitions and furnishings; exterior roofs, skylines and facades appear only outdoors or through an explicit window.
- Against the play ground, keep stepping down the ramp until the outline holds 3:1 contrast on every ground it can appear on.
- A dark area takes a light rim on its top-left-facing edges, so it separates from dark ground.
- Faces and portraits take one ink outer line.
- Effects take a fixed 1px rim instead of a ramp outline, except for the flat procedural strokes of [dash wind](#dash-wind).

### Shading and faces

- Cel shading: per material a light, a base and a shade. The shade is a crescent along the lower-right rim that follows the form, never a diagonal plane or per-pixel texture.
- Markings are a few flat patches.
- Front-facing faces stay clean: flat skin with at most a 1px shadow down one side.
- Eyes are matched pairs, at least 3x3 at small sizes.

### Sizes

- Draw on a small design grid, then rasterize at a fixed scale. Shapes scale; 1px lines and single pixels stay 1px.
- Feet sit on the frame's bottom rows.
- Size classes step evenly. Draw each to a target inked area, not just a frame size, so small and large read as distinct steps.

| Sprite          | Frame |
| --------------- | ----- |
| Bird            | 48x42 |
| Bird portrait   | 48x48 |
| Ferret          | 64x80 |
| Ferret portrait | 48x48 |
| Pigeon          | 22x22 |
| Pug             | 44x32 |

### Text

The typography scale below owns in-game role sizes, weights and line heights. All sizes are logical pixels in the 720x360 base view. The role names are design tokens; their presence here does not imply matching source constants already exist. Consumer geometry sections record the measured current implementation.

#### Typography scale

| Token                  | Family     | Weight  | Font size | Line height | Application                                      | Status / source                                                                                      |
| ---------------------- | ---------- | ------- | --------- | ----------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `type-heading`         | Chibi Sans | Bold    | 24        | 28          | Primary page, screen and modal headings          | Implemented by `FONT_METRICS.mainHeading` for modal titles; summaries keep the explicit compact role |
| `type-heading-compact` | Chibi Sans | Bold    | 17        | 20          | Stage-summary zone heading only                  | Implemented by `FONT_METRICS.compactMainHeading`; uniform across all summary headings                |
| `type-subheading`      | Chibi Sans | Bold    | 20        | 24          | Section headings and secondary titles            | Design target pending consumer alignment; current source has no separate subheading alias            |
| `type-body`            | Chibi Sans | Regular | 16        | 20          | Dialogue, descriptions, quips and ordinary prose | Current display size, weight and line height: `FONT_ROLES.body`                                      |
| `type-action`          | Chibi Sans | Bold    | 16        | 20          | Button and action labels                         | Current display size, weight and line height: `FONT_ROLES.action`                                    |
| `type-stat`            | Chibi Sans | Regular | 16        | 20          | Statistic labels and numeric values              | Current native body font and metric-row pitch; consumers use the body alias                          |
| `type-meta`            | Chibi Sans | Regular | 16        | 20          | Supporting labels, Stage numbers and status copy | Default role; verify each consumer's weight and application during alignment                         |

[Font roles](../src/ui/layout/fontRoles.ts) retain the native 16px family aliases and scale 1 for body and action text. `FONT_METRICS.mainHeading` defines the 24px/28px role, which modal card titles and the Celebration title use; the crash screen's title takes the same 24/28 role through `THEME_TEXT.heading`. The map page heading and the 20px subheading role remain pending alignment. Stage summaries use the explicit 17px/20px compact main-heading exception so separate Stage and Progress rows, the complete preview, statistics and footer clearance fit together. Apply that compact role uniformly across all zone names, rather than shrinking individual labels. Both secondary rows retain Regular body text.

Cards on the HTML UI layer (Achievements, Cheats, Death, Exit, Install steps, Pause, Restart, Settings, Skill details, Stage select and Update), the dialogue family (conversations, required choices, barks, unlock notices and stage summaries) and the Start, Map, Opening, room gift/helper and placeholder Celebration interfaces set text in the Chibi Sans WOFF2 faces from `public/art/fonts/chibi-sans/`, loaded as native font faces: Regular for `type-body` and Bold for the heading and action roles. Each role's font size and line height are its table values times `--ui-unit`. Title, body and button-label boxes trim to the cap height and the alphabetic baseline, so the gaps between boxes are the gaps between their ink. They use no atlas pitch correction; only the stage summary measures ink, in the loaded font, to space its rows. Runtime text does not load bitmap-font pages. Text outside the UI layer (the crash screen, the startup failure and capability cards and the FPS counter) uses the same text roles, `THEME_TEXT` in [layout data](../src/data/layout.ts), and takes its colours from the page's theme colour slots, `PAGE_THEME_COLOURS`: plain `dslate` buttons with `white` labels on the card's face. The FPS counter uses the Bold 16/20 label role.

Generator preview labels use the private native 16px body BMFont, with base 15 and line height 20. Preserve its signed bearings, kerning and grayscale coverage when compositing labels. These build-time metrics do not set the runtime HTML text size or line height.

Keep the same role's size and weight consistent across screens. Wrap text, grow its region or reflow surrounding content when it does not fit. Metadata defaults to 16px; a smaller size requires an existing explicitly approved compact exception with a concrete reason. Navigation glyphs retain their icon geometry. Sprites keep their native pixel detail.

- Text holds 4.5:1 against what it sits on; essential icons and marks hold 3:1. A state never relies on colour alone.
- Text never shrinks to fit: reword it or grow the box. Each text role keeps one size and one font.
- Words in effects and labels are set in a font, never baked into sprites.
- A backdrop never shows its own place's name; the HUD names it.

## Chibi

Chibi is the male protagonist, a wide, round, cream-coloured bird drawn facing right and mirrored for left. `art/tools/bird.ts` draws him; its header comment gives every frame's pose, timing and squash and stretch table.

- Shape: a wide, round blob of a body with a small round head set into its top at the front, a square ink dot eye and a short, plain orange bill. His back dips at the nape, so his round head sits up above the back line, and ends in a short tail tip at the rear. No bow.
- Colour: cream, with tan cel crescents and a white rim light. The wing is a flat tan patch, the feet tiny orange stubs. Dark-slate outline.
- Every jump flutters (a slow, steerable fall), so the flutter is his signature: the wing raised up and back from the top of his back, the body 2px higher, and the feet tucked under his belly.
- Dash appends three once-only frames after death, with 60, 130 and 60ms durations. The wing lifts up and back with a rounded tip, then recovers; the head, torso and feet retain the resting pose. The runtime selects this tag only during the active dash. Bird alpha does not supply collision silhouettes.
- Double jump appends four 60ms once-only frames after dash. The broad rounded wing makes a quick upstroke, downstroke and recovery while the head, torso and tucked feet hold the existing airborne pose. Play it only for an accepted second-jump launch; landing ends it and an active dash takes priority.
- Frame 48x42, feet on rows 39 and 40 and the outline on row 41.
- Collision body 24x36 (2x3 tiles), anchored bottom-centre: the frame's bottom edge sits on the body's bottom edge, and his body-centre x, 24 (the frame's centre line, between columns 23 and 24), sits on the body's centre, so mirroring him does not move it.
- Overhang of the 24x36 body at rest: his back and tail 8px on the left, his head and bill 10px on the right, and 2px of the body's height above his head left empty. The raised wing reaches 5px above the body, and the jump crouch and land squash push his tail out to 12px on the left.
- Portrait: 48x48, his head set into the top of his body, facing right, cut off by the bottom edge, with one ink outer line on a transparent ground.

## Logo

The logo uses a full canonical cream bird standing on a simple platform above a flat dark-steel sign carrying the Chibi's Way Home wordmark. `art/tools/logo.ts` draws three transparent PNGs with declared canvases: `logo` (558x239) for the title screen, `logo-nav` (226x30) for the site's nav bar, and `logo-icon` (53x41) for the /play/ nav column. The nav mark has one line of lettering beside the bird; the icon shows the bird and platform without lettering.

- The stacked title keeps `Chibi's` at 11px per glyph cell and enlarges `Way Home` to 9px, giving the lines comparable widths without distorting the font. The taller sign preserves clear spacing between lines.
- The dominant lettering and platform colour is `zone-blue`. The flat dark-steel sign, quiet light edge and ink outline separate the wordmark on pale steel and dark navy. There is no extrusion, bright cyan highlight or drop shadow.
- The bird retains the protagonist's cream body, tan wing, orange bill and ink dot eye, redrawn from the canonical sprite shapes with a one-pixel outline.
- The homepage image uses its intrinsic 558:239 ratio and natural height, without a fixed aspect-ratio box.
- The title is supplied by `WORDMARK`; the 5x7 alphabet in `GLYPHS` provides its letters. All three image keys, paths and canvas sizes stay fixed so navigation and title-screen placements remain compatible.

## Homepage

The homepage reuses the existing logo and city backdrops on a quiet powder-blue field. Repeating far and middle city layers form an `aria-hidden` backdrop across the main area, behind the page content. Preserve the muted palette, natural 558:239 logo aspect ratio and nearest-neighbour image sampling; no new illustration is required.

- Actions: the hero places primary Play first and Install second when available, each 144px wide and at least 48px high, with a 16px gap and 16px horizontal content padding. Play uses dark steel with a white label; Install uses grey with ink text. Preserve the existing browser install prompt or steps flow and hide Install once installed.
- Copy: the hero contains the existing game description and actions. About follows as a heading and one compact paragraph using the existing subline; Controls has its own section below. Keep the pitch at 20px and body text at 16px. Reflow or allow vertical scrolling rather than shrinking text.
- Layout: align Hero, About and Controls to one centred outer column, at most 960px wide, with 32px between groups. At viewport widths of 900px and above, the hero places the logo beside the description and actions in 1.2:1 columns with a 32px gap. Below 900px, stack logo, description and actions in that order, centred with 16px gaps. Keep at least 16px safe-area side padding and 24px top and bottom padding, with the bottom safe area respected. Short landscape screens retain vertical scrolling at full type size.

Page headers and hero content remain distinct from modal framing.

## Opening presentation

The runtime opening uses four single-shot beats on a plain `ink` field. Each shot has `background: null`, so it performs no background-image lookup. It uses the actual `bird`, `ferret-antagonist` and `ferret-parcel` sprites at native 1x in their `idle` poses; Fert is mirrored through `flipX` metadata while Chibi and the parcel are not. The authored anchors are 24,42 for Chibi, 24,48 for Fert and 12,24 for the parcel, all placed at y240.

The opening's footer is the shared [paging row](controls.md#sizing-and-spacing): secondary Previous at its left edge and text-only primary Next at its right, with Previous shown only when an earlier beat exists. Each face is 48px high and fits its label with standard horizontal padding. At 720x360, the row spans x16 to x704 with faces from y296 to y344, leaving a 16px bottom inset. A lone Next sits at the right edge. The caption has its own centred, wrapping row above the actions, with an 8px gap. Skip is a separate secondary action, 16px from the top and right edges, shown only when the current and immediate next page each have one Next action: every beat except the last. Keyboard focus goes visible Previous, Next (the default action), then eligible Skip; a control that becomes hidden yields focus to Next and cannot activate. Previous replays the preceding beat from its start without completing the opening.

Map travel reuses the existing `bird` sprite's looping `walk` tag, four 130ms frames on the 48x42 canvas, with bottom-centre anchor 24,42. Direction uses horizontal mirroring, and a stopped bird can return to `idle`. No separate map character artwork is required.

## Fert

Fert is the champagne ferret standing up on his hind legs in a stovepipe hat and bow tie, a talking animal that schemes against the bird's climb: in dialogue, in quips and through the hazards he sets. He is cute with a touch of slyness (round glinting eyes under a soft lid, a small smile, steepled paws), never scary or cross, and is never fought. `art/tools/ferret.ts` draws him; its header comment gives every frame's pose and timing.

- Shape: modelled on a natural ferret rather than a chibi. A long, slinky body stood upright with a small forward arch (a Bezier spine from the low hip to the high neck, stamped as overlapping discs), a small wedge head held level, short dark legs, and a tapering tail touching the ground behind as a third contact point.
- Fur: a champagne (skin1) coat with a skin2 shade crescent along the belly and a cream rim on the back; brown legs and tail with dark-brown far legs; a white face band, a skin2 mask round the eye and a pink nose.
- Eyes: round, 5px across with the corners cut, ink with a 2x2 white glint and a 1px cream glint, under a soft brown lid line that dips at the outer corner. Scheming, the lid drops to half.
- Kept apart from the bird: Fert's coat is 1.24:1 against Chibi's cream and the shade 2.12:1, Fert's outline is dark brown where Chibi's is dark slate, Fert's legs, tail and mask sit well below anything on Chibi, and Fert stands tall where Chibi is round.
- Hat: a tall, narrow plum stovepipe with a dark-brown rim light and a red band. Nothing touches it. Red (the band and bow tie) is the one accent; the hat and bow tie take an ink outline.
- Frame 64x80, facing left (mirrored for right), feet on rows 76 to 78 and the outline on row 79.
- Anchor: the frame's bottom edge sits on the collision box's bottom edge, and its body-centre x, 32 (between columns 31 and 32), sits on the box centre, so mirroring it does not move it.
- Portrait: 48x48, his head and neck facing right towards the text, as the bird's does, cut off by the bottom edge, with one ink outer line on a transparent ground. Neutral, smug (the lid at half) and annoyed (a brow dipped towards the snout).

## UI

The [form control style guide](controls.md) defines standard buttons, selection controls, shared states, spacing and explicit exceptions. The screen layouts below specify their placement.

Start navigation, logo and actions; Map labels, markers and actions; Opening captions and actions; room gift/helper panels and actions; and the placeholder Celebration interface use HTML, preserving their logical geometry, palette and native art sizes. Canvas retains their backgrounds and world art. Map masks follow the exact alpha of the regional miniatures and travelling bird so the HTML preserves their existing drawing order. The room helper's animated Pug portrait retains its native 44x32 frames and animation timing, with the DOM image following a hidden canvas animation clock.

The centred Celebration card uses the 400px small-card width limit and fits its height to the heading, body and actions, with 16px padding and 8px from body ink to the action faces. Each 48px-high action fits its label and any mark with 16px horizontal padding. Secondary Restart sits on the left. Green Continue with an ink play mark sits on the right. Keyboard focus goes Restart, then Continue. Both use the focus ring and the standard pressed fill.

These scene interfaces remain hidden until fonts and images settle, then reveal HTML and enable their input. Image readiness uses its own attribute; it never clears modal `inert` or scene visibility. Scene UI visibility leaves world children on the canvas unchanged. Keep modal isolation, scene visibility and shutdown cancellation independent of image readiness.

All positions are in base pixels (x, y, w, h) of the 720x360 layout as drawn. The game derives every press area from the drawn button at runtime: the button plus 25% of its shorter side on each side, clamped between 6 and 16px, and at least 48x48. Use and Jump instead each press within a square reaching 100 from its centre on every side (a clear circle of 63 plus the move hint's radius of 37), cut along the line midway between their faces' centres (the Game Kit cut) so the two never overlap; Jump's also extends to the canvas's right and bottom edges. Art gives only the drawn rects and centres.

The top section is the 48px nav height. Its controls (the Pause/Menu entry, Exit, the skill HUD and a room's Leave) centre their visible faces, above any lip, on y 24, on [whole logical pixels](layout.md#hudoverlays) with any spare pixel below: a 33px skill disc starts at y 7 and a 35px Pause/Menu or Exit frame at y 6. Their press areas keep their rule-derived sizes; the skills' and Exit's start at the view's top, and the Pause/Menu entry's reaches 3px above it. Horizontal insets are unchanged, with the HUD 12px in from the right.

### Skills and room rewards

`art/tools/skillIcons.ts` exports three transparent 16x16 glyphs. Each has one static `ready` frame at index 0 and one `muted` frame at index 1, both 100ms and looping. The alpha geometry is identical; `ready` uses cream and `muted` uses grey. These assets have no contact box or baked background.

| Skill       | Art key                |
| ----------- | ---------------------- |
| Dash        | icon-skill-dash        |
| Double jump | icon-skill-double-jump |
| Speedy      | icon-skill-speedy      |

The base 720x360 view places these discs left to right in this order in one horizontal top row of small buttons, 24px apart, level with Pause. Each 33px disc starts at y 7, centred on the top section with the spare pixel below, and the rightmost disc's edge is 12px from the game area's right edge, or the [safe-area clearance](#touch-controls) where that is larger, so the discs sit at x 561, 618 and 675 (548.83, 605.82 and 662.83 on the 874x402 reference phone). Each disc's 48x48 press target reaches 7px past its left and top edges and 8px past its right and bottom, so the targets sit at x 554, 611 and 668 from the view's top, 9px apart. All of these sit on [whole logical pixels](layout.md#hudoverlays). [The source layout](../src/ui/layout/skillHud.ts) adapts the positions to the view. Every skill and state uses the same 33px disc, matching Pause's resting visible disc (a 35px frame with a 1px transparent inset). A single fill covers the full disc in every state. Selection, recharge and disablement never enlarge or scale either the disc or glyph. The unchanged native 16x16 glyph sits 8px in from the disc's left and top edges and 9px from its right and bottom; its centre anchor remains 8,8.

The HUD discs are HTML buttons on the UI layer, each button's box its 33px round face, filled through the Game Kit HUD disc and sharp at every device pixel ratio, with the glyph drawn pixelated at native size; the action group gives each its 48x48 press target. The selected skill's button is marked pressed to assistive technology and described by its readiness. Keyboard focus keeps the resting face and draws the focus ring round the disc. Press uses an amber face and an ink glyph. The Skill details and room gift cards draw the disc as inline SVG from the [skill chrome layers](../src/ui/chrome/skillChrome.ts) in a 48x48 box, its circle centred at 24,24 and its glyph at 16,16. Fractional RGBA coverage smooths only the circle boundaries; the disc interior remains opaque. Preserve the global pixel-art renderer and nearest-neighbour glyph sampling. Do not bake selection, circle chrome or target coordinates into the glyph exports.

Locked icons are hidden. Unlocked icons remain visible, including when muted. Only one selected power-up affects play at a time. During play, a tap on an unselected power-up selects it and a tap on the selected one turns it off, leaving none selected, without performing either's movement action; a 500ms hold pauses and opens details without selecting the held skill. Selection and recharge produce three visual states:

- Enabled and ready: the selected skill uses a bright `yellow` (`#fee761`) face throughout, with its native `ready` glyph rendered in `ink` (`#181425`). The glyph holds 14.43:1 contrast against the face.
- Enabled and recharging: the selected skill uses a `dslate` face and its native `grey` (`#8b9bb4`) `muted` glyph.
- Disabled by another selected power-up, or with none selected: the unselected skill uses a `navy` (`#262b44`) face and its grey `muted` glyph.

In forced colours, an unselected disc uses `ButtonFace` with a `ButtonText` glyph. Selection reverses that pair. Focus is a `Highlight` outline; press uses `Highlight` with `HighlightText`. An unavailable HTML button uses `GrayText` for the glyph.

Double jump recharges when support resets its spent air jump. Being grounded or holding Jump alone does not mute it. Dash is recharging during its burst, cooldown or spent airborne charge. Speedy is passive and ready whenever selected. [Ownership and development overrides](../src/progress/skills.ts) determine availability; a false development override falls back to saved ownership and does not erase it.

Whenever the zone shows the skill HUD, a modal over it (Pause and its cards, skill details, a conversation, its required choice or a departure's summary) leaves it painted, dimmed with the screen and taking no presses. There is no skill row inside the Pause card; details open only from a hold in uncovered play. Details use the standard centred pale-steel card in the large [width family](controls.md#modal-content-fitting), full-size fonts, three-step scene dim and [ordinary close control](controls.md#modal-content-fitting), with a 24x24 X inset 6px and its 48x48 target. Closing details resumes play with fresh input.

The details card is an HTML card. Its body has no press areas, so it starts 8px below the X's press area, or below a taller title. The body is the skill's disc beside its description, 8px apart and centred on each other's height; the description is Regular body text wrapping within 512px, with inline [action-help illustrations](#action-help-illustrations). The disc is inline SVG drawn from the skill chrome layers in the 48x48 target: a single 33px yellow circle. Its native 16x16 `ready` glyph is filled `ink` where opaque, centred on the circle at native size and drawn pixelated. The disc is one image named from the player strings.

Gift grants, lifetime and skill selection follow the [gameplay rules](../gameplay/movement.md#chibi). Each new grant queues its [skill tip](#achievements), which shows after play resumes. The room reuses the top dialogue rectangle at 120,76,480,60 with the harmless `dog-pug` idle image at native 44x32, centred in the 48x48 portrait slot (2px in from its sides, 8px from its top and bottom) inside the 52x52 portrait frame. Supportive text, descriptions, grant placement and lifetime copy belong to gameplay data. A zone-scoped gift card displays that its power-up lasts until entry into another zone. The separate in-room details card is nonmodal: reuse native card and icon artwork without a close X, modal dim or additional pause behaviour. [Its measured layout](../src/ui/layout/skillDetails.ts) fits between the dialogue and the centred room footer, retaining the existing fonts and complete press-target clearances, with the same 16px card padding below its description as the Skill details card. Continue uses `ui-button-primary`, dslate with a white label and no play mark, at the standard 48px height with a content-fitted width. When an exchange is available, secondary Talk sits to its left with a 16px gap. The row is centred with a 16px bottom inset; a sole Continue stays centred. In ordinary rooms, the secondary Leave button fits its label with 16px horizontal padding. Its 48px-high frame starts at y2 and ends at x712, so the face excluding its lower lip is centred at y24. The 2px placeholder frame stroke follows its top path at y52 and keeps the 24px side and bottom insets. Room lifecycle remains source-owned; do not hardcode the illustrative mock's card dimensions.

Talk opens an optional exchange with Mallow, the mouse parcel clerk, followed by Chibi’s reply. `portrait-mallow` is transparent 48x48 pixel art, shown unmirrored at native 1x in the right-side 52x52 frame, facing left towards Chibi. Its sole `idle` frame loops at 1000ms, with no world body, hitbox or contact mask. The automatic entry helper remains the existing Pug; preserve its artwork and originals. Closing the exchange restores focus to Talk without leaving the room.

For the room-owned conversation, `DialogueScene` sets the foreground panel to 1.0 alpha. Pointer-transparent ink backings cover the panel and name-tab footprint (x120 to 600, y66 to 136) and the full-width bottom navigation band (y296 to 360), clearing the covered helper transcript and room footer. The remaining room stays painted, dim and inert; its nonmodal gift card and underlying controls keep their layout.

### Achievements

`art/tools/achievementIcons.ts` draws the achievement art and holds the achievement ID table, in tag order.

- `icon-achievements` is the 20x20 nav icon: a trophy cup with two handles, a stem and a stepped foot, cream with tan on its lower-right edges and no outline, like the other nav icons. The export is retained; the current Menu uses a labelled Achievements action rather than a standalone Start icon.
- `icon-achievement` is one transparent 16x16 sprite with one tag per achievement ID. Each tag has frame 0 `unlocked` and frame 1 `locked`, 100ms each. The consumer shows the frame for the state; it does not play the tag. No contact box, hit box or slice.
- The list sits on the `ui-settings-card` lgrey face. Unlocked glyphs are full colour, and every pixel that meets the background is ink (11.0:1 on lgrey), so cream, white and pastel parts never touch the card. Locked glyphs keep the identical alpha geometry in flat `slate` (3.36:1 on lgrey, lighter than the dslate locked titles), authored rather than tinted at runtime. Each glyph must read by silhouette alone, so overlaid parts knock a 1px transparent gap out of what they cover, and fence gaps and apartment windows are transparent.
- Card: an HTML card on `ui-settings-card`. Entries fill down two 320px columns, then across, a page at a time: as many rows as fit the view, three rows of six entries at 720x360. Each row is as tall as its taller entry, and one gap separates every row on every page: the form stack's preferred 25px, reduced uniformly where the card would otherwise scroll, to no less than 8px from a description's last line to the next title. Descriptions fit their column in at most two lines; reword one that would make a page scroll rather than shrinking the gap below 8px. One footer row below holds the unlocked percentage at its left edge (on its own line above the row where it does not fit), Previous, the page count and Next, centred on the row as one group, and primary Back at its right edge, as the [counted pager rule](controls.md#sizing-and-spacing) places a primary action. Every page keeps the tallest page's list height, so the card keeps its size. Each entry's icon shows its `unlocked` or `locked` frame at 16x16, nearest, centred on its title's line, with the entry's state as its text alternative. A pager button with no page to go to takes the flat disabled face.
- Unlock notice: the [dialogue panel](#dialogue-box) without a name tab, its icon the `unlocked` frame as an HTML image at 48x48, drawn pixelated, in the portrait slot. A notice shows only once its icon's cut is ready, or with the frame empty if the cut fails.
- Tips: first-time tips, the skill tip for each new grant included, show in the unlock notice's panel, queued behind unlock notices, with the Tip speaker's name tab and [portrait](#dialogue-box). The skill tip sets the skill's title in Bold, then its `ready` glyph, unfilled so it reads `cream` like the panel's text, as an HTML image one body line (20px) square, drawn pixelated. The panel's `data-notice` attribute tells a tip from an unlock.
- Families: `escape-<boss>` is the boss's head (read from head shape and markings, as in the portraits) with an amber exit arrow at the lower right. `first-try-<boss>` is the same head over a gold laurel wreath (yellow with amber), open at the top. `clear-<zone>` is the zone's emblem in the [zone primary](#zone-primary-colours) and shade: a three-tower skyline, a sawtooth factory with a smoking chimney, a picket fence, a conifer, a pitched-roof house and an apartment block. `no-death-<zone>` is the same emblem one row lower, with a large yellow sparkle at the upper left and a small one at the upper right. The apartment's cornice fills the top, so its `no-death-apartment` emblem sits four rows lower, its door and foot cropped by the frame, and takes a small sparkle at both corners, keeping the cornice whole. `gift-rooms` is a red gift box with a yellow ribbon; `home-without-skills` is Chibi facing a small house.

### Dialogue box

- The dialogue panel is at the top, 120,76,480,60, centred on the view. One paragraph of at most two lines shows at a time; advancing replaces that paragraph rather than adding a chat history. Play is frozen while the conversation is open; the touch controls stay drawn under its dim and take no presses.
- Conversations, barks, unlock notices and tips use the HTML `ui-dialogue-box` panel. The speaker's coloured `ui-name-tab` is its heading. The footer is HTML too. The gift room's helper uses the same HTML panel.
- Hosted conversations place the unframed 48x48 portrait flush with the panel's left or right edge, with 6 logical px above and below. The bird is on the left and other speakers are on the right. Repeated paragraphs keep the speaker's side. The left-aligned paragraph is 416 logical px wide, with an 8px gap beside the portrait and an 8px inset at the far edge. Its start and the name tab's left edge are at x176 for a left portrait and x128 for a right portrait at 720x360. Portrait artwork keeps its authored orientation and scale.
- In hosted conversations the tabs span y66 to y86, below the Pause and skill HUD press areas, which end by y50. The tab is the name's advance width plus 12px. Bold text starts 6px inside the tab and centres vertically. Amber, green, pink and tan tabs give ink text at least 6.6:1 contrast and each holds at least 5:1 on the panel's navy.
- Barks, notices, tips and the standalone room gift helper retain the 52x52 portrait frame and its 48x48 slot. Smaller images centre in the slot. The Tip portrait is an upright light bulb with warm yellow glass, white glints and short rays above a grey screw base. Its single `neutral` frame loops at 1000ms.
- Next uses the primary `ui-button-primary` face with a white label at rest. Previous and Skip use the secondary `ui-button` face with an ink label at rest. Previous appears only when an earlier paragraph exists. Ordinary, room and departure conversations use the shared [paging row](controls.md#sizing-and-spacing) at the bottom: Previous at its left edge and Next at its right, at 720x360 spanning x16 to x704 with faces from y296 to y344 and a 16px bottom inset. Each action fits its own label and standard padding. A lone Next sits at the right edge. Skip sits separately, 16px from the top and right edges, only when both the current and immediate next page offer one Next action. It is hidden on the final or sole paragraph. Use the shared [button measurements](controls.md#sizing-and-spacing) for label centring. These dialogue actions use text labels alone. Keyboard focus visits visible Previous, Next, then eligible Skip; a control that becomes hidden yields focus to Next and cannot activate.
- Next advances the current conversation; Previous restores the preceding paragraph without completing the conversation. Eligible Skip skips its remaining paragraphs but opens any required terminal choice without selecting an answer. A required choice is an HTML alert dialog in the `ui-settings-card` frame at the small width family, named by its prompt, with no title, close X or default answer: the Regular body prompt above its answers, ordinary `ui-button` faces stacked 8px apart, centred at the shared width fitted to the widest answer label with 16px padding on each side, with no answer focused. While it shows, the conversation's panel and controls stay painted, dim and inactive beneath it. No live conversation currently configures a choice.

Framed panels use these positions at 720x360.

| Speaker | Portrait frame | Portrait origin | Name tab                   | Paragraph x and width |
| ------- | -------------- | --------------- | -------------------------- | --------------------- |
| Bird    | 124,80,52,52   | 126,82          | right edge x592, y66 to 86 | x184, width 408       |
| Other   | 544,80,52,52   | 546,82          | x128, y66 to 86            | x128, width 408       |

Framed panels place the frame 4px from the panel’s top, bottom and adjoining side, with 8px from the frame to the text and from the text to the far edge. The text column's lines sit a body line (20px) apart and trim with CSS `text-box: trim-both cap alphabetic` to the first line's cap height and the last line's alphabetic baseline, and the column centres them down the panel, so their ink centres on it: at 720x360, one line's cap-to-baseline ink spans y100.5 to 111.5 and two lines' y90.5 to 121.5, about the panel's y106 middle. Where the browser does not support `text-box`, the line boxes centre instead. The room gift panel centres its text the same way. The name tab's lower 10px stay above the first line, so it never covers text. A panel with no speaker name has no tab. The achievement unlock notice uses the same panel without a name tab: the unlocked `icon-achievement` frame, an HTML image at 48x48 drawn pixelated, fills the left portrait slot, a bold notice line comes first and the description follows as the second line, the two centred on the panel. A notice shows, and its time starts, once its icon's cut is ready; if the cut fails, it shows with the frame empty.

In a conversation, a fresh tap off Previous and Skip advances, the panel and its name tab included. A fresh tap on Previous restores the preceding paragraph, and one on Skip skips; the buttons keep their own press areas. A bark's or notice's panel and its shown name tab together are one press area, with no separate tab target: a fresh tap there dismisses only that panel.

Both paragraph regions use the [body role and line height](#typography-scale). Labels, portraits and text move as layout elements; their textures keep their authored orientation and scale.

### Modal backdrops

All actual modals use the canonical shared-kit backdrop painter to dim the underlying scene by three `palette.darker` steps and block its controls. Apply this without exceptions to update notices, settings, pause, install, restart, death/retry, stage selection and modal dialogue or choices. The stage and zone summary draws a black view instead. Keep the existing palette treatment and standard text contrast. Draw one canonical modal backdrop pass for the visible layer. Death/retry passes its ordinary frozen snapshot to the painter once, without the `alreadyDimmed` bypass. Use that identity bypass only for an image that is genuinely already dimmed. The remapped image receives no alpha overlay; the opaque ink fallback remains unchanged. Only the top modal window takes input. Everything outside it, including the top section's controls, the skill HUD and any card beneath, stays painted and laid out, dimmed and inactive, with no region or top-bar exclusion; never hide, remove or reparent an underlying control in place of the dim. A tap anywhere outside the window invokes its existing Cancel or Back dismissal when it is closeable; a mandatory card (death/retry, a required choice) ignores it, and no tap activates controls underneath. An HTML card shows once the canvas dim beneath it is ready. Its full-area HTML backdrop draws nothing; it takes every press outside the card, the bars beside the game included. HTML under the top card (the Pause/Menu entry, the skill HUD and any card beneath) dims through the same three `palette.darker` steps: it is marked dimmed and takes the dimmed skin, so its palette colours, cut frames and images and palette-tagged SVG shapes each take their ramp's darker entry. No element under the top card stays live or lit. A conversation, its required choice and the stage summary open in the same modal layer and dim the HTML under them the same way: a bark or unlock notice panel, the Pause/Menu entry and the skill HUD, its glyphs included, none of which take presses there. Under a choice, the conversation's panel (box, portrait, name tab and text) and its footer stay painted and dim with the rest. The dim needs no separate dimmed art.

Page headers are ordinary page content. Every actual modal title centres across the whole modal, including the death card, long install steps and the stage picker. Reserve the full positioned close target plus the normal gap equally on both sides, which gives 50px clearance per side; the death card keeps that clearance without a close X. Wrap titles at full font size and grow the header or modal when needed; never shrink text. Full-page headers, button styles, body padding, the width families and close-control geometry remain unchanged.

### Stage progress and retry

The rulebook owns failure behaviour, timing, progress calculation and time accumulation; the game supplies every label and value.

- Stage progress is a non-interactive 4px DOM strip at the canvas's bottom, spanning the 720px play view. Its rows are 1px `ink` on top, 1px `yellow` and 1px `amber` fill over a `dslate` track, then 1px `ink` on the bottom. At 720x360 it occupies 0,356,720,4. On any canvas it spans the game area's bottom edge and rises by the bottom [safe-area clearance](#touch-controls): 0,337.19,720,4 on the 874x402 reference phone. Its filled length continues to show percentage through the stage, with the existing visibility. Its DOM geometry follows the game area's size and shift. Keep it separate from UI buttons, with no glow or pulse. Boot and death loading indicators retain their separate 2px top strips.
- On failure, show a small recoil, a pronounced falling tilt to support, a brief impact squash and a small rebound into a round grounded sit. Its belly has a short flat centre and rounded contact ends. Feet remain visible during recoil and fall, and are hidden during impact and seated rest. The sprite has no baked world movement. Before the first death pose, visibly pan the paused world to the final bottom-centre framing described below. Show the retry card as soon as the seated pose is reached, holding that pose beneath it without an extra timed pause or automatic retry.
- Before the first death pose, visibly scroll the camera to place the final sprite frame centred horizontally at x360 with frame bottom y348, leaving the configured 12px bottom inset in the logical 720x360 view. Derive pan duration from actual camera distance at 360px/s, clamped to 0.5 through 2 seconds, using shared `sineInOut` easing; an exactly zero-distance pan completes immediately. Keep simulation, input and active-play statistics frozen throughout the pan, then play the death sequence once before opening the modal. Cancel pending pan completion on shutdown so it cannot start a late animation. Preserve the authored 48x42 frame and its transparent padding. For a void fall, begin the presentation 96px above the final floor so the whole fall remains visible. Resolve the presentation floor once at the planned post-recoil position; only the presentation sprite moves while the rules state stays frozen. Keep the same camera framing through recoil, fall, impact, bounce, seated rest and the centred modal snapshot. Play the death sequence once; opening the modal neither reframes the camera nor replays the animation.
- Dim the frozen environment once through the canonical shared-kit modal backdrop painter with three `palette.darker` steps. Pass the ordinary snapshot without the `alreadyDimmed` bypass or another dim pass. Centre the measured modal on both axes of the full logical viewport. The world owns idempotent camera scroll and bounds restoration on retry, title return or shutdown; cancel contact-feedback offsets before restoring the original camera. Physics and retry behaviour remain unchanged.
- Card: an HTML alert dialog in the `ui-settings-card` frame at the medium width family, with no close X or title bar, named from the player strings and described by its stage, progress and statement lines. The zone name is its title, which keeps the symmetric 50px close-target clearance without a close X. Below it, centre the identity group, `Stage <number>: <stage name>` and Progress, 4px apart. The title's ink sits as far below the frame as the first line's ink sits below the title's. Stage numbers are 1 through 6 within Apartment and 1 through 3 within the other zones.
- Statement: one current-antagonist statement, 8px below the identity group, as Regular body text without a separate speaker name, portrait or top overlay. It wraps within the card's width.
- Metrics: Last time, Best time and Attempts in the left column, and Stage total, Zone total and Run total in the right, as two description lists of equal width either side of a 2px `ink` vertical divider at the card centre. The shared Game Kit divider reserves 12 logical px of layout space between each side of the stroke and the neighbouring column box. Each row's label aligns left and its value right, at least 8px apart, with 4px between rows; the region's height is the taller column. The metrics sit 8px in from the content on every side, which puts 16px between them and the lines above and the actions below, and at least 24px between the columns and the card's sides. The divider's width is a whole number of CSS px.
- Line boxes: each identity, statement and metric line has a 16px line box for one line, and each further wrapped line adds the 20px body line height. The first identity line's box trims to its cap height, so the title balance measures to its ink. Text keeps the standard Chibi Sans sizes; longer text grows the card rather than shrinking.
- Fit: apply the [shared modal content-fitting rule](controls.md#modal-content-fitting) in CSS: 16px outer padding, the medium width family's width, centred on both axes, with the height fitted to its content.
- Last time measures the current attempt. Best time is the fastest successful attempt and excludes failures. Attempts includes the current attempt. Stage total accumulates active play in this stage across generated runs, retries and revisits. Zone total accumulates it across all stages and visits of the zone, and Run total across the whole playthrough. All three last until a confirmed Restart, and saved Continue preserves them. Death/retry preserves the generated stage run. Paused dialogue, interstitials and menus do not count as active play.
- Place the secondary Back to title action on the left and primary Try again on the right, using the standard height, individually fitted widths, label font and focus treatment in [the form control guide](controls.md#retry-actions). Neither an outside tap nor an elapsed timer retries the stage.

### Live barks

Ordinary dialogue, bark, automatic gift-room helper and achievement notice panels use `ui-dialogue-box` at 0.60 alpha; the room-owned Talk conversation uses the opaque panel and local backings described above. Text, name tabs, portraits and icons remain opaque. The skill HUD stays visible during barks. A bark's panel and tab cover x 120 to 600, y 66 to 136 of the world's top band; the tab top (y 66) sits below the top button row's press areas: the skill targets end at y 48 and the Pause press area at y 50. Present a live antagonist bark only while its owning actor's rendered sprite bounds intersect the viewport, and hide the current bark if that actor leaves. Keep an owned line pending and unheard while its owner is offscreen. A scheduled bark without an owner, such as Fert's journey barks, plays as an offscreen voice and needs no visible actor. Mark a line heard only when it actually starts.

A bark shows the shared HTML panel in a polite status region that takes no presses. A fresh tap on its panel or name tab dismisses it, and the tap still reaches the world and the touch controls under it. While a door opens and its room shows, the showing bark hides and holds its time, then shows again for the rest of it once Chibi leaves.

### Touch controls

The move hint and the movement knob are decorative, non-interactive SVG elements (`pointer-events: none`) on the HTML UI layer; the game input owns the movement touch. Use and Jump are Game Kit HUD discs that own their press areas: each area reaches beyond its disc (Jump's to the canvas's bottom-right corner) and is cut along the line midway between the two, so a press holds one button only, and a touch on a disc does not move Chibi. Keep the existing 75x75 control frames, 11x11 knob and 85% opacity. Their geometry follows the canvas size and the game area's shift. Pause captures the world once while the UI layer dims and blocks these controls with the rest of the covered interface. Settings changes update the controls immediately under that dim, without keeping them live through a modal.

Two round buttons for the right thumb, Use above and to the left of Jump. Each is the move hint's open ring, 73px across with no face: a 3px cream band between 1px ink lines, with its icon centred and fringed in ink, so it holds 3:1 on any ground, the sky and any character. No label. Not drawn on desktop or when the setting is off. On any touch screen a touch still presses them in the same areas, drawn or not; a mouse press there goes to the playfield.

| Control | Centre, as drawn | Frame | Ring      | Icon       |
| ------- | ---------------- | ----- | --------- | ---------- |
| Use     | 543,203          | 75x75 | 73px wide | three dots |
| Jump    | 623,283          | 75x75 | 73px wide | caret      |

- Centres are the base 720x360 layout, as drawn, in game-area coordinates. The canvas fills the screen and the fixed 2:1 game area is centred in it, with bands beside it or above and below it on other aspects. Jump and the move hint are placed from the game area's edges: each drawn ring 60px in from its side edge and 40px up from its bottom edge.
- Safe-area clearance: on a notched phone, every HUD and edge control (Pause/Menu, Exit, the skill row, Jump, Use, the move hint and the progress strip) keeps the larger of its own edge distance and the clearance, how far the device's safe-area insets reach into the game area, on whole pixels. Left and right both use the larger of the two side insets, so the layout does not shift when the phone turns; top and bottom each clear their own inset. Controls only move inward. On the 874x402 reference phone (DPR 3, insets 62 left, 62 right, 0 top and 21 bottom CSS px) the game area is 35,0,804,402 CSS at 1.1167 CSS px per logical pixel, and the clearance is 24.18 logical px on each side and 18.81 at the bottom: the Pause disc's edge and the skill row's right edge sit 24.18 in, while Jump stays at 623,283 and the move hint at 96,283.
- Use keeps -80,-80 from Jump. Every control and its press area moves with the game area, anchored to its top-left (`viewShift`).
- Live Move, Use and Jump chrome and the separate 11x11 movement knob use procedural SVG layers. Keep the 75x75 control frames and 73px rest diameter, centred at 37.5,37.5. The open ring has a 3px cream core between 1px ink edges, extending 5px inward from radius 36.5. Jump uses a 3px caret stroke; Move uses 4px chevrons; Use has three 8px cream dots. Symbols retain 1px ink borders. Render live Move, Use and Jump, including the knob, at 85% opacity in every state without changing stroke widths. SVG smooths these edges while world art and shared atlases retain their native sampling. Help illustrations use the same procedural geometry with the filled treatment below.
- Use and Jump press: while the disc is held its icon is white and the ring keeps its colour and size. The held look is a static drawing shown from press to release, with no animation. In forced colours the ring uses `Canvas` and `CanvasText`, and the pressed icon uses `Highlight`.
- Movement: a touch anywhere off a button sets its own neutral point. The move hint (`ui-move-hint`, 75x75) shows where to put the left thumb: an open ring 73px across with no face, a 3px cream band between 1px ink lines and an ink-fringed chevron each side, so it reads on any ground, the sky and any character. It is a drawing only, with no press area. At rest its ring sits 60px in from the game area's left and 40px up from its bottom, or further in by the safe-area clearance, level with Jump and mirroring it: centred at 96,283. While a touch moves him, the game draws it on that touch's neutral point, anywhere on screen, lights the dragged side's chevron (`held-left`, `held-right`) and slides its knob (`ui-move-knob`, 11x11) up to 12px left or right; on release it returns to rest.

### Action-help illustrations

Inline Move, Use and Jump illustrations in help and skill descriptions use opaque `navy` circular faces, with `cream` rings and symbols edged in `ink`. Reuse the live controls' rest geometry uniformly, scaled to a reserved square frame, including the centred movement knob: 40x40 in the homepage's Controls table, and one body line height (20x20) in card text, with the frame's bottom on the text baseline. Do not add a separate help stroke weight or fill live control interiors. The action's label is Bold, 4px before its illustration, and the two wrap as one. These illustrations add no raster assets or shared-atlas filtering changes.

- HTML gift and Skill details cards: inline SVG from the same help chrome layers, one body line (20px) square with its bottom on its line's baseline. It rises above its line box and the line box grows to hold it. The Settings card's Display joystick and Display Jump and Use buttons rows use the same 20px icons centred in the row's icon slot, outside the text.
- Homepage: static SVGs with automatic image rendering.

Keep the action label and illustration together when wrapping. Reserve the label's complete measured width plus any positive centring offset on both sides, then a 4px gap and the full 40px icon frame. Following text retains its measured space advance (4px with the current body font). On the homepage, centre the label and icon on each other's height; text never overlaps the icon reservation. Preserve the existing strings and full font sizes.

### Dash wind

Dash wind uses three horizontal cream cores behind Chibi, each 2px thick with a 1px ink border (4px total height). Core base lengths are 36, 27 and 18px at local rows 14, 23 and 32 of the unchanged 48x42 frame. The nearest outer border pixels leave gaps of 4, 8 and 5px beyond the rear frame edge; cores start 1px farther away. Mirror placement with the committed dash direction so no stroke appears ahead of or inside the frame. Draw all borders before all cores. The first six core columns retain the head strength, which decreases from full opacity towards 75% over the active phase; the remaining columns fade towards the distant tip with exponent 1.35. Lengths shorten by up to 25%, rounded to whole pixels, as the effect ages. Age follows the configured active dash phase, with no separate lifetime or post-dash tail; the strokes disappear completely when the phase ends. The effect draws on the world plane behind the bird, outside the controls camera, and clears for pause, modal, room, death and retry views. This procedural effect adds no texture, contact mask, body pose, invincibility cue or cooldown icon.

### Double-jump cue

An accepted second-jump launch that survives its step in the same area emits two upward open cream carets matching `icon-skill-double-jump`, with a 1-world-pixel ink border. Attach the cue to the current 48x42 presentation frame's centre on every draw, using the same frame as dash wind. [Cue values](../src/data/airJumpCue.ts) set scale 1.5 and offset 0,32, placing the upper ink apex 1px below the full frame's bottom. Add a 4px horizontal lead in the sign of actual horizontal velocity, with no lead at zero velocity. Only the linear fade depends on elapsed time over the 240ms duration; there is no fixed launch origin, independent rise or trailing emission. Round the attachment anchor once before placing the scaled caret pixels, keeping the bordered cue at 17x22 world pixels even at fractional frame positions. The paired once-only `double-jump` body tag uses frames 21 through 24 for 240ms; pose priority is active dash, double jump, then ordinary movement. Clear the cue and bounded body pose on landing, cover, death, area change or shutdown. Ordinary and refused jumps emit no cue. This presentation changes no physics or contacts; Chibi retains the fixed 24x36 collision body. Dash retains its separate three horizontal wind lines and matching `icon-skill-dash` glyph.

### Start screen

The game boots into the start screen; Start goes to the map. A nav bar runs across the top with icon buttons at its right, and Start sits below the logo.

`start-background` is an opaque 720x360 static image at origin 0,0, drawn by `art/tools/start.ts`: pale steel sky, seven low outer skyline silhouettes and one ground band. Its three existing palette colours leave the logo and actions clear. Use it directly without ambient dimming; it has no repeat, animation, collision or lights. The responsive homepage retains its separate composition.

- Nav bar `ui-nav-bar`, 0,0,720,48.
- Start places the Exit navigation disc in a 35x35 frame at 676,6, on [whole logical pixels](layout.md#hudoverlays). The disc is 33px across at 677,7, with the spare pixel of its centring below, and a 53x53 press area at 667,0. The button takes its accessible name from the Exit action and dims under modals. Settings and Achievements are inside Menu. Exit shows only where exiting works, detected at runtime as the [shared navigation policy](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#pause-and-menu-navigation) requires: an installed app window that can close, which is Chromium on Android and desktop launched with single-entry history and a close watcher. Exit closes the app window. Every browser tab, iOS, Safari, Firefox Android, Samsung Internet and Edge Android hide it.
- Logo (`logo`, intrinsic 558x239) is proportionally contained in the available horizontal and vertical space above the action row. Its top remains y 60; derive its display size from the texture ratio and available space. At the default 720x360 view it displays about 450.6x193, centred horizontally, leaving 15px to the drawn actions and 3px to their expanded hit areas. [Sizing and spacing](controls.md#sizing-and-spacing) owns the Start, Restart and Continue styles, positions and default action. Nav and icon controls keep their separate styles.
- Exit uses the same Game Kit disc face, rim and ring as Menu, with the Game Kit exit glyph in a 21px icon box centred on the face. The resting face is navy with a cream glyph. Keyboard focus keeps the resting face and draws the focus ring round the disc, and press uses amber with ink. In forced colours, the resting face and glyph use `ButtonFace` and `ButtonText`, focus is a `Highlight` outline, and press uses `ButtonText` and `ButtonFace`. The shared rim and ring stay visible in every state.
- Button labels centre horizontally and vertically by their actual visible ink, including font bearings, within each state's drawn face. Use the shared [button measurements](controls.md#sizing-and-spacing), press handling and focus handling. Start and Continue on this screen omit the play mark. The map uses the same standard primary and secondary button styles.

### Pause, settings and install cards

Entry routing follows the [shared Pause and Menu navigation policy](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#pause-and-menu-navigation), and vertical action order follows [product consistency](https://github.com/andornaut/games-workspace/blob/main/docs/design/game-policies.md#product-consistency). Chibi uses the same HTML card frame and close X for both titles. Both list Achievements, Cheats, Settings and Back to title, with Back to title hidden on Start. The primary action is Resume in Pause and Close in Menu. The order follows the [action layout](controls.md#modal-content-fitting). When Back to title is visible, the four secondary actions sit in two columns, Achievements beside Settings above Cheats beside Back to title, with the primary action centred below; focus follows those rows. The four-action Start Menu keeps one column: Achievements, Cheats, Settings, then Close. Settings, Achievements and Cheats open above the invoking card, which stays visible and inactive. Only the top card takes input. Dismissing a nested card restores focus to its entry, including when Back or the close X dismisses Cheats. Install opens the browser-specific steps from Settings.

Every ordinary modal uses the [shared content-fitting rule](controls.md#modal-content-fitting): it takes its width family's width, held 16px in from the view's sides, and its actual title, full positioned close press target, body rows and actions determine its height. Ordinary body content keeps 16px clear padding; height remains content-fitted without a minimum. A 24x24 close face sits exactly 6px from the panel's top and right edges and retains its 48x48 press target. Reserve the full positioned close target plus an 8px gap symmetrically around the centred title. Keep every other interactive control's expanded press rectangle below that target plus the same gap; never clamp or shift the close target to fit the panel. The pale steel `ui-settings-card` frame has an ink border, no title bar, an ink title and an ink close X where closing is allowed. Text remains at its normal size.

- The shared Pause/Menu entry uses a Game Kit HUD disc at full opacity. The host draws the face, a 1px ink rim inset 1px and a 2px cream ring inset 2px in all states. The visible disc is 33px across within its 35x35 logical frame. The Game Kit control glyph for the current mode, pause or menu, sits in a 21px icon box centred on the face. The resting face is navy with a cream glyph. Keyboard focus keeps the resting face and draws the focus ring round the disc. Press shows the Game Kit pressed face, amber with ink, at the same diameter, with no press strip. It has no visible label. The disc's centre is 17.5,17.5 within its 35x35 frame at top-left 11,6, on [whole logical pixels](layout.md#hudoverlays), so the disc's edge is 12px in from the game area's left, or the [safe-area clearance](#touch-controls) where that is larger (24.18 on the 874x402 reference phone), and its top at y 7, centred on the top section with the spare pixel below. Every control moves with the game area, anchored to its top-left (`viewShift`); [touch controls](#touch-controls) places Jump, Use and the move hint. The shared entry is available to touch and keyboard users through the global UI layer; under any modal it stays painted, dimmed and inactive. Preserve the source's boot, readiness, disabled-state and story input guards. The HTML button's box is its 35px frame. Its press area is that frame grown 9px on each side by the shared press-area rule, in whole pixels: 53x53 at 2,-3, ending at y 50. It keeps the top-shift anchor. It takes no keyboard focus in play. In forced colours the rim and ring use `ButtonText` and `ButtonFace` respectively, with focus as a `Highlight` outline and press indicated by the shared face and glyph colours.

| Card     | Title    | Contents                                                                                                                                                        |
| -------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pause    | Paused   | Achievements beside Settings, Cheats beside Back to title, then primary Resume                                                                                  |
| Menu     | Menu     | Achievements beside Settings, Cheats beside Back to title, then primary Close; on Start one column of Achievements, Cheats, Settings, then primary Close        |
| Settings | Settings | Display joystick and Display Jump and Use buttons rows on the left; FPS counter and Reduced motion rows on the right; graphics and build status; footer actions |
| Steps    | Browser  | The browser's own steps paragraph beside its glyph                                                                                                              |
| Restart  | Restart  | The question above secondary Cancel on the left and primary Restart on the right. Focus goes Cancel, Restart, then the close X.                                 |

- Buttons at rest: `ui-button-primary` has a dslate face on a navy lip with a white label; `ui-button` has a grey face on a slate lip with an ink label. Both keep their 16x28 nine-slice shape and margins 2,4,2,6. Labels sink 2px while pressed. Horizontal actions fit their own content and padding. In ordinary single-column Menu and Pause stacks, the shared Game Kit action group centres faces sized to the widest label plus 16px padding on each side. Keep 8px between faces and retain the separate two-column Pause grid. The Cheats card uses the small width family. Its Unlock all power-ups and Unlock all zones actions stack in one centred column of equal-width faces 8px apart, above the Invincibility row and a centred primary Back.
- Settings rows: a row has no box. Each is one HTML button and its whole press area, at least 48 logical px high with no press margin and a target of at least 24 CSS px per dimension: its icons centred horizontally in a 20px column, with the first icon centred vertically on the first label line. Every row's Regular `ink` label starts at the same x, with its note aligned to the label's left edge. The switch and its state word sit at the right end, 8px from the text column and centred vertically as one block. Display joystick shows the move hint and Display Jump and Use buttons stacks Use above Jump with a 4px gap. Both rows use 20x20 [inline control icons](#action-help-illustrations), hidden from assistive technology. Under each switch row's label is its own description from the player strings (`settings.descriptions`) as a note in Regular body text (16/20) in `dslate`, which also describes the row to assistive technology. A row grows when its note wraps, without shrinking its fonts or press target. The label and note have 8 logical px of visible clearance. Each Settings switch has 8 logical px of visible clearance above its centred state word in Regular body text, in a value column as wide as its own column's widest state word: Shown or Hidden on the two touch rows, On or Off on FPS counter and Reduced motion. The state word is hidden from assistive technology, which reads the row's `aria-checked`. Reduced motion shows a 16x16 dslate icon in the same slot and FPS counter its own SVG icon. The rows fill two equal columns 16px apart; each column's rows share its width. The form prefers 25 logical px between painted row groups and reduces that gap uniformly when needed to avoid scrolling. The first row starts 8px below the X's press area, or below a taller title. Keyboard focus draws the shared focus ring round the full row; press colours the full row and its text using the shared button state colours. `icon-reduced-motion` (a ball with three speed lines) remains 16x16, drawn pixelated. Settings and Cheats use the 32x16 [Game Kit switch glyph](controls.md#selection-controls) in the existing row slot: a round white knob, right on a dgreen track when on and left on a slate track when off. The `ui-switch` raster states remain served exports. Hiding a control hides only its drawing.
- Settings footer: use the [Game Kit footer action group](https://github.com/andornaut/game-kit/blob/v3.0.0/docs/reference/ui-controls.md#action-groups-and-ui-theme). When available, secondary Install sits 16px to the left of primary Back, with both centred as a group. Back is centred on its own when Install is hidden. Install keeps its 16x16 icon 8px before its label.
- Build label: dslate Regular body text, centred, 8px below the columns and above the footer action group.
- HTML cards: a card on the HTML UI layer draws the `ui-settings-card` frame and its button faces (`ui-button` and `ui-button-primary`, tags `normal` and `pressed`, and `ui-button`'s `disabled`) as CSS nine-slices cut from the loaded sheets, with each slice margin a whole number of CSS px. The pressed face replaces the normal one while held and its label sinks 2px. The close X is the Game Kit close button: the kit X in ink over a clear resting face, with a round focus and press fill in the existing face and ink tokens. The `ui-close` raster states remain served exports. The canvas still draws the dim.
- [Button focus and press](controls.md#interaction-and-accessibility) use the focus ring outside the face and in-face press colour with the ordinary frame, lip and pressed motion. The close target and other press areas keep their existing dimensions.
- Install steps: each browser kind has its own title and one paragraph of steps at the existing font size, beside one 16x16 glyph: Share on iOS, install on Chromium desktop, and the browser-menu glyph on Chromium Android, Firefox Android, Samsung Internet, Safari on Mac and other browsers. Firefox desktop, which cannot install the game, shows no glyph. The steps card takes the settings card's place in the same view, and its focus starts on its close X. Its steps wrap within 320px beside the glyph, 8px apart and centred on each other's height, or within 344px where there is no glyph. The card takes the medium width family, and its height fits the wrapped steps and the close control.

### Update notice

The update notice is a modal titled Update available. It can appear over the active scene after the game enters play. [Update notice action](controls.md#update-notice-action) owns its actions, acceptance and dismissal. The game supplies the words and behaviour.

- Assets: existing `ui-settings-card`, secondary `ui-button`, primary `ui-button-primary` and shared SVG Close, with the shared [typography roles](#typography-scale) and their current implementation status. Preserve the canonical three-step dim backdrop, exclusive modal input and ordinary focus, press and dismissal guards, without new art or palette colours.
- Fit: apply the [shared modal sizing rule](controls.md#modal-content-fitting), centred on both axes, at the small width family, with 16px ordinary body padding and the close face's separate 6px top-right inset. Height remains content-fitted. The header accounts for the entire positioned 48px close press target, not only its face. Keep at least an 8px gap between the close target's bottom and each action's own expanded press target, not merely its 48px drawn face. Centre the title across the card, reserving the full target and its clearance symmetrically.
- HTML card: an alert dialog on the HTML UI layer over every scene, with secondary Cancel, primary Update now and the close X. Focus goes Cancel, Update now, then the X, in screen order. The browser fits it to the shared rule; the remaining measurement terms below are what that fit holds.
- Measurement: derive the header from the actual title ink plus the mirrored 50px close-target reservations. Fit each action to its own label with standard horizontal padding and a 16px gap when side by side, and place their complete expanded press targets below the y50 clearance. Derive the card height from the actual bounds and ordinary body padding, without a minimum height. Longer copy grows the frame's height, or moves the card up a width family, rather than shrinking the font.

### Newer-save message

When a save on the device comes from a newer version, the game updates by itself without opening Start, with the loading bar's travelling segment showing while the newer version downloads. When it cannot download one, it shows one status card with the game's connect message and retries by itself.

- Assets: the existing `ui-settings-card` frame and the shared body [typography role](#typography-scale), with no new art or palette colours. The card holds the single centred line, with no title, actions or close X, over a backdrop that takes every tap. It keeps the ordinary card padding at the small width family.

### Loading bar

The loading bar is a 2px strip along the top of the game, with no border: the loading zone's primary fill on a `dslate` track, recoloured for each stage's zone. It shows only for loads the player waits for: boot (the first visit's install included), entering a zone and the [newer-save](#newer-save-message) update. A background update's install and other loads during play show nothing.

- Scale: the page's pre-script bar draws at 1 CSS px per frame pixel; the mounted bar stretches across the game's full width and its height scales by the view's fractional fit, as the world art and the HTML UI do, so its edges can fall between device pixels. Its size and edges are not snapped.
- Measured load (the first visit's install and boot's file load, as one value): the fill grows with the reported progress, holds full for 250ms, then fades out over 150ms before the bar shows anything else. When the startup checks begin, boot's file load skips its full hold and the travelling segment takes over. The track stays opaque. Reduced motion keeps the fade, which changes opacity only.
- Unknown load (the page's pre-script load, the startup checks, stage preparation and the newer-save update): a travelling segment a quarter of the track wide crosses it every 1.5s, stepping one whole frame pixel at a time. Reduced motion keeps the same travelling segment.
- Layers: boot and entering a zone show over the newer-save update, which shows only while neither runs. A finished measured load holds and fades before the other layer shows, unless boot or a zone load begins meanwhile.
- Idle: nothing shows.
- Under a modal: the bar stays painted over the canvas and inert, with its track and fills taking the same three `palette.darker` steps as the rest of the dimmed background, and keeps its state, full hold and travel.
- Failure: the published game-kit loading-failure presentation shows the required title, message and Retry. The centred Retry fits its width to the label, horizontal padding and border. At rest it uses a `dslate` face, `slate` highlight and `navy` lip with a `white` label (9.55:1).

## Map

The map presents the six V1 zone destinations on a cool pastel overview. `art/tools/map.ts` draws the frame, zone markers, theme icons and small regional illustrations. Names, availability, stage choices and route positions belong to game data; the illustrations describe themes, not playable layouts.

| Destination          | Grid centre (col,row) | Pixel centre | Icon and region suffix |
| -------------------- | --------------------- | ------------ | ---------------------- |
| Blue cityscape       | 10,7                  | 126,90       | blue-cityscape         |
| Industrial outskirts | 29,7                  | 354,90       | industrial             |
| Countryside          | 48,7                  | 582,90       | countryside            |
| Woodland             | 48,18                 | 582,222      | woodland               |
| Home city            | 29,18                 | 354,222      | home-city              |
| Apartment            | 10,18                 | 126,222      | apartment              |

- Frame: `map-paper`, a 32x32 nine-slice with margins 13 on each side, drawn at 0,0,720,360. Its face is lgrey with grey and slate inset rules. Text and meaningful marks are ink, dslate, navy or slate. Selection uses dslate, never lethal red.
- Regions: `map-region-<suffix>`, 120x60, tag `rest`, at cx-60,cy-36 behind paths and markers. The destination's muted primary dominates its building, field or tree silhouettes. The central opening leaves each marker clear. These illustrations remain visible for locked and unbuilt destinations.
- Route: one linear path follows the table's order, left to right across the top row, then right to left across the bottom row. There are no fork markers on the V1 route. Runtime paths use 4px solid dslate for open paths, 2px slate dashes (6 on, 4 off) for built paths still locked, and 2x2 slate dots every 6px for unbuilt paths. State is carried by the pattern as well as colour.
- Zone marker: `map-zone`, 35x35 centred on the node. `normal` is a cream disc with a dslate ring. `current` is a solid dslate disc. `visited` is navy with a cream tick badge. `locked` replaces the zone icon with a dslate padlock. `unbuilt` uses a broken slate ring and a question mark. Tags retain their existing order and frame indices.
- Zone icons: `map-icon-<suffix>`, 14x14, centred on normal, current and visited markers. Both tags use a muted primary backing with an ink landmark and a dslate outer edge. The visited marker's navy disc and tick carry completion. Locked and unbuilt markers show no icon. `map-icon-zone` is the generic icon for a destination without a themed one.
- Bird: `map-bird`, 26x22, tag `idle`, two frames at 400ms. He stands at the top edge of the current disc, top-left cx-13,cy-39. The current disc's solid fill identifies the location when the bird is hidden.
- Labels: names use 16px Chibi Sans Bold, ink, centred below the markers. The 212x16 lgrey knock-out begins at cx-106,cy+17 and leaves at least 16px between adjacent 228px-spaced centres. Each name is one HTML line centred in the knock-out. Availability is a screen-reader description, not drawn text; the marker and path show it.
- Footer: Back to title and Continue, whose styles, positions and default action [Sizing and spacing](controls.md#sizing-and-spacing) owns. A tap on an open zone marker selects that destination. A press on a locked or unbuilt marker is refused with the shared [disabled-control feedback](controls.md#button-roles-and-states): the marker and its name shake, and the name flashes red.

### Stage picker

Map Continue opens the selected zone's stage cards, with three full-size cards per page. Apartment has six floors across two pages; the other zones have three stages. Selection immediately starts an available stage; there is no extra confirmation action.

- Frame: an HTML card in the `ui-settings-card` frame at the large [width family](controls.md#modal-content-fitting), 688px wide in the 720x360 view, centred, with 16px padding and the 6px top-right close-face inset with its full 48px press target. A page holds as many stage faces as fit inside the padding, 16px apart: three at 688px. Its height fits the title, the stage faces and the optional pager. Centre the title across x360 in its 28px line box and place it by the shared title balance.
- Cards: three 208x162 faces, with 16px gaps. Each is a button whose face draws its frame under an actual 168x84 stage capture, a Stage number in 16px Chibi Sans Regular, right-aligned 20px in from the face's right edge in a 16px line box 6px below the face top, and its main name in 16px Chibi Sans Bold. The name wraps within the capture's width to at most two lines, its ink centred in its block. Keep image and label positions fixed across the cards: previews begin 26px below each face top and 20px in from its left; the 36px name block begins 114px below the face top, leaving 12px below it. Neighbouring faces' press areas meet midway across the gap. Derive the row position from the measured header and full press targets, retaining exactly 8px between the close target and stage-row targets. Neither the number nor the main label shrinks to fit.
- States: the latest available stage uses the primary dark-steel face with white name and Stage number; other available stages use secondary grey faces with ink names and Stage numbers. Available stages take the focus ring and use the standard press colours on their face, name and number. All available labels and numbers remain fully opaque, regardless of progress. A locked stage uses the shared disabled face, `ui-button`'s `disabled` tag (flat lgrey, no lip), with its name and Stage number in dslate at full opacity (5.83:1 on lgrey), and keeps its greyed screenshot. Its content sits 2px lower than on a raised face, half the missing lip, as disabled button labels centre. It never shows pressed and cannot activate. A refused activation animates the entire card, including its screenshot, with the shared 320ms disabled-control feedback. Normal motion uses 3px horizontal yoyo movement and red/original label alternation; reduced motion uses steady red labels without motion or flashing. Restore positions and colours after feedback; a cue already playing is not restarted. Retain the disabled palette, standard focus treatment, keyboard skipping and complete press targets.
- Pager: Previous, the page count and Next, centred as one group, with the buttons' press areas 8px below the faces' press areas. The two are text buttons as wide as the wider label needs, with the count in Regular body text between them. A pager button with no page to turn to takes the flat disabled face and refuses a press with the same feedback.
- Return: the close X, Escape, back and outside taps return to the map; P does not. Normal modal input isolation and keyboard focus apply.
- Images: `stage-preview-zone-N-stage-M`, N 1 through 6 and M 1 through 3 (M 1 through 6 for Apartment), are opaque 168x84 PNGs registered as manifest images. The card draws them at 168x84 base px with pixelated (nearest-neighbour) sampling. Capture the actual seeded stage at 720x360, then resize once with nearest-neighbour sampling. Preserve its full 2:1 view and actual captured stage area; do not replace scenery with a concept illustration. Apartment floor previews use frozen final-cap views with their framed depth windows and local wall materials. Optional-room doors outside the capture are not added to the thumbnail. Capture mode freezes the scene at time zero with explicit layout/motion seeds and camera coordinates, hides overlays and does not step physics or write progress.

### Stage and zone summaries

Stage-clear interstitials reuse the exact `STAGE_PREVIEWS[stage]` image displayed by that stage's selector card. Preserve its complete 2:1 scene and resize with nearest-neighbour sampling; do not capture the death or end position or generate another screenshot. A cleared stage shows one current-antagonist statement and the primary Continue action, without Skip, a close X or automatic dismissal. Fresh Continue activation or a guarded statement-line tap follows the existing continuation route. Turning back retains its summary route but shows no clear statement. Gameplay supplies the statement and values.

Use the centred preview-first full-page summary layout: an HTML dialog on the UI layer over a black view, named by the zone heading. In the 720x360 view, centre the zone heading, Stage and Progress on three separate rows above the preview. The zone uses `type-heading-compact`: uniform 17px Bold with 20px line height, `lgrey`, and visible ink beginning at y16. Stage and Progress keep the Regular body role; stage text is `cream` and Progress is `lgrey`. Each text row trims to its cap height and alphabetic baseline, and the margin above it adds the ink measured in the loaded font that the rows reach past those, so the zone, Stage and Progress rows sit 4px apart by measured ink, the preview's top 4px below Progress's ink and the first metrics' ink 4px below the preview. The selector image remains 240x120, centred horizontally with its left edge at x240; derive its top from the separate Progress row. Preserve its complete 2:1 scene with nearest-neighbour sampling. Below it, centre the 336px-wide statistics group at x192..528. At unit scale, the two 155px columns flank a 26px divider band. Its 2px vertical `slate` (`#5a6988`) stroke, which holds 3.8:1 against the black view, has a shared Game Kit layout reservation of 12 logical px on each side. Labels align to the left edges of their column boxes and values to the right edges. Three metric rows use a 20px pitch. Metric labels are `lgrey` and values `white`. Keep both columns unboxed and omit section headings and top rules.

The left column shows `Last time`, `Best time` and `Attempts`; the right shows `Stage total`, `Zone total` and `Run total`, using the same timing meanings as retry. Centre the clear statement below the metrics as one unboxed line, trimmed to its cap height and baseline: the speaker name and colon in its supplied colour, an 8px gap and the statement in `cream`, without a portrait or dialogue panel. Place its measured ink 8px below the last metrics' measured ink and retain at least 8px before the footer press target begins at y284. Preserve the shared 16px page inset. Centre the sole Continue action horizontally with its 48px face at y296, using its label and standard horizontal padding to determine width. Omit the Whole run row, death and completed-stage counts and redundant zone stage-count line; the saved ledger and counters remain unchanged. Death/retry retains its separate compact modal.

Stage, Zone and Run totals accumulate until a confirmed Restart. The rulebook and runtime data own metric meanings and timing.

## Animation

- Motion is in whole pixels. Tag names are the animation names. New tags go after existing ones so frame indices hold.
- Squash and stretch are per-frame tables of height, squash, stretch and shadow size. Volume stays roughly constant during normal locomotion; the death squat deliberately deflates it. The contact frame's shadow is the largest. Effects have a clear peak frame.
- Short reactions run 60 to 80ms per frame.

### Failure poses

The bird's 48x42 `death` tag is appended after `land`, leaving all earlier frames and tags unchanged. Relative frame 0 is the small recoil with visible feet, frame 1 a pronounced falling tilt with visible tucked soles, frame 2 a brief stronger impact squash and frame 3 a full, round seated rest. The last two poses hide the feet completely. The seated body is 34x21 with a nearly full-height head, a short flat belly centre and rounded contact ends resting at the frame bottom; it springs slightly up from the 38x16 impact pose rather than holding a flattened body. `death` plays once and holds its last frame. Its authored durations are 100, 120, 80 and 400ms; these are art playback defaults, not gameplay state durations. Runtime holds frame 1 until support is reached, shows frame 2 on impact, then frame 3 through a small bounce and the seated rest. The retry card opens when he lands from the bounce, with that seated pose held underneath it. Keep the body-centre and frame-bottom anchor fixed across the poses; world movement belongs to the runtime. Existing `jump` and `land` do not supply the seated terminal pose.

### Enemy contact silhouettes

The six antagonist body sprites declare `contact: "silhouette"` in the manifest. Their drawn opaque pixels, including coloured outlines, define body contact; transparent space does not. Portraits, projectiles, traps and separate effects such as `bear-growl-wave` are excluded. Existing hit boxes retain their physical reach role; body contact uses the full rendered frame as its broad phase.

Run `node art/tools/contactSilhouettes.ts build` after changing body exports or contact registration. Each opted-in actor build also refreshes this shared export. `public/art/contact-silhouettes.json`, registered as the `contact-silhouettes` data key, contains version 1 and a `sprites` object keyed by art key. Each sprite contains `width`, `height` and `frames`; each exact sheet frame name maps to sorted `[y, left, rightExclusive]` runs in untrimmed frame coordinates. Adjacent occupied pixels merge into one run; an empty frame has an empty array. Alpha greater than zero is occupied, and partial alpha fails export. No animation tags or timings are duplicated.

The runtime caches these runs and applies the sprite's current frame, facing, anchor and scale. This export changes no artwork, layout, motion or animation metadata.

### Enemy attack warning

For all six antagonists, during an attack sequence's tell, draw a temporary outline around the current animated frame's alpha silhouette, accounting for facing, origin and scale. A 1px muted red `warning-red` (`#d45253`) band directly adjoins the opaque sprite pixels, with a 1px outer `ink` (`#181425`) border. Both remain fully opaque, adding 2px outside the sprite silhouette. Draw only in exterior transparency, leaving body pixels and enclosed transparent holes unchanged. Keep the cue on the world plane behind the actor, following both grounded and airborne poses. The outline warns of an upcoming attack; it is not a contact boundary, damage indicator or permanent enemy outline. A pursuit or idle-recovery takeoff shows its preparation pose without the outline. Keep the outline steady, including in reduced motion, without strobing or pulsing. Reuse the tell's pose without changing body pixels, contact masks, animation metadata or raster assets; gameplay owns tell durations.

### Enemy anticipation movement

The six registered antagonists append `anticipate-lift`: load 120ms, lift 160ms and return-brace 200ms. This 480ms tag plays once and holds its final prepared pose until the existing gameplay tell ends. Archie, Fert and Kiwi use a small in-frame visual hop; Bini stays grounded through four-paw shoulder compression; Trixi raises a wing with her feet planted; Pebble lifts his wings and returns to the established airborne tuck. World positions, path origins, frame sizes, anchors and physical movement remain unchanged. The new exact alpha silhouettes join the contact export; no contact is clipped to the reach box. Existing frames, tag indices and timings stay unchanged.

### Enemy frustration

Each antagonist has a looping `frustration` tag for a shared stage-enemy reaction. No current behaviour plays it. The cycle has four 120ms frames, lasting 480ms before repeating. Its head, paw, wing or ear gesture clearly differs from standing rest and preparation, while retaining the animal's cute silhouette. No world movement, text, effect outline or new story is baked into the reaction.

The new frames follow every existing tag without changing their global frame indices, pixels or timings. Frame sizes, bottom-centre anchors, fixed reach boxes and mirrored bounds remain unchanged. `once` remains empty, so the runtime may keep playing the loop while the route is blocked. Gameplay owns the state duration, target loss and recovery transition; its state name may differ from the animation tag. Contact remains lethal throughout the reaction. Existing dialogue portraits and the original story ferret are unchanged.

### Cycles

| Cycle           | Frames | Timing       | Motion                                                                                     |
| --------------- | ------ | ------------ | ------------------------------------------------------------------------------------------ |
| Idle, character | 2      | 400ms        | Breathing: the body 1px higher on frame 2, feet planted                                    |
| Idle, prop      | 3 to 4 | 2 to 5s loop | Holds the rest pose most of the loop, then steps away and back over 2s or less             |
| Walk, four legs | 4      | 100 to 160ms | Diagonal pairs swap, the body bobs on passing frames, ears lag 1px                         |
| Walk, two legs  | 4      | 100 to 160ms | One foot lifted, passing (both feet down, body 1px higher), the other foot lifted, passing |

- Frame 0 of every idle is the rest pose, and every sprite that stands or waits loops one.
- A prop's idle changes colour in 2px clusters, never as a hard blink, and never brighter than the rest pose.

### Character states

A placed thing combines an archetype (its behaviour), a character configuration (its canonical animations, hit box, dialogue and quip pools and quirks) and an instance (one placement). Its resolved skin supplies compatible artwork. A character's data names the tag that plays for each state, so every character sprite lists its tags by state (idle, move, react, talk, quirk) in its script header comment and in the table below. A state with no tag of its own says "none" or names the tag it falls back to. A state with more than one tag names each.

| Character | idle   | move                                         | react                        | talk                       | quirk    |
| --------- | ------ | -------------------------------------------- | ---------------------------- | -------------------------- | -------- |
| bird      | `idle` | `walk`; in the air `jump`, `flutter`, `land` | none, falls back to `land`   | none, falls back to `idle` | none     |
| ferret    | `idle` | none, falls back to `idle`                   | none, falls back to `scheme` | `talk`                     | `scheme` |
| pigeon    | `idle` | `fly`                                        | `flee`, then `fly`           | none, falls back to `idle` | none     |
| dog-pug   | `idle` | `walk`                                       | `perk`                       | `talk`                     | none     |

### Reduced motion

- Every loop shows frame 0, and effects hold their peak frame.

## Effects and lighting

### Lights

- Lights are runtime data, not baked pixels. The game has no light system yet; when one is added, each light is an ellipse, band (rect) or cone, with a width and height at full size, a palette colour, and 1 to 3 hard concentric rings, outermost first, each brighter.
- The game draws lights additively, over the ground and under the sprites. Hard rings keep it pixel art, and because they add rather than cover, the ground's texture shows through.
- Lights read on dark ground. On mid or pale ground they read as stains: use softer rings, or none by day.
- Glow is amber, never cream or gold, which go grey or khaki.
- Tune strength by rebaking several levels on the same paused frame and comparing them side by side.
- A sprite attaches its lights by offsets from its feet, mirrored on the other side, limited per zone, optionally pulsing with its idle. A cone shines from a lit bulb pixel drawn on the sprite (a white core with a cream ring).
- Cull a light by its own rect, never its emitter's.
- Space repeated lamps in an even rhythm, not randomly.

### Hit effects

- An impact frame is an eight-point star in the event's colour with a white core.
- Edge flashes pair a light ink with a dark fringe on the inward edge, so they hold 3:1 on light and dark grounds.

### Boss removal

`art/tools/bossRemoval.ts` draws `boss-removal`, the puff that replaces a boss leaving the stage: 64x64, one `puff` tag of five 100ms frames that plays once. The game places its frame centre on the boss frame's centre, hides the boss at frame 0 and removes the puff after the last frame. Frame 0 covers every boss frame in both facings; later frames break into four small clouds that drift outward and shrink to sparse specks. One symmetric sheet serves every boss and facing, with no flip, hit box or contact. It uses hazard `red` with `dred` crescents, `cream` highlights and an `ink` rim, never gold or orange, so it does not read as a pickup.

## Hazards

Hazard contact causes death; Try again returns to the stage checkpoint. Contact with a hazard whose data sets `contactCue: "red-hazard"` also shakes the world while Chibi enters the death sequence; contact with a boss's body or `pigeon-poop` does not. The render-only camera effect lasts 280ms with up to 5px diagonal offset, 5px overscan and a fixed HUD; elapsed time comes from the render loop, not physics. Restore the camera on completion, restart or shutdown. Reduced motion uses a static border cue without shaking. Retain Chibi’s 1px border keyline and 0.12 tint alpha. Actor motion does not itself trigger this effect. `art/tools/obstacles.ts` draws the shared red contact tiles, `art/tools/floor1.ts` the cellar hatch and pit tiles and `art/tools/park.ts` the pond and thorn tiles; their header comments give every frame and tile.

- Every hazard sprite has an ink outline, so it holds 3:1 on every street ground, and is drawn at outdoor scale beside the bird.
- Steel (the hatch and its leaves) uses the slate ramp (slate, dslate, navy), not grey: the leaves are slate because dslate does not separate from the dark facades in greyscale.

| Hazard       | Kind                                                          | Size                        | Collision                                      | Tags and timing |
| ------------ | ------------------------------------------------------------- | --------------------------- | ---------------------------------------------- | --------------- |
| Cellar hatch | tiles in `tiles-street`: `hatch-left`, `pit-*`, `hatch-right` | any width; leaves 2 rows up | edges solid; `pit-*` none, Chibi falls through | none            |

- Cellar hatch: on the sidewalk row `hatch-left`, one `pit-opening` per opening tile, `hatch-right`; `pit-opening` down every row below the opening; `pit-leaf-left-top` over `pit-leaf-left` above `hatch-left`, and the right leaf above `hatch-right`. It reads as a hole from several tiles away: two steel leaves standing up over a dark gap in the sidewalk line.

## Animal placement

Every non-player animal in the main stage or foreground is an enemy. Read an enemy from its silhouette, movement and stronger colour against the muted environment, without a red contact rectangle or red silhouette outline. Natural coloured sprite outlines remain part of the house style. The shared red bands still identify dangerous terrain surfaces.

Friendly animals appear only as muted background flavour, never in the foreground, or inside rooms reached through doors for shops, quests and conversations. Background animals stay below play in contrast, saturation and detail; their placement never suggests a usable platform or foreground interaction. The only background animals in the current scenery are the Woodland [deer and swallow](#woodland-species-and-background-fauna). Stage enemies use their dedicated antagonist artwork; room casts are retained.

## Street cast

The character catalogue drawn by `art/tools/cast.ts` has no current world placements. Its header comment gives every frame. The room helper's dialogue uses the `dog-pug` sprite as its portrait. These assets have no separate portraits or hit boxes; they are not foreground friendly animals or pickups. Their existing brighter palettes must be muted before any future background flavour placement. Each faces right (mirrored for left) at outdoor scale beside the bird, with its feet on the frame's bottom rows and its body centre on the frame's centre line, so mirroring it does not move it. Outlines are coloured: two ramp steps darker, stepped further down until they hold 3:1 on the sidewalk.

| Key     | Character                                             | Frame | Tags and timing                                                                               |
| ------- | ----------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------- |
| pigeon  | a small pigeon at true street scale, placed in groups | 22x22 | `idle` 600, 140, 140, 140ms (stand, peck, stand, peck); `flee` 2 x 80ms, once; `fly` 2 x 90ms |
| dog-pug | a fawn pug with a black mask and a sky-blue collar    | 44x32 | `idle` 2 x 400ms; `walk` 4 x 120ms; `perk` 2 x 80ms, once; `talk` 2 x 150ms                   |

- The pigeon flees in two steps: `flee` plays once (crouch, leap) and the game then loops `fly` while it moves the pigeon up and away. It reads at 1x by its grey body, lgrey rim light, bold green-and-mauve neck sheen and pink feet.

## Dog antagonist

The sprite and portrait integrate with the dog encounter and its frozen introduction. The runtime selects the movement-state animation without drawing a red contact outline. The pug remains a separate retained asset, with no current world placement.

`dog-antagonist` represents Archie, modelled on the Australian Shepherd in Archie: brown and white patches, a white blaze, muzzle, ruff and paws, high folded rose ears, a compact white-tipped bobtail and a red bandana. The right-facing 60x40 sprite has the visible sky-blue eye; the 48x48 portrait also shows the amber iris. Frustration compresses before takeoff, lifts the sprite 3px and then 5px within its unchanged canvas, and returns to a planted stomp; its runtime position and reach box do not move with the drawn hop.

The reach box is fixed across all poses: x 2, y 2, width 56, height 38, in frame pixels. It is movement and reach data and is never drawn; the [contact silhouette](#enemy-contact-silhouettes) defines lethal contact. The sprite has no baked red danger line. All drawn body parts remain inside the reach box, which does not shrink when the dog crouches or rests. Contact is always lethal; a crouch or rest is a movement cue, never a safe state.

| State  | Tag      | Art cycle               | Pose                                     |
| ------ | -------- | ----------------------- | ---------------------------------------- |
| Crouch | `crouch` | one frame, 400ms        | body low and legs tucked before the rush |
| Idle   | `idle`   | two frames, 400ms each  | breathing with feet planted              |
| Patrol | `walk`   | four frames, 120ms each | alternating legs and a small passing bob |
| Rest   | `rest`   | two frames, 400ms each  | settled body after the rush              |
| Rush   | `rush`   | two frames, 80ms each   | stretched body and reaching legs         |

These animation tags are available as loops. The runtime selects a tag for each active gameplay state. Gameplay data owns the duration and transition of patrol, crouch, committed rush and rest; art cycle durations do not set encounter timing. The five-column by four-row placement (60x48) bottom-anchors the 60x40 frame, putting the reach box ten pixels below the placement's top and ending at its bottom.

`portrait-dog` is Archie's 48x48 right-facing portrait, with the matching brown-and-white coat, folded ears, white blaze, red bandana and sky/amber eyes. It retains its ink outline and transparent ground, cut off at the bottom. Its `neutral` tag remains one frame at 1000ms.

This sprite also uses the [shared enemy frustration cycle](#enemy-frustration).

The looping `pounce` tag appends four 100ms frames after frustration: crouched takeoff, two extended airborne poses and compressed landing. Existing frames, timings, canvas, anchor and reach box remain unchanged. Gameplay controls the actual arc and phase; the artwork supplies silhouettes inside the fixed frame. The leaping pounce supplements Archie's ground charge, and contact remains lethal throughout.

## Environment aesthetic

Every environment theme (a zone's street, a chunk theme's park) follows these rules. The park theme (`art/tools/park.ts`) is the reference; its values are given after each rule.

- One sky hue and a limited, tonal palette built around it. Every background layer is a step or two along that hue's ramp, and saturated colour is kept for the few things that matter. Park: a skin1 (`#e8b796`) sky, stepping to tan (`#e4a672`) from y 200 behind play.
- Background layers read as atmosphere: the far city, the distant trees and the tall treetops sit close to the sky's value and saturation, low in contrast, and step down in value only slightly as they come nearer. Park: the city and the treetops' base skin2 (`#c28569`, 1.46:1 against the tan sky), shaded brown (`#b86f50`), lit tan; no windows in the far city.
- Walkable tops are the brightest edges in the scene: a 2px light lip under a 1px dark edge. Against darker scenery the lip holds at least 2:1 in greyscale; against pale sky the dark edge carries separation. Cream (`#ead4aa`) is the default lip; use white where cream falls short. Park: cream on grass, paths, benches and branches (2.12:1 against skin2); white on the stone stairs and the bandstand roof, which stand against the tan treetops (2.10:1, where cream would be 1.45:1); dark edges dark green, dark brown or plum.
- Ground is a bright top band two or three rows deep over a soft, low-contrast fill, never a busy or dark mass. Clusters in the fill are 2px and sparse (about one tile in five), and an exposed side shows a narrow band of a darker step. Park: a grass top (dark-green edge, cream lip, green body) over a green turf row with 2px dark-green roots, then brown soil with dark-brown 2px pebbles; a 3px dark-brown band and a plum edge on an exposed side.
- Tree crowns are lobed and cel-shaded, never round blobs: a mass of overlapping lobes in the shade colour, the base colour over it a little up and left, then a few small lit lobes on the top-left only, so the edge is broken and no colour sits as a round blob inside another (a round orange or gold blob reads as a coin). Park: near crowns rust over dark brown with ochre lit lobes; background crowns skin2 over brown, unlit.
- Steps are soft: a step of 1 or 2 rows is a tap's walk-up, drawn as a rounded grass lip with a stone stair tread on about every other step; a taller terrace face is turf over soil, any height. Collision is the full tile, and there are no slopes. Park: steps 2 columns deep and 2 rows high; terrace faces run `soil-left` or `soil-right` down under the turf.
- Saturation is spent where it matters: the walkable lips, the hazards, the accents that guide the eye (an awning, a lit door, a crown in the foreground). Props and backdrops otherwise stay within the palette's tones.
- Hazard surfaces use the same flat red contact band in every zone, never spikes, a safe light lip or a pickup shape. The park's pond and thorn hazard tiles in `tiles-park` keep their own drawings; other contact-edge obstacles use the shared strips.
- Zone 1, the street, is the cool counterpart: a pale steel morning. Its sky is flat lgrey (`#c0cbdc`); separate window-free city silhouettes use grey (`#8b9bb4`) and slate (`#5a6988`); buildings and shopfronts are slate, dslate and grey with quiet dslate windows; the sidewalk is a white-lipped pale concrete band (lgrey slabs) over a slate face; every ledge pairs a navy edge with a white lip: white holds 2.82:1 against grey and 5.51:1 against slate; navy holds 8.48:1 against the pale sky; the warm accents are the ochre-and-cream awnings, the cream sign icons and the amber door handle. `floor1.ts` draws the pieces with warm ramp names and recolours them through its `COOL_*` maps.
- Repeating backdrops tile at widths that divide 720, so seams never show.
- Every scene is checked in greyscale: each walkable top separates from what is behind it, the ground band reads over its fill, and the background stays behind play.

## Modular platforming tiles

`art/tools/obstacles.ts` builds `tiles-platforming`: 26 tiles, each 12x12, packed into a 96x48 PNG with eight columns. Solid blue blocks and one-way ledges assemble independently of scenery. A stage can choose the terrain look `platform`; individual characters can choose this tileset while their area uses a different theme.

- `crumbling-ledge-left`, `crumbling-ledge-middle`, `crumbling-ledge-right` and `crumbling-ledge-warn-left`, `crumbling-ledge-warn-middle`, `crumbling-ledge-warn-right`: crumbling ledges with exactly the one-way ledge cells and opaque mask. The intact tiles keep the white lip and add only a faint lip notch and a short dslate body seam, so they still read as safe ledges and differ only on close inspection. The warning tiles carry bold, branched navy cracks with grey tips through the lip and body, readable against pale skies and dark facades. Marks stay clear of the outer columns, so any width repeats seamlessly. `crumbling-ledge` and `crumbling-ledge-warn` alias the middle tiles.
- `one-way-ledge-left`, `one-way-ledge-middle`, `one-way-ledge-right`: thin safe ledges, transparent underneath. Only falling onto the top lands on them.
- `platform-bottom`, `platform-bottom-left`, `platform-bottom-right`: solid underside and lower corners for floating blocks and ceilings.
- `platform-slab`, `platform-slab-left`, `platform-slab-right`: a one-row solid block, the safe top over the underside's closing band.
- `platform-face`, `platform-face-left`, `platform-face-right`: solid fill and exposed cliff or wall edges, repeated to any height.
- `platform-top`, `platform-top-joint`, `platform-top-left`, `platform-top-right`: solid safe tops, repeated to any width.

### Shared red contact edges

For a dangerous top, use a plain solid face under the hazard instead of a safe white-lipped top. The six zones share continuous four-pixel solid bright-red panels (`#e43b44`) on dangerous surfaces and edges, with no ink pixel inside the contact band and no spikes. The approved white `pigeon-poop` exception remains white. Park hazards, projectiles and actor costumes keep their own drawings. These tiles are hazards with no solid collision; place them in the cell immediately outside the supporting solid, which retains its ordinary collision. Repeat horizontally for floors and ceilings, vertically for walls. The orientation names describe the face of the supporting solid, not the edge of the hazard's own cell.

| Tile            | Placement relative to solid | Hit box within its 12x12 cell (x, y, width, height) |
| --------------- | --------------------------- | --------------------------------------------------- |
| `hazard-bottom` | below                       | 0, 0, 12, 4                                         |
| `hazard-left`   | left                        | 8, 0, 4, 12                                         |
| `hazard-right`  | right                       | 0, 0, 4, 12                                         |
| `hazard-top`    | above                       | 0, 8, 12, 4                                         |

Red strips never carry the bright safe lip. Gameplay chooses the placement and clearance, including dangerous ceilings over short-jump routes and dangerous sides beside landings.

## Zone 1: parcel depot and New York street

The first Blue cityscape stage has fixed start and finish sections with a seeded street middle. Its opening preserves the opened parcel, depot movement lessons and first dog introduction; the middle assembles reusable street chunks in randomized order. It is four screens tall: the sidewalk runs along the bottom and the buildings support climbs into the upper screens. `art/tools/depot.ts` draws the depot modules and `art/tools/floor1.ts` the street pieces. Their header comments specify each reusable asset; gameplay data defines their arrangement.

- Depot: blue-grey ribbed wall modules, roller loading bays and cream parcel icons, with warm cardboard reserved for the opened parcel. No labels are baked into the art. The three modules are static backdrops with no collision, animation or interaction; gameplay places solid surfaces separately. All stay on the play plane, with parallax factors 1,1.
- Outdoor scale: the street is drawn as if zoomed out 4x while the bird and the 12px tiles keep their size. A storey is 180px and an ordinary room door is 84px, twice Chibi's 42px frame height.
- The street pieces share a 720px (60-tile) drawing frame: the sidewalk's top is y 600 (row 50), with sidewalk and road filling rows 50 to 59 below it so the camera can hold his feet two thirds down the screen. The ground storey runs from y 420 to the sidewalk, and storeys stack every 180px above: a two-storey roof is at y 240 (row 20) and a three-storey roof at y 60 (row 5), the tallest that fits. Every street piece's bottom y below is in that frame.
- Street tiles (`tiles-street`): a pale concrete sidewalk (tops alternating with a 2px joint every 24px, ends, a slate face, `sidewalk-bottom-left`, `sidewalk-bottom` and `sidewalk-bottom-right` closing the face underneath, and `sidewalk-slab-left`, `sidewalk-slab` and `sidewalk-slab-right` for a one-row block), a pale stone kerb where it meets a cross street, the road one tile lower, an ochre-and-cream one-way shop awning, a dark-brown one-way canopy with a white lip, a 2-tile planter with a hedge top, the cellar hatch and its pit, and the ordinary room door as a 5x7 piece (60x84): a muted blue glazed leaf enclosed by complete grey jambs, with a small amber handle. `art/tools/roomDoors.ts` supplies the shared geometry. Existing non-door tile indices stay fixed; the added door cells follow the existing tiles.
- Crosswalk tiles, appended so every earlier index holds: `crosswalk-walk-*`, `crosswalk-warning-*` and `crosswalk-traffic-*`, each with left, middle and right tiles at any width. They skin the crosswalk timed hazard in the row above the road top, its ends meeting the kerbs, and are never placed as terrain. Walk is a dslate band with 6px lgrey zebra bars; warning adds a 4px amber border on the strip's outer edges, as the procedural timed hazard draws it; traffic is the whole cell in bright red (`#e43b44`) with no ink or lip. None carries a safe lip.
- `crosswalk-signal`: a 12x84 sprite, bottom-centre on a 1x7 footprint standing on the near kerb, with no collision. An ink-outlined dslate head on a slate pole shows a hand lens over a walker lens; an unlit glyph is navy on ink. Tags, all looping: `walk` (1 frame, the white walker lit), `warning` (2 x 250ms, the amber hand lit then dark) and `stop` (1 frame, the amber hand steady). The game sets its tag from the crosswalk's phase.
- Climbing backdrops: rooflines and fire-escape railings are reusable facade pieces. Standable ledges and solid faces come from modular tiles, placed independently of the scenery. Platforming layouts use ledges and cliffs.
- Backdrops are modular: a sky and a far skyline of faded downtown skyscrapers in two layers that rise above the near roofs, one repeating facade per building type (one-storey and brownstone), one storefront per shop, and a walk signal placed singly.
- Signs are icons, never text: a cup and a noodle bowl.

| Backdrop              | Size    | Bottom y | Repeat |
| --------------------- | ------- | -------- | ------ |
| street-sky            | 48x600  | 600      | x      |
| facade-one-storey     | 48x192  | 600      | x      |
| facade-brownstone     | 48x312  | 600      | x      |
| roofline-brownstone   | 48x48   | 108      | x      |
| fire-escape-railing   | 48x24   | 432      | x      |
| storefront-cafe       | 84x120  | 600      | none   |
| storefront-noodle-bar | 120x120 | 600      | none   |
| walk-signal           | 12x82   | 600      | none   |

### Depot modules

| Key               | Size    | Bottom y | Repeat | Placement                                                       |
| ----------------- | ------- | -------- | ------ | --------------------------------------------------------------- |
| depot-loading-bay | 120x120 | 600      | none   | Ten columns by ten rows, top at row 40 on a row-50 floor        |
| depot-wall        | 48x180  | 600      | x      | Four columns by fifteen rows, top at row 35 on a row-50 floor   |
| parcel-open       | 72x36   | 600      | none   | Six columns by three rows, top at row 47; drawn behind the bird |

The opened parcel is scenery, without the bright safe ledge lip or a red danger strip. It marks the starting location without blocking movement. The depot wall can repeat to any run width; loading bays and parcels are independently placed pieces. No panorama or scene-specific bird drawing is exported.

The separate atmosphere layers `street-city-far` and `street-city-mid` are each 720x600, bottom-left anchored at y 600 and repeating in x. Place them with the flat `street-sky`, back to front in that order. Physical facades, doors and attached ledges remain on the play plane.

### City boundary

City boundary is Blue cityscape, Zone 1 Stage 3. It reuses the street's art apart from its middle atmosphere layer. Near facades only at the start reveal broad views of the hazy city, distinguishing the city edge from the dense shop street without introducing another zone palette.

- Atmosphere: `street-sky`, `street-city-far` and `street-boundary-mid` (in the `mid-background` binding) keep the street's parallax setup and the destination's `zone-blue` identity.
- Near scenery: one `facade-one-storey` run spans the start section and the finish stays open. `fire-escape-railing` has no current placement; on a ledge, it shares the ledge's gameplay plane and local floor alignment. No ladder art is required.
- Play surfaces: `tiles-street` supplies the sidewalk ground, raised steps and safe ledges. Red contact-edge art stays distinct from safe white lips. Gameplay data owns the randomized layout, hazards and encounter placement.
- Room: the street-door piece supplies the start room's entrance. The stage adds no story props, characters or palette colours.

## Apartment appearance pack

`art/tools/apartment.ts`, `art/tools/apartmentProps.ts` and `art/tools/apartmentWayfinding.ts` provide reusable building blocks for the six Apartment floors: Lobby, Restaurant, Pool, Spa, Residential floors and Penthouse. The canonical dusty-rose `zone-red` ties together the entrance, restaurant, pool, spa, residential sections and exterior fire escapes. Wood, sage and muted blue are secondary accents. Saturated hazard red retains its separate meaning.

The artwork separates geometry from appearance. `tiles-apartment` contains 78 cells of 12x12 in eight columns, exported as a 96x120 sheet. Its six families are `apartment-wood`, `apartment-tile`, `apartment-plaster`, `apartment-stone`, `apartment-brick` and `apartment-metal`. Each supplies the common `top`, `top-left`, `top-right`, `top-joint`, `face`, `face-left` and `face-right` suffixes. Every family also supplies `bottom-left`, `bottom` and `bottom-right`, appended after all the families' other tiles: the face closed by a 2px navy band along its bottom, as the side tiles close their open side, for the underside of a raised or floating block. After those come `slab-left`, `slab` and `slab-right`: a one-row block closed top and bottom, the top's edge and lip over the bottom's closing band. Data can mix these families across short floor sections while using the existing ground, raised, wall and ceiling structures. Standable tops retain the dark edge and white lip. Shared ledges, movers and red contact bands keep their existing geometry and skins.

| Section     | Wall or facade                                                           | Material cues    | Decorative cues                                      |
| ----------- | ------------------------------------------------------------------------ | ---------------- | ---------------------------------------------------- |
| Exterior    | apartment-facade                                                         | Brick and metal  | Existing fire-escape railing                         |
| Lobby       | apartment-wall-lobby                                                     | Wood and plaster | Sofa                                                 |
| Penthouse   | apartment-wall-penthouse in the opening, then apartment-wall-residential | Stone and wood   | Tall skyline windows, panelled pale plaster and sofa |
| Pool        | apartment-wall-pool                                                      | Tile and stone   | Water panel                                          |
| Residential | apartment-wall-residential                                               | Wood and plaster | Shelf                                                |
| Restaurant  | apartment-wall-restaurant                                                | Wood and tile    | Counter                                              |
| Spa         | apartment-wall-spa                                                       | Tile and plaster | Folding screen                                       |

Each floor is its own stage and repeats its short wall piece across the stage; only Penthouse changes walls, after its opening. Leave exterior sections open to the sky, far city and middle-distance silhouettes. Whole-stage atmosphere may repeat with sky factors 0,0; far factors 0.15,0.05; middle factors 0.4,0.15. Wall panels, facades, props, doors and stairwell markers stay on the gameplay plane at factors 1,1 and align through placement data to their local floor. All new backdrop metadata uses a bottom-left anchor and default bottom y 720; this default does not prescribe world placement.

`apartment-wall-penthouse` is the lighter, upscale opening wall: one wood-framed 36x100 window per 96px repeat, its 32x96 glass split by a mullion and transom over a calm sky and stepped tower silhouettes in the near blue steps, between raised panels of pale plaster, under a warm crown moulding and over a wood skirting. The plaster and the glass sky keep their source-colour residuals at the near rank, so the wall stays behind play like the other apartment walls.

| Backdrop                   | Size    | Repeat | Plane                |
| -------------------------- | ------- | ------ | -------------------- |
| apartment-exterior-mid     | 720x720 | x      | Middle distance      |
| apartment-facade           | 48x180  | x      | Gameplay, decorative |
| apartment-far              | 720x720 | x      | Far distance         |
| apartment-sky              | 48x720  | x      | Fixed sky            |
| apartment-wall-lobby       | 48x144  | x      | Gameplay, decorative |
| apartment-wall-penthouse   | 96x144  | x      | Gameplay, decorative |
| apartment-wall-pool        | 48x144  | x      | Gameplay, decorative |
| apartment-wall-residential | 48x144  | x      | Gameplay, decorative |
| apartment-wall-restaurant  | 48x144  | x      | Gameplay, decorative |
| apartment-wall-spa         | 48x144  | x      | Gameplay, decorative |

| Prop                         | Size  | Repeat |
| ---------------------------- | ----- | ------ |
| apartment-lobby-sofa         | 96x48 | none   |
| apartment-pool-water         | 96x24 | x      |
| apartment-residential-shelf  | 72x96 | none   |
| apartment-restaurant-counter | 96x48 | none   |
| apartment-room-door          | 60x84 | none   |
| apartment-spa-screen         | 72x96 | none   |
| apartment-stairwell          | 48x72 | none   |
| apartment-stairwell-door     | 48x72 | none   |
| apartment-stairwell-down     | 48x72 | none   |

The marked stairwells retain their 48x72 canvases. Their ascending or descending silhouettes and white directional arrows on dark signs identify the reversible main route. `apartment-stairwell` is the up marker; `apartment-stairwell-down` is the down marker. `apartment-stairwell-door` is a separate closed warm-panelled 48x72 skin for stair scenery. The optional room door is 60x84, with a 48px-wide leaf matching Chibi's frame width, sharing the street entrance's complete grey jambs and small amber handle around muted peach panels, without an up arrow. Ordinary room doors align their bottom to the local floor, retain Use interaction and have no collision. These images contain no input prompt or text; the runtime owns their interaction. The approved stair trigger activates when walked into. It is distinct from an optional room entrance.

Props are decorative, with no collision, continuous white safe lip or hazard band. Place actual platforms independently using the common structures. Pool water does not imply lethal contact; only an explicitly marked red hazard does. Room scenery contains no foreground friendly animals, people or new story details. The existing ferret story sprite and portrait remain available; his obstacle skin does not decide the friendship's outcome.

The swinging chandelier uses three brass sprites: a tan face, brown and dbrown shade, cream glass and white candles. They carry no yellow, gold, orange, hazard red or round blob that reads as a coin.

- `apartment-chandelier`: 72x24, bottom-centre on a 6x2 footprint, tag `idle` (2 x 300ms). Rows 0 to 2 are the standable rim top, a navy edge over a 2px white lip across the full width, with nothing above row 0. Below, the tan and brown rim with a dbrown edge, five dbrown-framed cream glass candle cups, an elongated cream drop under each cup and four short drops between them. The second frame moves only cream and white pixels inside the cups.
- `apartment-chandelier-chain`: 6x6, tag `idle`. A dbrown link, tan lit top-left and brown in shade, around a clear 2x2 eye. Placed unrotated from the mount centre to the rim's top centre.
- `apartment-chandelier-mount`: 24x12, bottom-centre on a 2x1 footprint, tag `idle`. A ceiling rose: a dbrown plate, a stepped tan and brown dome and a dbrown pivot boss on the sprite centre, 12,6, over a hook ring.

### Ferret obstacle skin

`art/tools/ferretAntagonist.ts` draws `ferret-antagonist`, a compact encounter skin for the familiar patrol and charge pattern. It retains the champagne coat, small wedge head, plum stovepipe hat, red band and bow tie, and warm brown legs and tail. The original 64x80 story sprite and dialogue portrait remain unchanged. Costume accents do not replace the shared red terrain hazard markings, and the enemy has no red outline.

The frame is 48x48, bottom-centre anchor 24,48, with constant reach box x 2, y 2, width 44, height 46. All visible poses fit this box, including mirrored versions. Every state remains lethal; this is a regular obstacle using the existing generic behaviour graph. Gameplay owns movement, warning and recovery durations.

The looping `throw` tag appends after existing frames. Its release paw is at local offset 39,26 in the right-facing frame. `art/tools/ferretParcel.ts` draws `ferret-parcel`: 24x24 canvas with a 16x16 parcel at x 4, y 8, bottom-centre anchor 12,24 and visible-shape hit box 4,8,16,16, one 400ms looping `idle` frame. An ink one-pixel edge surrounds a two-pixel red danger band and warm cardboard with cream tape. The runtime owns the thrown arc, spawn timing and lifetime; no travel or new collision behaviour is baked into the art.

| Tag    | Art cycle               | Pose                       |
| ------ | ----------------------- | -------------------------- |
| crouch | Two frames, 140ms each  | Preparation for the charge |
| idle   | Two frames, 400ms each  | Quiet standing             |
| rest   | Two frames, 400ms each  | Recovery pause             |
| rush   | Four frames, 80ms each  | Committed charge           |
| throw  | Four frames, 100ms each | Parcel wind-up and release |
| walk   | Four frames, 120ms each | Patrol steps               |

The earlier motion tags loop. These are art playback defaults, not gameplay state durations. There is no boss-specific visual system or new ending artwork.

This sprite also uses the [shared enemy frustration cycle](#enemy-frustration).

## Countryside material pack

Farmland, Country lanes and River crossing use the countryside destination's muted straw primary, `zone-yellow`. `art/tools/countryside.ts` supplies appearance bindings for the same terrain roles and structures used by the other zones. It adds no collision rules or obstacle behaviours.

| Stage appearance           | Logical ground look | Logical raised look |
| -------------------------- | ------------------- | ------------------- |
| Farmland and Country lanes | country-ground      | hay-stack           |
| River crossing             | riverbank           | timber-crossing     |

`tiles-countryside` contains 52 cells of 12x12 in eight columns, exported as a 96x84 sheet. Every family supplies `top`, `top-left`, `top-right`, `top-joint`, `face`, `face-left` and `face-right`. Every family also supplies `bottom-left`, `bottom` and `bottom-right`, appended after all the families' other tiles: the face closed by a 2px dslate band along its bottom, as the side tiles close their open side, for the underside of a raised or floating block. After those come `slab-left`, `slab` and `slab-right`: a one-row block closed top and bottom, the top's edge and lip over the bottom's closing band. Safe tops retain the dark edge and white lip. One-way ledges, moving elements and red contact strips reuse the shared skins and geometry.

| Backdrop             | Size    | Repeat | Plane                |
| -------------------- | ------- | ------ | -------------------- |
| countryside-far      | 720x600 | x      | Far distance         |
| countryside-sky      | 48x600  | x      | Fixed sky            |
| countryside-windmill | 144x240 | none   | Gameplay, decorative |
| farmland-barn        | 120x144 | none   | Gameplay, decorative |
| farmland-fence       | 48x48   | x      | Gameplay, decorative |
| farmland-mid         | 720x600 | x      | Middle distance      |
| river-mid            | 720x600 | x      | Middle distance      |
| river-reeds          | 48x72   | x      | Gameplay, decorative |

Backdrops use bottom-left anchors with default bottom y 600. Use sky factors 0,0; far factors 0.15,0.05; middle factors 0.4,0.15. Select the stage's middle-distance layer. Near props use factors 1,1 and align to the local floor through placement data. Decorative river scenery does not define water collision or danger. Barns, fences and reeds have no safe lip or contact band; keep their silhouettes clear of usable surfaces. Existing street-door artwork may supply room entrances.

The windmill sails use `countryside-windmill` and two sprites in the countryside timber ramp (zone-peach, zone-peach-shade, brown and dbrown). None carries red, amber or a round pickup shape.

- `countryside-windmill`: bottom-left on the module floor. A grey stone plinth with a door, a tapering boarded smock tower with one window, a dbrown curb and a domed cap. The windshaft boss, a clipped dbrown square, is centred on pixel 72,72: the hub the sails orbit. It draws no sails and has no lip or collision.
- `windmill-sail-ledge`: 60x12, bottom-centre on a 5x1 footprint, tag `idle`. Rows 0 to 2 are the standable top, a navy edge over a 2px white lip with nothing above row 0. Below, a zone-peach and zone-peach-shade timber deck with brown plank joints, a dbrown outline and a small centre clamp. No sail cloth.
- `windmill-spoke`: 8x8, tag `idle`. A clipped-corner lattice node, a dbrown frame around a zone-peach-shade cell crossed by a brown brace, with a 1px clear margin. Placed unrotated along the tether from the hub centre to the ledge's top centre, the nodes read as a dotted, stepped spar at any angle.

## Goose antagonist

`art/tools/goose.ts` draws Trixi as the countryside's `goose-antagonist`. A long neck, small head, pale body and round ink-rimmed glasses distinguish her from Chibi. The glasses sit inside the head silhouette and stay clearly smaller than it: crown, cheek and jaw surround one round lens over a white eye with an ink pupil, the temple runs back to the crown and a tapered orange bill projects ahead; a warm beak and feet keep her silhouette readable against the muted scenery. Its warning raises its wing and neck before the short committed charge. The looping `skid` tag (2 frames, 100ms each) follows the charge with feet braced forward, body leaning back, wing half-flared and an alternating 2px scuff at the leading toes, each frame reading as braking on its own. It has no red outline. `art/tools/speakerPortraits.ts` supplies `portrait-goose`: a transparent right-facing 48x48 portrait retaining the long cream neck, grey wing, orange bill and the same glasses sized within the head. Its single `neutral` frame loops at 1000ms in the standard dialogue portrait slot.

The frame is 48x48 with bottom-centre anchor 24,48. Its constant reach box is x 2, y 2, width 44, height 46, containing every pose and its mirrored version. The skin uses the shared enemy state graph; gameplay owns warning, charge and recovery durations. Contact remains lethal in every state.

| Tag  | Art cycle               | Pose                            |
| ---- | ----------------------- | ------------------------------- |
| idle | Two frames, 400ms each  | Quiet standing                  |
| rest | Two frames, 400ms each  | Recovery pause                  |
| rush | Four frames, 80ms each  | Neck extended during the charge |
| walk | Four frames, 120ms each | Alternating steps               |
| warn | Two frames, 160ms each  | Raised wing and neck signal     |

The earlier motion tags loop; state transitions belong to the runtime. These art timings do not define the charge's distance or duration.

This sprite also uses the [shared enemy frustration cycle](#enemy-frustration).

The appended `set-trap` tag contains four looping 120ms placement frames. Existing poses and all prior frame indices and timings remain unchanged.

`goose-trap` is a 24x12 floor overlay, bottom-centre anchor 12,12, with approved contact box x 0, y 8, width 24, height 4. Its `warning` tag loops four 120ms frames: an amber two-pixel edge, moving two-pixel yellow tick and ink rim provide the visible arming interval. Its `armed` tag loops one 400ms frame. The armed edge is the same four-pixel solid bright-red panel as ordinary floor hazards, drawn from the `hazard-top` geometry repeated twice. In the armed frame, rows 0 through 7 remain transparent, with no spikes, teeth or safe white lip. Gameplay owns the delay and collision activation: warning is nonlethal; only the armed state uses the declared contact box. Retry and lifetime cleanup belong to the runtime. Both actor and trap retain empty `once` lists.

## Bini bear

`art/tools/bear.ts` draws `bear-antagonist`: Bini, a dark-brown quadruped with high broad shoulders, a compact barrel body, short round ears, a broad short muzzle, a compact tail and four heavy plantigrade paws. His shorter body, taller shoulders and solid dark coat distinguish him from Archie. The world body has no held phone; the recoloured dialogue portrait retains the existing phone and its road-and-dog motif.

The frame remains 48x48, bottom-centre anchor 24,48, with fixed reach box x 2, y 2, width 44, height 46. Idle, preparation, growl, maul, rest, frustration and anticipation keep all four paws planted; walk and rush alternate diagonal contacts naturally. `anticipate-lift` uses grounded load, shoulder compression and a planted brace with its existing once-only 120/160/200ms cadence. Its frame indices and all other tags and art timings remain unchanged. The exact alpha silhouettes define contact independently of the reach box. Gameplay owns physical movement and state durations.

| Tag            | Art cycle                | Pose                            |
| -------------- | ------------------------ | ------------------------------- |
| frustration    | Shared four-frame loop   | Blocked-route reaction          |
| growl          | Four frames, 120ms each  | Mouth opens for the sonic push  |
| idle           | Two frames, 400ms each   | Four planted paws, quiet breath |
| maul           | Three frames, 100ms each | Planted head and shoulder press |
| prepare        | Two frames, 160ms each   | Grounded head and shoulder load |
| prepare-attack | Two frames, 160ms each   | Four-paw shoulder compression   |
| rest           | Two frames, 400ms each   | Settled recovery                |
| rush           | Four frames, 80ms each   | Grounded four-foot charge       |
| walk           | Four frames, 120ms each  | Alternating four-foot steps     |

The earlier actor tags loop. `portrait-bear` is 48x48, authored facing right, with the matching dark coat and retained phone. Its `neutral` and `annoyed` tags have one 1000ms frame each. Dialogue text belongs to gameplay data.

`bear-growl-wave` is a noncolliding 48x32 directional effect. Its `pulse` tag has four 100ms frames, plays once and requires runtime removal when finished. Place its left-centre anchor 0,16 at the bear's mouth, frame-local 36,22; the unmirrored image origin is therefore actor origin plus 36,6. Mirror this attachment for left-facing use. The effect does not define reach or force. Gameplay supplies the height-limited push volume and solid cover checks, with high ground as the primary avoidance route. Keep the drawn pulse within that configured band.

## Woodland material pack

`art/tools/woodland.ts` draws reusable skins for Forest paths, Deep woods and Ravine, using the destination's canonical `zone-green` primary. Appearance bindings retain the common terrain geometry, obstacle behaviours and collision profiles.

| Stage appearance            | Logical ground look | Logical raised look |
| --------------------------- | ------------------- | ------------------- |
| Forest paths and Deep woods | forest-ground       | root-stack          |
| Ravine                      | ravine-ground       | stone-stack         |

`tiles-woodland` contains 52 cells of 12x12 in eight columns, exported as a 96x84 sheet. Every family supplies `top`, `top-left`, `top-right`, `top-joint`, `face`, `face-left` and `face-right`. Every family also supplies `bottom-left`, `bottom` and `bottom-right`, appended after all the families' other tiles: the face closed by a 2px dslate band along its bottom, as the side tiles close their open side, for the underside of a raised or floating block. After those come `slab-left`, `slab` and `slab-right`: a one-row block closed top and bottom, the top's edge and lip over the bottom's closing band. Safe tops keep the dark edge and white lip. Shared one-way ledges, moving elements and red hazard strips retain their existing skins and geometry.

| Backdrop              | Size    | Repeat | Plane                |
| --------------------- | ------- | ------ | -------------------- |
| forest-mid-birch      | 720x600 | x      | Middle distance      |
| forest-mid-conifers   | 720x600 | x      | Middle distance      |
| forest-shrub          | 48x48   | x      | Gameplay, decorative |
| forest-tree           | 96x216  | none   | Gameplay, decorative |
| ravine-mid            | 720x600 | x      | Middle distance      |
| ravine-rock           | 72x72   | none   | Gameplay, decorative |
| woodland-far          | 720x600 | x      | Far distance         |
| woodland-far-conifers | 720x600 | x      | Far distance         |
| woodland-sky          | 48x600  | x      | Fixed sky            |

All backdrops use bottom-left anchors and default bottom y 600. Sky factors are 0,0; far factors 0.15,0.05; middle factors 0.4,0.15. Select the appropriate stage middle layer. Near props use factors 1,1 and placement data aligns them to the local floor. Decorative silhouettes carry no white safe lips or red contact bands and must not imply usable platforms. Scenery adds no collision, hidden hazard or movement rules. Room entrances may reuse the existing street-door artwork.

The ravine gusts use two sprites drawn from green leaves (green over dgreen), tan leaves (tan over brown) and short pale streaks (a white head on a 2px lgrey tail). They are mostly transparent with binary alpha, and carry no red, amber, round pickup shape or long horizontal pale band, so nothing in them reads as a ledge or a pickup.

- `woodland-gust-emitter`: 12x48, bottom-centre on a 1x4 footprint against the ravine wall, drawn facing right and mirrored for left. A dslate and navy draft fissure runs down the left edge with an ivy stem and five leaf clusters. `calm` (2 x 400ms) hangs and sways the leaves; `warning` (4 x 120ms) bends them right while the first leaves and streaks leave the wall; `gust` (4 x 80ms) lays them flat, pours short streaks from the fissure and runs the stream field beyond it.
- `woodland-gust-stream`: 48x48, `pulse` (4 x 80ms, loop). Eleven fluttering leaves and eight streaks move 12px right per frame and wrap at 48px, so the pulse tiles seamlessly left to right and loops without a jump. The renderer repeats it across the band, bottom on the band bottom.

## Home city material pack

`art/tools/homecity.ts` draws reusable skins for City outskirts, Back streets and Familiar neighbourhood, using the destination's canonical `zone-peach` primary. Appearance bindings retain the common terrain geometry, obstacle behaviours and collision profiles.

| Stage appearance                | Logical ground look  | Logical raised look |
| ------------------------------- | -------------------- | ------------------- |
| City outskirts and Back streets | outskirts-ground     | brick-stack         |
| Familiar neighbourhood          | neighbourhood-ground | stoop-stack         |

`tiles-homecity` contains 52 cells of 12x12 in eight columns, exported as a 96x84 sheet. Every family supplies `top`, `top-left`, `top-right`, `top-joint`, `face`, `face-left` and `face-right`. Every family also supplies `bottom-left`, `bottom` and `bottom-right`, appended after all the families' other tiles: the face closed by a 2px dslate band along its bottom, as the side tiles close their open side, for the underside of a raised or floating block. After those come `slab-left`, `slab` and `slab-right`: a one-row block closed top and bottom, the top's edge and lip over the bottom's closing band. Safe tops keep the dark edge and white lip. Shared one-way ledges, moving elements and red hazard strips retain their existing skins and geometry.

| Backdrop           | Size    | Repeat | Plane                |
| ------------------ | ------- | ------ | -------------------- |
| homecity-awning    | 96x36   | none   | Gameplay, decorative |
| homecity-far       | 720x600 | x      | Far distance         |
| homecity-sky       | 48x600  | x      | Fixed sky            |
| neighbourhood-mid  | 720x600 | x      | Middle distance      |
| neighbourhood-wall | 48x180  | x      | Gameplay, decorative |
| outskirts-mid      | 720x600 | x      | Middle distance      |
| outskirts-wall     | 48x144  | x      | Gameplay, decorative |

All backdrops use bottom-left anchors and default bottom y 600. Sky factors are 0,0; far factors 0.15,0.05; middle factors 0.4,0.15. Select the appropriate stage middle layer. Near props use factors 1,1 and placement data aligns them to the local floor. Decorative silhouettes carry no white safe lips or red contact bands and must not imply usable platforms. Scenery adds no collision, hidden hazard or movement rules. Room entrances may reuse the existing street-door artwork.

`homecity-awning-ledge` is the retracting awning, a 96x36 sprite, bottom-centre on an 8x3 footprint with the wall on the left. It keeps `homecity-awning`'s zone-red-shade with cream in place of zone-peach, so the stripes hold against the peach walls, and a dbrown hem and outline; a slate wall plate carries a dslate folding arm. No hazard red. Only `out` and `warning` carry the standable top: a navy edge over a 2px white lip across the full width. `retracted` and `extending` show no lip anywhere.

| Tag       | Art cycle                    | Pose                                                                                      |
| --------- | ---------------------------- | ----------------------------------------------------------------------------------------- |
| extending | Three frames, 130ms, once    | Canvas unrolling from the wall to 30, 54 and 78px, a dbrown top edge                      |
| out       | One frame                    | Fully extended, a scalloped hem                                                           |
| retracted | One frame                    | A rolled tube at the wall, the arm folded down                                            |
| warning   | Three frames, 100ms, looping | About a quarter rolled up, the hem wound into a tube that shudders 1px; rows 0 to 3 fixed |

The shudder is visual only: rows 0 to 3 match `out` in every warning frame, so the standable edge never moves.

## Pebble pigeon

`art/tools/pigeonAntagonist.ts` draws Pebble as `pigeon-antagonist`, a cute grey and lilac pigeon with a cream chest. The 48x48 frame has bottom-centre anchor 24,48 and fixed reach box x 2, y 2, width 44, height 46, including mirrored poses. Existing generic posts provide perches; no special post artwork or collision is introduced.

| Tag         | Art cycle               | Pose                         |
| ----------- | ----------------------- | ---------------------------- |
| drop        | Two frames, 100ms each  | Airborne release gesture     |
| fly         | Four frames, 100ms each | Wingbeat during flight       |
| frustration | Shared four-frame loop  | Blocked-route wing gesture   |
| idle        | Two frames, 400ms each  | Perched breathing            |
| prepare     | Two frames, 160ms each  | Notices Chibi                |
| prepare-air | Two frames, 160ms each  | Airborne attack anticipation |
| rest        | Two frames, 400ms each  | Perched recovery             |
| swoop       | Four frames, 100ms each | Head-down contact dive       |

The earlier motion tags loop. `prepare-air` appends after `swoop`, preserving the preceding 20 frames. Its tucked feet, drawn-back wings and aimed head signal an airborne attack. The 320ms art cycle does not trigger the action; gameplay data owns the anticipation duration for each action. Gameplay owns the occasional swoop trajectory, flight, spotting and release timing. `pigeon-poop` is a 12x12 white block with a one-pixel ink border and full-frame contact box, tag `idle`, one 400ms looping frame. It is the approved white projectile exception to the shared red terrain-contact rule. The code supplies its straight downward motion, lethal contact and removal on landing; none is baked into the drawing. `art/tools/pigeonPortrait.ts` draws `portrait-pigeon`, a transparent right-facing 48x48 portrait with one 1000ms looping `neutral` frame.

## Industrial material pack

Warehouse district, Loading yards and Freight terminal use the industrial destination's canonical smoky lavender, `zone-purple`. `art/tools/industrial.ts` draws reusable material skins and scenery. The pack adds no obstacle types, collision rules or stage-specific physics; data may combine these skins with shared structures in any zone.

| Stage appearance                     | Logical ground look | Logical raised look |
| ------------------------------------ | ------------------- | ------------------- |
| Warehouse district and Loading yards | industrial-floor    | crate-stack         |
| Freight terminal                     | terminal-floor      | container-stack     |

`tiles-industrial` contains 52 cells of 12x12 in eight columns, exported as a 96x84 sheet. Each of the four families supplies the common `top`, `top-left`, `top-right`, `top-joint`, `face`, `face-left` and `face-right` tiles. Every family also supplies `bottom-left`, `bottom` and `bottom-right`, appended after all the families' other tiles: the face closed by a 2px dslate band along its bottom, as the side tiles close their open side, for the underside of a raised or floating block. After those come `slab-left`, `slab` and `slab-right`: a one-row block closed top and bottom, the top's edge and lip over the bottom's closing band. Safe tops retain the dark edge and white lip. Existing `tiles-platforming` ledges and directional red contact strips remain shared across skins; moving elements retain their generic behaviour and geometry.

| Backdrop              | Size    | Repeat | Plane                |
| --------------------- | ------- | ------ | -------------------- |
| freight-gantry        | 144x192 | none   | Gameplay, decorative |
| freight-gantry-rail   | 48x24   | x      | Gameplay, decorative |
| freight-mid           | 720x600 | x      | Middle distance      |
| industrial-far        | 720x600 | x      | Far distance         |
| industrial-sky        | 48x600  | x      | Fixed sky            |
| warehouse-loading-bay | 120x144 | none   | Gameplay, decorative |
| warehouse-mid         | 720x600 | x      | Middle distance      |
| warehouse-wall        | 48x240  | x      | Gameplay, decorative |

The repeated atmosphere layers have a default bottom of y 600. Use sky factors 0,0; far factors 0.15,0.05; middle factors 0.4,0.15. Select the middle layer for the chosen appearance, rather than stacking both. Near pieces use factors 1,1 and align to the local floor: their top row is the floor row minus their height in tiles. Placement data supplies the character size and row; the manifest's default bottom is not a placement instruction. Decorative beams and the closed loading bay have no collision, white safe lip or red contact band. Keep them clear of routes where their shapes would imply a usable surface. Room doors may reuse the existing street-door art.

The gantry crane ride uses `freight-gantry-rail` and two sprites. The rail is a lattice girder with a trolley rail along its bottom in the `freight-gantry` beam's materials, repeating every 48px; place its bottom on the tether's top row, with a `freight-gantry` leg at each end. It has no lip or collision.

- `freight-crane-container`: 72x36, bottom-centre on a 6x3 footprint, tag `idle`. Rows 0 to 2 are the standable lid, a navy edge over a 2px white lip with nothing above row 0. Below it, a zone-purple-shade corrugated body with 2px zone-purple ridges every 6px, dslate rails and corner posts, two slate lifting lugs inside the outer 6px and an ink outline on the sides and bottom.
- `freight-crane-cable`: 8x8, centred on the tether line. `cable` is a 4px steel rope, ink sides over slate and dslate strands that swap every 4 rows, so it repeats end to end. `hook` ends the rope in a slate hook block on two ink feet, its bottom row resting on the lid's centre.

Neither sprite carries red, amber or a round pickup shape.

## Raccoon antagonist

`art/tools/raccoon.ts` draws `raccoon-antagonist`, the Home city antagonist Kiwi. It has a cute grey coat, cream face and belly, dark mask, rounded ears and banded tail. The frame is 48x48 with a bottom-centre anchor at 24,48, within a four-column by four-row placement. Its fixed reach box is x 2, y 2, width 44, height 46 in every pose, including mirrored poses. Contact remains lethal during preparation and rest; neither the sprite nor the runtime adds a red outline.

| Tag     | Art cycle               | Pose                                       |
| ------- | ----------------------- | ------------------------------------------ |
| climb   | Four frames, 120ms each | Alternate grips and feet on the climb      |
| drop    | Two frames, 100ms each  | Splayed and tucked falling poses           |
| idle    | Two frames, 400ms each  | Standing breathing fallback                |
| prepare | One frame, 400ms        | Compressed body before the drop            |
| rest    | Two frames, 400ms each  | Settled pause after landing                |
| rush    | Four frames, 80ms each  | Low forward head, longer grounded strides  |
| walk    | Four frames, 120ms each | Alternate steps and opposite swinging paws |

The earlier motion tags loop; gameplay data owns state durations, motion and transitions through the shared behaviour graph. A skin supplies compatible artwork without changing the canonical footprint or reach box. The body sprite supplies no new conversation.

Kiwi, the female raccoon, reuses the existing identity without added gender accessories. `art/tools/speakerPortraits.ts` supplies `portrait-raccoon`: a transparent right-facing 48x48 portrait with rounded ears, paired ink masks, grey fur and a cream muzzle. Its single `neutral` frame loops at 1000ms in the standard dialogue portrait slot. Ground walk and rush cycles append after frustration, retaining every earlier frame index. They provide the contact-attempt charge alongside the vertical drop; artwork has no baked world displacement. Contact remains lethal in every state.

This sprite also uses the [shared enemy frustration cycle](#enemy-frustration).

## Boutique lobby tileset

`art/tools/floor1.ts` also draws `tiles-lobby`, an indoor tileset with no current stage.

- The lobby is at indoor scale: a door is 180px (15 tiles) and the zone is 720px (60 tiles) tall, so the camera scrolls up through it; the floor line is y 672 (row 56).
- Contrast: every walkable top (the floor and each one-way ledge) carries the same 2px cream lip under a 1px plum edge, so the standable edges are the brightest lines in greyscale, and the cream bird stays the focal point.
- Lobby tiles (`tiles-lobby`): a wood floor (tops with a 2px board end every 24px, ends, face, `floor-bottom-left`, `floor-bottom` and `floor-bottom-right` closing the face underneath, and `floor-slab-left`, `floor-slab` and `floor-slab-right` for a one-row block), one-way balcony, shelf, cushion and desk ledges, a solid wood post 2 tiles wide, and the stairwell as a 7x15 doorway piece (84x180) with a white up-arrow on a green sign.

## Park theme

The autumn park is a prototype chunk theme outside the V1 route. Its hand-built chunks are each one screen wide and assemble in a seeded order; a theme carries one tileset, its terrain and its repeated backdrops, drawn across the whole stage so seams never show, and chunks add their own props. `art/tools/park.ts` draws it; its header comment lists every tile and piece.

- Frame and scale as the street: outdoor scale, 12px tiles, zones 60 rows (720px) tall.
- Chunk seams sit at ground rows 50, 40 and 30 (y 600, 480 and 360): a chunk's left and right edges meet the next chunk's at one of those heights. A step of 1 or 2 rows is a tap's walk-up; a taller terrace face is turf over soil (`soil-left` or `soil-right` running down the face), any height. A row with open space below draws `grass-bottom*` in place of turf or soil, so a two-row block is a grass top over `grass-bottom`, and a one-row block is `grass-slab*`. There are no slopes.
- Look: a peach sky with cream clouds, tall tan treetops and a skin2 city behind, close to the sky's value; the ground two bright rows deep (a cream-lipped grass top over green turf), then warm brown soil with sparse 2px pebbles. Every walkable top's lip holds at least 2:1 against what is behind it: cream lips, and white on the stone stairs and the bandstand roof, which stand against the tan treetops.

| Tile                                                      | Collision                                                                                                                                                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `grass-top`, `grass-top-left`, `grass-top-right`          | solid; the walkable top, the end tiles rounded on an exposed side                                                                                                                                                               |
| `turf`, `turf-left`, `turf-right`                         | solid; the row under a grass top                                                                                                                                                                                                |
| `soil`, `soil-pebbles`, `soil-left`, `soil-right`         | solid; the fill, pebbles on about one tile in five                                                                                                                                                                              |
| `grass-bottom`, `grass-bottom-left`, `grass-bottom-right` | solid; the soil closed off underneath a raised or floating block                                                                                                                                                                |
| `grass-slab`, `grass-slab-left`, `grass-slab-right`       | solid; a one-row block, the grass top over the closed underside                                                                                                                                                                 |
| `path-top`, `path-top-joint`                              | solid; a gravel path top, alternated                                                                                                                                                                                            |
| `step-stair`, `step-stair-left`                           | solid; a stone tread in a step's top, every other step                                                                                                                                                                          |
| `one-way-bench-*` (left, middle, right)                   | one-way; a bench's top, 2 rows up                                                                                                                                                                                               |
| `one-way-branch-*`                                        | one-way; a tree's branch, 6 rows up                                                                                                                                                                                             |
| `one-way-bandstand-*`                                     | one-way; the bandstand roof, 6 rows above its base                                                                                                                                                                              |
| `hazard-pond-*`, `hazard-pond-bed-*`                      | none; a pond hazard two rows deep, placed with a width. The first row's tiles hit `{x 0, y 4, width 12, height 8}` (`hitboxes`) and the bed row its whole cell: 20px from the water surface down. The banks beside it are solid |
| `hazard-thorn-*`                                          | none; a thorn-hedge hazard one row tall, placed with a width. Each tile hits `{x 0, y 2, width 12, height 10}` (`hitboxes`)                                                                                                     |

Sprites, in the manifest's `sprites`:

- `park-boat`, 72x18, facing right: a rowing boat, the moving platform on a pond. Its collision is 6x1 tiles (72x12) with its top on the frame's row 0, the deck line: a 1px dark-brown edge on row 0 and a 2px cream lip on rows 1 and 2, like every walkable top, and nothing drawn above it. A tan gunwale, then a rust hull lit ochre and shaded dark brown underneath, rounded to the keel, dipping into the pond's water rows. Tag `idle`, 2 frames at 400ms: frame 1 drops the keel 1px; the deck line stays fixed.
- `park-gate`, 36x60 (3x5 tiles), the park's room door: no collision, and the game puts a Use zone over it. Anchor: the frame's bottom-left on the ground's top, centred in the door's slot. A wrought-iron arch on two posts with leaf finials and ochre and rust leaves, over a pale opening and a brown path. Tags `idle` (closed, 1 frame at 400ms) and `open` (4 frames at 80ms, plays once and holds open) when he uses it.

Backdrops repeat in x at widths that divide 720, so chunk seams never show; props stand on the ground (their bottom y is given for row 50; subtract 120 per seam row up).

| Backdrop       | Size    | Bottom y | Repeat |
| -------------- | ------- | -------- | ------ |
| park-sky       | 48x600  | 600      | x      |
| park-clouds    | 360x160 | 200      | x      |
| park-treetops  | 360x420 | 600      | x      |
| park-city      | 360x200 | 540      | x      |
| park-far-trees | 240x120 | 600      | x      |
| park-tree      | 96x150  | 600      | none   |
| park-bench     | 36x24   | 600      | none   |
| park-bandstand | 120x84  | 600      | none   |
| park-lamp      | 16x84   | 600      | none   |

## Woodland species and background fauna

`art/tools/largeWildlife.ts` draws `background-deer-large` at 216x144 with bottom-centre anchor 108,144. Its four-frame `idle` uses 1000,180,180,1000ms; its eight-frame `graze` uses 350,300,300,650,650,350,300,350ms. Both tags loop. Export with the pinned art-kit release in six columns and two rows (1296x288), keeping the native frame dimensions. The naturalistic compact silhouette uses the flat `bg-woodland-fauna` paint, binary alpha and four fixed hoof patches. Use this large sprite for production ground fauna; retain the 32x24 deer as reference art rather than a default placement. Render at native dimensions with a fixed world origin and ordinary camera movement. It has no contact mask, hitbox, interaction, portrait or dialogue.

Woodland can mix broadleaf, conifer and birch depth layers between appropriate chunks. Forest paths pairs the broadleaf `woodland-far` with `forest-mid-birch`, Deep woods pairs it with `forest-mid-conifers`, and Ravine pairs `woodland-far-conifers` with `ravine-mid`. The conifer and birch layers keep 720x600, bottom-left y600 and repeat x. Far layers use the existing 0.15,0.05 parallax contract; middle layers use 0.4,0.15. Gameplay owns their chunk bindings and placement, including keeping exterior depth out of enclosed interiors.

`art/tools/woodlandFauna.ts` retains the reference `background-deer` (32x24, bottom-centre 16,24; `idle` two 900ms frames, `graze` four 300ms frames) and draws production `background-swallow` at 144x96, centre 72,48. Its `flight` uses four 120ms frames, loops and retains pointed wings, a streamlined body and forked tail. Production deer and swallows use `bg-woodland-fauna`; they have no contact mask, hitbox, interaction or dialogue. Ground fauna stay planted through idle and graze. The swallow follows a finite linear or hop traversal: its first viewport intersection starts an independent local active-world clock; it finishes without returning or ping-ponging, then its render object is disposed without changing stable object indices. Pause stops that clock; Retry and area entry reset playback. World fauna use ordinary 1,1 camera movement at depth -2.5, between placed backgrounds at -3 and terrain at -2. Gameplay owns supported ground fitting, chunk bindings, placement, motion and timing. Keep fauna subdued and separate from lethal enemies and points of interest.

## Animated distant flora

`art/tools/backgroundFlora.ts` draws `background-reeds`, a naturalistic 24x24 decorative sprite with bottom-centre anchor 12,24 and a four-frame 300ms looping `sway` tag. Its narrow seedheads and lanceolate leaves bend while the roots stay fixed. It has no hitbox, contact mask or interaction. Use the existing scenery animation contract, subdued background depth and a real supporting ground plane; parallax alone is not foliage animation.
