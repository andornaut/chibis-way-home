import { readFileSync } from "node:fs";

import { type ManifestEntry, writeJson } from "./pixel.ts";

export const SECTIONS = ["fonts", "sprites", "data", "tilesets", "backdrops", "images"] as const;
const HAND_STAGES = [3, 3, 3, 3, 3, 6];

export const HAND_IMAGES = HAND_STAGES.flatMap((stages, zone) =>
  Array.from({ length: stages }, (_, stage) => `stage-preview-zone-${zone + 1}-stage-${stage + 1}`),
);
export const handImagePath = (key: string): string => `public/art/images/${key}.png`;
export const manifestFragmentPath = (set: string): string => `art/generated/manifest/${set}.json`;

function handEntry(key: string): ManifestEntry {
  const bytes = readFileSync(handImagePath(key));
  if (
    bytes.length < 24 ||
    bytes.toString("hex", 0, 8) !== "89504e470d0a1a0a" ||
    bytes.toString("ascii", 12, 16) !== "IHDR"
  ) {
    throw new Error(`Invalid stage preview PNG: ${handImagePath(key)}`);
  }
  return {
    key,
    png: `images/${key}.png`,
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

export function handManifestInput(): string {
  return JSON.stringify(HAND_IMAGES.map(handEntry));
}

export function writeManifest(fragmentSets: readonly string[], path: string): void {
  const sections = Object.fromEntries(
    SECTIONS.map((section) => [section, new Map<string, ManifestEntry>()]),
  );
  for (const key of HAND_IMAGES) {
    sections.images!.set(key, handEntry(key));
  }
  for (const set of fragmentSets) {
    const fragment = JSON.parse(readFileSync(manifestFragmentPath(set), "utf8")) as Record<
      string,
      ManifestEntry[]
    >;
    for (const [section, entries] of Object.entries(fragment)) {
      const target = Object.hasOwn(sections, section) ? sections[section] : undefined;
      if (!target || !Array.isArray(entries)) {
        throw new Error(`Invalid manifest section ${section} from ${set}`);
      }
      for (const entry of entries) {
        if (!entry || typeof entry.key !== "string" || target.has(entry.key)) {
          throw new Error(
            `Invalid or duplicate manifest entry ${section}/${entry?.key} from ${set}`,
          );
        }
        target.set(entry.key, entry);
      }
    }
  }
  writeJson(
    {},
    path,
    Object.fromEntries(
      SECTIONS.map((section) => [
        section,
        [...sections[section]!.values()].sort((a, b) =>
          a.key < b.key ? -1 : a.key > b.key ? 1 : 0,
        ),
      ]),
    ),
  );
}
