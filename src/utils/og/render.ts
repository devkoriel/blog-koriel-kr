import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { loadOgFonts } from "./fonts";

/** A style as satori reads it: CSS properties, named in camelCase. */
export type OgStyle = Record<string, string | number>;

/**
 * An element as satori reads it, in the shape React would make. Satori types
 * its input with React's own types, which this site does not install.
 */
export interface SatoriNode {
  type: string;
  props: {
    style?: OgStyle;
    children?: SatoriChild | SatoriChild[];
    [attribute: string]: unknown;
  };
}

/** What an element holds: more elements, or text. */
export type SatoriChild = SatoriNode | string;

/** The size of a card, as Open Graph and X ask for it. */
const CARD_WIDTH = 1200;
const CARD_HEIGHT = 630;

/** Text on a card that none of the fonts can draw. */
export class OgGlyphError extends Error {
  readonly segment: string;

  constructor(segment: string) {
    super(
      `No font in src/assets/og-fonts can draw "${segment}". Change the ` +
        "text of the card, or add a font that has it to loadOgFonts."
    );
    this.name = "OgGlyphError";
    this.segment = segment;
  }
}

/**
 * Draws a card as a PNG. Text that no font can draw fails the build, so no
 * card goes out with a gap in its title.
 */
export async function renderOgPng(
  node: SatoriNode
): Promise<Uint8Array<ArrayBuffer>> {
  const svg = await satori(node, {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    fonts: await loadOgFonts(),
    loadAdditionalAsset: (_language, segment) =>
      Promise.reject(new OgGlyphError(segment)),
  });
  // Satori draws text as paths, so resvg needs no fonts of its own.
  const resvg = new Resvg(svg, { font: { loadSystemFonts: false } });
  return new Uint8Array(resvg.render().asPng());
}
