---
title: Art pipeline
read-when: You add, regenerate, export or load an art asset
updated: 2026-12-26
---

## Current state

TypeScript generators in `art/tools/` draw the served art on Art Kit, except the captured stage previews and the hand-kept FPS icon. `make build` packs the game art into atlas pages; logos, app icons and the crash screen's bird stay separate files. `art-validation.json` records the inputs and outputs, and the build checks it. The steps are in [Pipeline](../../art/README.md#pipeline) and the file formats in [Export contracts](../../art/style-guide.md#export-contracts).

## Decisions

### Generators

- Change the generator, never its output: the generator's next `build` overwrites it ([Pipeline](../../art/README.md#pipeline)). Generators are TypeScript, run in the check container (cwh-0174).
- A new generator goes into `SETS` of `art/tools/build.ts` with its `OUTPUTS`, into `MANIFEST_PRODUCERS` when it registers manifest entries, into `TOOL_INPUTS` when it imports tools outside `SHARED_INPUTS` and into `NEEDS` when it reads another set's exports. `build.ts --check` fails on a file under the art and icon paths that no set, `STATIC` entry or captured stage preview claims, so that leftovers do not stay (cwh-0182, cwh-0262).
- Use Art Kit's drawing, sheet and font mechanisms instead of a local copy (cwh-0144); generators import only data and pure modules from `src/` and Game Kit (cwh-0231, [Pipeline](../../art/README.md#pipeline)).
- The Chibi Sans faces are subsets of Liberation Sans. They need another name, because the font licence reserves the original's name for unmodified versions (cwh-0258).
- The build and the coverage test take the characters from the same `playerCodePoints()`, so a new character outside printable ASCII in a player string fails `build.ts --check` until the faces are rebuilt (cwh-0258, [Pipeline](../../art/README.md#pipeline)).

### Atlas and formats

- The atlas packs each image whole, with its edge pixels repeated around it, so that sampling just past an edge does not show a neighbour (cwh-0007, `src/build/atlas/atlasLayout.ts`).
- A page is at most 2048 px a side, the texture size that mobile GPUs guarantee; a larger image fails the build (cwh-0296, `src/build/atlas/atlasLayout.ts`).
- Pages are lossless WebP with a content hash in the name (cwh-0007).
- The manifest's `once` list names the tags that play once; every other tag loops (cwh-0076).
- A tile's hit box is stored in the tileset's `hitboxes`; a hazard tile without one kills on its whole cell (cwh-0092, [Export contracts](../../art/style-guide.md#export-contracts)).
- New tags go after the existing ones, so that frame indices hold ([Animation](../../art/style-guide.md#animation)).
- Contact silhouettes are exported from the drawn frames, so a redrawn boss frame changes what kills (cwh-0133).
- Stage previews are 168 by 84 captures of the actual stages, not illustrations (cwh-0134). Take each at the game's own start camera, with assembly 0 and seed 1, and scale it once from 720 by 360 with nearest-neighbour sampling, so that a recapture shows what a player sees first (cwh-0265, [Single-stage preview capture](../../src/README.md#single-stage-preview-capture)).
- The favicon at 16 and 32 px is drawn natively, and the maskable icon keeps its subject inside the central 80% (cwh-0080).
- Assets are named after what the player sees; bosses use their species, such as `goose-antagonist` for Trixi (cwh-0125, `src/data/text.ts`).
