# Art inventory

Every served art asset. Sizes are in base pixels at 720x360. Tags are in frame order. A nine-slice lists its margins as left, top, right, bottom.

## Data

| Key                 | Type                             | Size                        | Tags |
| ------------------- | -------------------------------- | --------------------------- | ---- |
| contact-silhouettes | JSON: per-frame opaque body runs | six antagonist body sprites |      |
| palette             | JSON: colours, darker            | house and zone ramps        |      |
| zone-themes         | JSON: destination primary tokens | six destinations            |      |

## Fonts

The private preview-label body BMFont is a build input under `art/generated/fonts/`, not a served runtime font. The served manifest has no font section.

| Build input | Type                            | Size                                          | Files                                                                      |
| ----------- | ------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------- |
| font-body   | BMFont, Liberation Sans Regular | 16px, base 15, line 20; 96 glyphs; 256x64 PNG | [PNG](generated/fonts/font-body.png), [FNT](generated/fonts/font-body.fnt) |

Ordinary UI and the native crash screen share the Chibi Sans Regular (400) and Bold (700) WOFF2 faces, a subset of Liberation Sans, with CSS format `woff2`. Their two runtime URLs appear once in precaching. Each face keeps the player code points plus printable ASCII (U+0020 to U+007E). A subset is a Modified Version, which the SIL OFL 1.1 bars from the Reserved Font Names Arimo, Cousine, Liberation and Tinos, so the subsets are named Chibi Sans. Source TTFs stay in `art/fonts/liberation/` as subset inputs and are not shipped. Their `OFL.txt` is served beside the WOFF2 faces; `node art/tools/fonts.ts build` copies it byte-identically from `art/fonts/liberation/`. Crash faces use `font-display: swap`, with system-ui/sans-serif fallback for labels and a deliberate monospace fallback for diagnostic stack text. Tiny5 and Silkscreen remain legacy sources without current runtime consumers.

| Font               | Use                                     | File                                                                                                          |
| ------------------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Chibi Sans Bold    | UI and crash titles/actions, weight 700 | [public/art/fonts/chibi-sans/ChibiSans-Bold.woff2](../public/art/fonts/chibi-sans/ChibiSans-Bold.woff2)       |
| Chibi Sans Regular | UI and crash body, weight 400           | [public/art/fonts/chibi-sans/ChibiSans-Regular.woff2](../public/art/fonts/chibi-sans/ChibiSans-Regular.woff2) |
| Silkscreen Regular | Retained legacy source, no runtime use  | [art/fonts/silkscreen/Silkscreen-Regular.ttf](fonts/silkscreen/Silkscreen-Regular.ttf)                        |
| Tiny5              | Retained legacy source, no runtime use  | [art/fonts/tiny5/Tiny5.ttf](fonts/tiny5/Tiny5.ttf)                                                            |

## Icons

Plain PNGs and one ICO from `art/tools/icons.ts`, not manifest entries.

| Key               | Type                                        | Size    | Path                                 |
| ----------------- | ------------------------------------------- | ------- | ------------------------------------ |
| apple-touch-icon  | icon, sunburst square                       | 180x180 | `public/icons/apple-touch-icon.png`  |
| favicon           | favicon, disc on transparent                | 32x32   | `public/art/favicon.png`             |
| favicon-16        | favicon, disc on transparent                | 16x16   | `public/art/favicon-16.png`          |
| favicon-ico       | ICO holding favicon-16 and favicon          | 16, 32  | `public/favicon.ico`                 |
| icon-192          | web manifest icon, disc on transparent      | 192x192 | `public/icons/icon-192.png`          |
| icon-512          | web manifest icon, disc on transparent      | 512x512 | `public/icons/icon-512.png`          |
| icon-maskable-512 | maskable icon, sunburst square, central 80% | 512x512 | `public/icons/icon-maskable-512.png` |

## Images

Plain PNGs from their drawing tools, listed in the manifest under `images` with their sizes.

| Key              | Type                                              | Size    | Path                                     |
| ---------------- | ------------------------------------------------- | ------- | ---------------------------------------- |
| logo             | title-screen logo                                 | 558x239 | `public/art/logo.png`                    |
| logo-icon        | nav-column logo: bird on a platform, no lettering | 53x41   | `public/art/logo-icon.png`               |
| logo-nav         | nav-bar logo, one line                            | 226x30  | `public/art/logo-nav.png`                |
| start-background | static start-screen sky, skyline and ground       | 720x360 | `public/art/images/start-background.png` |

`art/tools/bird.ts` also writes the crash screen's seated bird, `public/art/images/crash-bird.png` (48x42), which is not a manifest entry.

## Sprites

| Key                       | Type                                                       | Size   | Tags                                                                                         |
| ------------------------- | ---------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| bird                      | character                                                  | 48x42  | idle, walk, jump (once), flutter, land (once), death (once), dash (once), double-jump (once) |
| boss-removal              | effect, boss removal puff, centre anchor, no contact       | 64x64  | puff (once)                                                                                  |
| crosswalk-signal          | street scenery, no contact                                 | 12x84  | walk, warning, stop                                                                          |
| dog-pug                   | street cast                                                | 44x32  | idle, walk, perk (once), talk                                                                |
| ferret                    | character, upright champagne ferret                        | 64x80  | idle, scheme, talk                                                                           |
| icon-achievement          | achievement glyph, no contact                              | 16x16  | one per achievement ID (frames unlocked, locked)                                             |
| icon-achievements         | sprite                                                     | 20x20  | rest                                                                                         |
| icon-browser-menu         | sprite                                                     | 16x16  | rest                                                                                         |
| icon-install              | sprite                                                     | 16x16  | rest                                                                                         |
| icon-ios-share            | sprite                                                     | 16x16  | rest                                                                                         |
| icon-reduced-motion       | sprite                                                     | 16x16  | rest                                                                                         |
| icon-settings-nav         | sprite                                                     | 20x20  | rest                                                                                         |
| icon-skill-dash           | skill glyph, no contact                                    | 16x16  | ready, muted                                                                                 |
| icon-skill-double-jump    | skill glyph, no contact                                    | 16x16  | ready, muted                                                                                 |
| icon-skill-speedy         | skill glyph, no contact                                    | 16x16  | ready, muted                                                                                 |
| map-bird                  | map marker, the bird at half size                          | 26x22  | idle                                                                                         |
| map-icon-apartment        | map zone icon, apartment building                          | 14x14  | normal, visited                                                                              |
| map-icon-blue-cityscape   | map zone icon, city towers                                 | 14x14  | normal, visited                                                                              |
| map-icon-countryside      | map zone icon, farm and fields                             | 14x14  | normal, visited                                                                              |
| map-icon-home-city        | map zone icon, neighbourhood house                         | 14x14  | normal, visited                                                                              |
| map-icon-industrial       | map zone icon, factory                                     | 14x14  | normal, visited                                                                              |
| map-icon-woodland         | map zone icon, trees                                       | 14x14  | normal, visited                                                                              |
| map-icon-zone             | map zone icon, generic map pin                             | 14x14  | normal, visited                                                                              |
| map-paper                 | nine-slice (13,13,13,13), pale steel map frame             | 32x32  | rest                                                                                         |
| map-region-apartment      | decorative destination illustration                        | 120x60 | rest                                                                                         |
| map-region-blue-cityscape | decorative destination illustration                        | 120x60 | rest                                                                                         |
| map-region-countryside    | decorative destination illustration                        | 120x60 | rest                                                                                         |
| map-region-home-city      | decorative destination illustration                        | 120x60 | rest                                                                                         |
| map-region-industrial     | decorative destination illustration                        | 120x60 | rest                                                                                         |
| map-region-woodland       | decorative destination illustration                        | 120x60 | rest                                                                                         |
| map-zone                  | map zone marker                                            | 35x35  | normal, current, visited, locked, unbuilt                                                    |
| park-boat                 | park, moving platform: deck line on row 0, collision 72x12 | 72x18  | idle                                                                                         |
| park-gate                 | park room door, a Use zone, no collision                   | 36x60  | idle, open (once)                                                                            |
| pigeon                    | street cast                                                | 22x22  | idle, flee (once), fly                                                                       |
| portrait-bird             | portrait                                                   | 48x48  | neutral, happy, worried                                                                      |
| portrait-ferret           | portrait                                                   | 48x48  | neutral, smug, annoyed                                                                       |
| portrait-goose            | Trixi dialogue portrait, transparent                       | 48x48  | neutral                                                                                      |
| portrait-mallow           | Mallow dialogue portrait, transparent                      | 48x48  | idle                                                                                         |
| portrait-pigeon           | Pebble dialogue portrait, transparent                      | 48x48  | neutral                                                                                      |
| portrait-raccoon          | Kiwi dialogue portrait, transparent                        | 48x48  | neutral                                                                                      |
| portrait-tip              | Tip dialogue portrait, transparent                         | 48x48  | neutral                                                                                      |
| ui-button                 | nine-slice (2,4,2,6)                                       | 16x28  | normal, pressed, disabled                                                                    |
| ui-button-primary         | nine-slice (2,4,2,6)                                       | 16x28  | normal, pressed, disabled                                                                    |
| ui-close                  | sprite                                                     | 24x24  | normal, pressed                                                                              |
| ui-dialogue-box           | sprite                                                     | 480x60 | rest                                                                                         |
| ui-focus                  | nine-slice (4,4,4,4)                                       | 16x16  | rest                                                                                         |
| ui-icon-button            | sprite                                                     | 36x36  | normal, pressed                                                                              |
| ui-move-hint              | sprite                                                     | 75x75  | rest, held-left, held-right                                                                  |
| ui-move-knob              | sprite                                                     | 11x11  | rest, held                                                                                   |
| ui-name-tab               | nine-slice (2,2,2,2)                                       | 12x20  | amber, green, pink, tan                                                                      |
| ui-nav-bar                | nine-slice (1,1,1,3)                                       | 12x48  | rest                                                                                         |
| ui-play-mark              | sprite                                                     | 5x10   | rest, light                                                                                  |
| ui-portrait-frame         | sprite                                                     | 52x52  | rest                                                                                         |
| ui-quit                   | sprite                                                     | 20x20  | normal, pressed                                                                              |
| ui-resume                 | sprite                                                     | 160x44 | normal, pressed                                                                              |
| ui-settings-card          | nine-slice (2,2,2,2)                                       | 16x16  | rest                                                                                         |
| ui-switch                 | sprite                                                     | 32x16  | on, off                                                                                      |

## Tilesets

12x12 tiles in rows of 8: `tiles-lobby` from `art/tools/floor1.ts`, `tiles-park` from `art/tools/park.ts` and `tiles-street` from `art/tools/roomDoors.ts`, which draws `floor1.ts`'s street tiles. One-way ledges are named `one-way-*`; doorways (`door-*`, `exit-*`) and pits (`pit-*`) have no collision.

| Key          | Type                                                                                                                            | Size            | Pieces      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- | --------------- | ----------- |
| tiles-lobby  | tileset (indoor, no current stage): wood floor, one-way balcony, shelf, cushion and desk, wood post, stairwell exit             | 136 tiles, 12px | exit (7x15) |
| tiles-street | tileset: sidewalk, kerb, road, one-way awning, one-way canopy, planter, door, cellar hatch, crosswalk walk, warning and traffic | 80 tiles, 12px  | door (5x7)  |
| tiles-park   | tileset (park theme): grass, turf, soil, path, stone stairs, one-way bench, branch and bandstand, pond and thorn hazards        | 38 tiles, 12px  |             |

## Backdrops

Pieces placed from stage data by their bottom-left corner at the bottom y given: `park-*` from `art/tools/park.ts`, the rest from `art/tools/floor1.ts` (Zone 1: New York street, 720px tall, sidewalk top y 600, row 50).

| Key                   | Type                                        | Size    | Bottom y, repeat |
| --------------------- | ------------------------------------------- | ------- | ---------------- |
| facade-brownstone     | building facade, brownstone                 | 48x312  | 600, x           |
| facade-one-storey     | building facade, one-storey brick           | 48x192  | 600, x           |
| fire-escape-railing   | climbing, fire-escape railing on a landing  | 48x24   | 432, x           |
| park-bandstand        | park prop, bandstand under its one-way roof | 120x84  | 600, none        |
| park-bench            | park prop, bench under its one-way top      | 36x24   | 600, none        |
| park-city             | park, the city behind                       | 360x200 | 540, x           |
| park-clouds           | park, cream clouds                          | 360x160 | 200, x           |
| park-far-trees        | park, distant crowns                        | 240x120 | 600, x           |
| park-lamp             | park prop, lamp                             | 16x84   | 600, none        |
| park-sky              | park, peach sky                             | 48x600  | 600, x           |
| park-tree             | park prop, autumn tree                      | 96x150  | 600, none        |
| park-treetops         | park, tall autumn treetops                  | 360x420 | 600, x           |
| roofline-brownstone   | roofline, brownstone                        | 48x48   | 108, x           |
| storefront-cafe       | storefront, cup sign                        | 84x120  | 600, none        |
| storefront-noodle-bar | storefront, noodle-bowl sign                | 120x120 | 600, none        |
| street-sky            | day sky, both screens                       | 48x600  | 600, x           |
| walk-signal           | street furniture                            | 12x82   | 600, none        |

## Modular platforming

| Key               | Type                               | Size  | Contents                                                                                                                           |
| ----------------- | ---------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| tiles-platforming | tileset, 12px cells, eight columns | 96x48 | 29 tiles: solid faces, corners and slabs, one-way ledges, four directional red contact strips, intact and warning crumbling ledges |

## Street atmosphere layers

| Key             | Type               | Size    | Placement                                    |
| --------------- | ------------------ | ------- | -------------------------------------------- |
| street-city-far | repeating backdrop | 720x600 | bottom-left, y 600, repeat x; far skyline    |
| street-city-mid | repeating backdrop | 720x600 | bottom-left, y 600, repeat x; middle skyline |

## Depot modules

| Key               | Type                                        | Size    | Placement                                  |
| ----------------- | ------------------------------------------- | ------- | ------------------------------------------ |
| depot-loading-bay | static backdrop, roller bay and parcel icon | 120x120 | bottom-left, y 600, no repeat              |
| depot-wall        | static ribbed blue-grey wall                | 48x180  | bottom-left, y 600, repeat x               |
| parcel-open       | static opened cardboard parcel              | 72x36   | bottom-left, y 600, no repeat; behind bird |

## Dog antagonist

| Key            | Type                                  | Size  | Tags                                                                        |
| -------------- | ------------------------------------- | ----- | --------------------------------------------------------------------------- |
| dog-antagonist | Archie character; hit box 2,2,56,38   | 60x40 | idle, walk, crouch, rush, rest, frustration, pounce, anticipate-lift (once) |
| portrait-dog   | Archie dialogue portrait, transparent | 48x48 | neutral                                                                     |

## Apartment building blocks

| Key                          | Type                               | Size    | Contract                                           |
| ---------------------------- | ---------------------------------- | ------- | -------------------------------------------------- |
| apartment-chandelier         | sprite, swinging chandelier ledge  | 72x24   | Bottom-centre, 6x2; idle                           |
| apartment-chandelier-chain   | sprite, chandelier tether segment  | 6x6     | Centred on the tether; idle                        |
| apartment-chandelier-mount   | sprite, chandelier ceiling rose    | 24x12   | Bottom-centre, 2x1, pivot at the centre 12,6; idle |
| apartment-exterior-mid       | decorative backdrop                | 720x720 | Bottom-left, y 720, repeat x                       |
| apartment-facade             | decorative backdrop                | 48x180  | Bottom-left, y 720, repeat x                       |
| apartment-far                | decorative backdrop                | 720x720 | Bottom-left, y 720, repeat x                       |
| apartment-lobby-sofa         | decorative backdrop                | 96x48   | Bottom-left, y 720, repeat none                    |
| apartment-pool-water         | decorative backdrop                | 96x24   | Bottom-left, y 720, repeat x                       |
| apartment-residential-shelf  | decorative backdrop                | 72x96   | Bottom-left, y 720, repeat none                    |
| apartment-restaurant-counter | decorative backdrop                | 96x48   | Bottom-left, y 720, repeat none                    |
| apartment-room-door          | decorative backdrop                | 60x84   | Bottom-left, y 720, repeat none                    |
| apartment-sky                | decorative backdrop                | 48x720  | Bottom-left, y 720, repeat x                       |
| apartment-spa-screen         | decorative backdrop                | 72x96   | Bottom-left, y 720, repeat none                    |
| apartment-stairwell          | decorative backdrop                | 48x72   | Bottom-left, y 720, repeat none                    |
| apartment-stairwell-door     | decorative backdrop                | 48x72   | Bottom-left, y 720, repeat none                    |
| apartment-stairwell-down     | decorative backdrop                | 48x72   | Bottom-left, y 720, repeat none                    |
| apartment-wall-lobby         | decorative backdrop                | 48x144  | Bottom-left, y 720, repeat x                       |
| apartment-wall-penthouse     | decorative backdrop                | 96x144  | Bottom-left, y 720, repeat x                       |
| apartment-wall-pool          | decorative backdrop                | 48x144  | Bottom-left, y 720, repeat x                       |
| apartment-wall-residential   | decorative backdrop                | 48x144  | Bottom-left, y 720, repeat x                       |
| apartment-wall-restaurant    | decorative backdrop                | 48x144  | Bottom-left, y 720, repeat x                       |
| apartment-wall-spa           | decorative backdrop                | 48x144  | Bottom-left, y 720, repeat x                       |
| tiles-apartment              | tileset, 12px cells, eight columns | 96x120  | Six material families, 13 terrain tiles each       |

## Ferret obstacle skin

| Key               | Type                                 | Size  | Tags                                                                       |
| ----------------- | ------------------------------------ | ----- | -------------------------------------------------------------------------- |
| ferret-antagonist | character; hit box 2,2,44,46         | 48x48 | idle, walk, crouch, rush, rest, frustration, throw, anticipate-lift (once) |
| ferret-parcel     | active projectile; hit box 4,8,16,16 | 24x24 | idle                                                                       |

## Countryside materials

| Key                  | Type                                 | Size    | Contract                                        |
| -------------------- | ------------------------------------ | ------- | ----------------------------------------------- |
| countryside-far      | repeating backdrop                   | 720x600 | Bottom-left, y 600, repeat x                    |
| countryside-sky      | repeating backdrop                   | 48x600  | Bottom-left, y 600, repeat x                    |
| countryside-windmill | decorative backdrop, windmill tower  | 144x240 | Bottom-left, module floor, no repeat; hub 72,72 |
| farmland-barn        | decorative backdrop                  | 120x144 | Bottom-left, y 600, no repeat                   |
| farmland-fence       | repeating backdrop                   | 48x48   | Bottom-left, y 600, repeat x                    |
| farmland-mid         | repeating backdrop                   | 720x600 | Bottom-left, y 600, repeat x                    |
| river-mid            | repeating backdrop                   | 720x600 | Bottom-left, y 600, repeat x                    |
| river-reeds          | repeating backdrop                   | 48x72   | Bottom-left, y 600, repeat x                    |
| tiles-countryside    | tileset, 12px cells, eight columns   | 96x84   | Four material families, 13 terrain tiles each   |
| windmill-sail-ledge  | sprite, windmill sail tip ledge      | 60x12   | Bottom-centre, 5x1; idle                        |
| windmill-spoke       | sprite, windmill sail tether segment | 8x8     | Centred on the tether; idle                     |

## Goose antagonist

| Key              | Type                                           | Size  | Tags                                                                              |
| ---------------- | ---------------------------------------------- | ----- | --------------------------------------------------------------------------------- |
| goose-antagonist | Trixi character; hit box 2,2,44,46             | 48x48 | idle, walk, warn, rush, rest, frustration, set-trap, anticipate-lift (once), skid |
| goose-trap       | Arming floor hazard; approved hit box 0,8,24,4 | 24x12 | warning, armed                                                                    |

## Bini bear

| Key             | Type                                         | Size  | Tags                                                                                              |
| --------------- | -------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------- |
| bear-antagonist | Bini dark-brown quadruped; hit box 2,2,44,46 | 48x48 | idle, prepare, growl, walk, rush, maul, rest, frustration, prepare-attack, anticipate-lift (once) |
| bear-growl-wave | Noncolliding directional effect              | 48x32 | pulse (once)                                                                                      |
| portrait-bear   | Right-facing dialogue portrait               | 48x48 | neutral, annoyed                                                                                  |

## Woodland materials

| Key                   | Type                                   | Size    | Contract                                              |
| --------------------- | -------------------------------------- | ------- | ----------------------------------------------------- |
| forest-mid            | decorative backdrop                    | 720x600 | Bottom-left, y 600, repeat x                          |
| forest-shrub          | decorative backdrop                    | 48x48   | Bottom-left, y 600, repeat x                          |
| forest-tree           | decorative backdrop                    | 96x216  | Bottom-left, y 600, repeat none                       |
| ravine-mid            | decorative backdrop                    | 720x600 | Bottom-left, y 600, repeat x                          |
| ravine-rock           | decorative backdrop                    | 72x72   | Bottom-left, y 600, repeat none                       |
| tiles-woodland        | tileset, 12px cells, eight columns     | 96x84   | Four material families, 13 terrain tiles each         |
| woodland-far          | decorative backdrop                    | 720x600 | Bottom-left, y 600, repeat x                          |
| woodland-gust-emitter | sprite, gust source at the ravine wall | 12x48   | Bottom-centre, 1x4, facing right; calm, warning, gust |
| woodland-gust-stream  | sprite, repeated gust pulse            | 48x48   | Band bottom, repeats x; pulse                         |
| woodland-sky          | decorative backdrop                    | 48x600  | Bottom-left, y 600, repeat x                          |

## Home city materials

| Key                   | Type                               | Size    | Contract                                                      |
| --------------------- | ---------------------------------- | ------- | ------------------------------------------------------------- |
| homecity-awning       | decorative backdrop                | 96x36   | Bottom-left, y 600, repeat none                               |
| homecity-awning-ledge | sprite, retracting awning ledge    | 96x36   | Bottom-centre, 8x3; out, warning, retracted, extending (once) |
| homecity-far          | decorative backdrop                | 720x600 | Bottom-left, y 600, repeat x                                  |
| homecity-sky          | decorative backdrop                | 48x600  | Bottom-left, y 600, repeat x                                  |
| neighbourhood-mid     | decorative backdrop                | 720x600 | Bottom-left, y 600, repeat x                                  |
| neighbourhood-wall    | decorative backdrop                | 48x180  | Bottom-left, y 600, repeat x                                  |
| outskirts-mid         | decorative backdrop                | 720x600 | Bottom-left, y 600, repeat x                                  |
| outskirts-wall        | decorative backdrop                | 48x144  | Bottom-left, y 600, repeat x                                  |
| tiles-homecity        | tileset, 12px cells, eight columns | 96x84   | Four material families, 13 terrain tiles each                 |

## Pebble pigeon

| Key               | Type                                | Size  | Tags                                                                                    |
| ----------------- | ----------------------------------- | ----- | --------------------------------------------------------------------------------------- |
| pigeon-antagonist | Pebble character; hit box 2,2,44,46 | 48x48 | idle, prepare, fly, drop, rest, frustration, swoop, prepare-air, anticipate-lift (once) |
| pigeon-poop       | White projectile; hit box 0,0,12,12 | 12x12 | idle                                                                                    |

## Industrial materials

| Key                          | Type                                          | Size    | Contract                                      |
| ---------------------------- | --------------------------------------------- | ------- | --------------------------------------------- |
| freight-crane-cable          | sprite, crane tether segment                  | 8x8     | Centred on the tether; cable, hook            |
| freight-crane-container      | sprite, crane container ledge                 | 72x36   | Bottom-centre, 6x3; idle                      |
| freight-gantry               | decorative backdrop                           | 144x192 | Bottom-left, y 600, no repeat                 |
| freight-gantry-rail          | decorative backdrop                           | 48x24   | Bottom-left, y 600, repeat x                  |
| freight-mid                  | repeating backdrop                            | 720x600 | Bottom-left, y 600, repeat x                  |
| industrial-far               | repeating backdrop                            | 720x600 | Bottom-left, y 600, repeat x                  |
| industrial-sky               | repeating backdrop                            | 48x600  | Bottom-left, y 600, repeat x                  |
| industrial-underwater-window | repeating opaque backdrop, tiles on both axes | 48x240  | Bottom-left, y 600, repeat x                  |
| tiles-industrial             | tileset, 12px cells, eight columns            | 96x84   | Four material families, 13 terrain tiles each |
| warehouse-loading-bay        | decorative closed loading bay                 | 120x144 | Bottom-left, y 600, no repeat                 |
| warehouse-mid                | repeating backdrop                            | 720x600 | Bottom-left, y 600, repeat x                  |
| warehouse-wall               | repeating backdrop                            | 48x240  | Bottom-left, y 600, repeat x                  |

## Raccoon antagonist

| Key                | Type                         | Size  | Tags                                                                              |
| ------------------ | ---------------------------- | ----- | --------------------------------------------------------------------------------- |
| raccoon-antagonist | character; hit box 2,2,44,46 | 48x48 | idle, climb, prepare, drop, rest, frustration, walk, rush, anticipate-lift (once) |

## Stage scenery variants

| Key                 | Type                                  | Size    | Contract                                    |
| ------------------- | ------------------------------------- | ------- | ------------------------------------------- |
| street-boundary-mid | repeating backdrop, low service roofs | 720x600 | Bottom-left y600, repeat x, middle distance |

## Stage scenery previews

Opaque 168x84 PNGs of the actual stages in `public/art/images/`, registered as manifest images. They are captures, not generator output: [`src/tools/stagePreviewCapture.ts`](../src/tools/stagePreviewCapture.ts) records each stage at its start camera (assembly 0, seed 1) as a verified 720x360 frame, resized once to 168x84 with nearest-neighbour sampling. Recapture a stage when its scenery changes.

| Key                          | Stage                  |
| ---------------------------- | ---------------------- |
| stage-preview-zone-1-stage-1 | street                 |
| stage-preview-zone-1-stage-2 | city-streets           |
| stage-preview-zone-1-stage-3 | city-boundary          |
| stage-preview-zone-2-stage-1 | warehouse-district     |
| stage-preview-zone-2-stage-2 | loading-yards          |
| stage-preview-zone-2-stage-3 | freight-terminal       |
| stage-preview-zone-3-stage-1 | farmland               |
| stage-preview-zone-3-stage-2 | country-lanes          |
| stage-preview-zone-3-stage-3 | river-crossing         |
| stage-preview-zone-4-stage-1 | forest-paths           |
| stage-preview-zone-4-stage-2 | deep-woods             |
| stage-preview-zone-4-stage-3 | ravine                 |
| stage-preview-zone-5-stage-1 | city-outskirts         |
| stage-preview-zone-5-stage-2 | back-streets           |
| stage-preview-zone-5-stage-3 | familiar-neighbourhood |
| stage-preview-zone-6-stage-1 | lobby                  |
| stage-preview-zone-6-stage-2 | restaurant             |
| stage-preview-zone-6-stage-3 | pool                   |
| stage-preview-zone-6-stage-4 | spa                    |
| stage-preview-zone-6-stage-5 | residential-floors     |
| stage-preview-zone-6-stage-6 | penthouse              |

## Woodland species and fauna

| Key                   | Type                                                     | Size    | Contract                                       |
| --------------------- | -------------------------------------------------------- | ------- | ---------------------------------------------- |
| background-deer       | retained reference; idle 2x900ms, graze 4x300ms, looping | 32x24   | no hitbox                                      |
| background-deer-large | decorative sprite; idle 4 frames, graze 8                | 216x144 | flat zone-fauna paint; planted feet, no hitbox |
| background-swallow    | decorative sprite; flight 4x120ms, looping               | 144x96  | centre 72,48; flat zone-fauna paint; no hitbox |
| forest-mid-birch      | repeating backdrop                                       | 720x600 | bottom-left y600, repeat x                     |
| forest-mid-conifers   | repeating backdrop                                       | 720x600 | bottom-left y600, repeat x                     |
| woodland-far-conifers | repeating backdrop                                       | 720x600 | bottom-left y600, repeat x                     |

## Animated background flora

| Key              | Type                                     | Size  | Contract  |
| ---------------- | ---------------------------------------- | ----- | --------- |
| background-reeds | decorative sprite; sway 4x300ms, looping | 24x24 | no hitbox |

## Room entrance buildings

Static outdoor facades from `art/tools/roomBuildings.ts`, with a transparent 60x84 opening at 60,96. Bottom-left anchor, default y 600, repeat none; no collision, animation or lights. Place on the door's world plane and local ground. Indoor entrances reuse themed wall skins.

| Key                          | Size    | Opening     |
| ---------------------------- | ------- | ----------- |
| room-building-blue-cityscape | 180x180 | 60,96,60,84 |
| room-building-countryside    | 180x180 | 60,96,60,84 |
| room-building-home-city      | 180x180 | 60,96,60,84 |
| room-building-industrial     | 180x180 | 60,96,60,84 |
| room-building-woodland       | 180x180 | 60,96,60,84 |
