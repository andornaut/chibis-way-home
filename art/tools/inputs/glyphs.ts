import { playerCodePoints } from "../../../src/ui/chrome/uiFontCodePoints.ts";

const PRINTABLE_ASCII = Array.from({ length: 95 }, (_, index) => index + 0x20);

export function servedFontCodePoints(): readonly number[] {
  return [...new Set([...PRINTABLE_ASCII, ...playerCodePoints()])].sort(
    (left, right) => left - right,
  );
}

// Track the glyph set for authored strings. Producer code, fonts and tooling are raw inputs.
export const servedFontGlyphInput = {
  paths: [
    "src/data/achievements.ts",
    "src/data/characters.ts",
    "src/data/crashText.ts",
    "src/data/dev.ts",
    "src/data/dialogues.ts",
    "src/data/text.ts",
    "src/data/zones.ts",
  ],
  read: () => JSON.stringify(servedFontCodePoints()),
} as const;
