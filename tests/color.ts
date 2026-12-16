const HEX_COLOR = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

/** The red, green and blue of a "#rrggbb" color, each from 0 to 255. */
function channelsOf(color: string): number[] {
  const match = HEX_COLOR.exec(color);
  if (!match) throw new Error(`Not a #rrggbb color: ${color}`);
  return match.slice(1).map(pair => parseInt(pair, 16));
}

/** The relative luminance of a color, from 0 to 1, as WCAG defines it. */
export function luminance(color: string): number {
  const [red, green, blue] = channelsOf(color).map(channel => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** The contrast of two colors, from 1 to 21, as WCAG defines it. */
export function contrastRatio(one: string, other: string): number {
  const [lighter, darker] = [luminance(one), luminance(other)].sort(
    (a, b) => b - a
  );
  return (lighter + 0.05) / (darker + 0.05);
}
