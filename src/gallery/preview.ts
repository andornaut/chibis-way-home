import {
  advanceWidth,
  type BitmapFont,
  laidGlyphs,
} from "@andornaut/game-kit/runtime/text/bitmapFont";

export interface Crop {
  readonly h: number;
  readonly w: number;
  readonly x: number;
  readonly y: number;
}

export function fontPreview(
  font: BitmapFont,
  cropOf: (char: string) => Crop | undefined,
  lines: readonly string[],
) {
  const glyphs = lines.flatMap((line, row) =>
    laidGlyphs(font, 1, line).flatMap(({ char, ink }) => {
      const crop = cropOf(char),
        glyph = font.glyphs.get(char);
      return crop && glyph && ink
        ? [{ crop, x: ink.left, y: row * font.lineHeight + glyph.yOffset }]
        : [];
    }),
  );
  const left = Math.min(0, ...glyphs.map(({ x }) => x));
  const top = Math.min(0, ...glyphs.map(({ y }) => y));
  return {
    glyphs: glyphs.map((glyph) => ({ ...glyph, x: glyph.x - left, y: glyph.y - top })),
    height:
      Math.max(font.lineHeight * lines.length, ...glyphs.map(({ crop, y }) => y + crop.h)) - top,
    width:
      Math.max(
        1,
        ...lines.map((line) => advanceWidth(font, 1, line)),
        ...glyphs.map(({ crop, x }) => x + crop.w),
      ) - left,
  };
}
