import type { ShikiConfig } from "@astrojs/markdown-remark";

type ShikiTransformer = NonNullable<ShikiConfig["transformers"]>[number];

/**
 * The colors of GitHub's light theme that are too faint for small text on
 * the gray of a code frame, and what takes their place: the same hue, a
 * step darker. With these, every color holds 4.5:1 on the frame and on the
 * tint of a marked line.
 */
const READABLE_LIGHT_COLORS: Readonly<Record<string, string>> = {
  // Comments, in the muted color of the site.
  "#6E7781": "#59636E",
  // Function names.
  "#8250DF": "#6639BA",
  // Keywords.
  "#CF222E": "#A40E26",
};

const LIGHT_COLOR = /(--shiki-light:)(#[0-9a-f]{6})/i;

/** The inline style of a token, with its light color made readable. */
export function readableStyle(style: string): string {
  return style.replace(LIGHT_COLOR, (whole, name: string, color: string) => {
    const readable = READABLE_LIGHT_COLORS[color.toUpperCase()];
    return readable ? `${name}${readable}` : whole;
  });
}

export function transformerReadableColors(): ShikiTransformer {
  return {
    name: "readable-colors",
    span(node) {
      const { style } = node.properties;
      if (typeof style !== "string") return;
      return {
        ...node,
        properties: { ...node.properties, style: readableStyle(style) },
      };
    },
  };
}
