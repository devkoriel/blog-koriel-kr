import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { postCard, siteCard } from "@/utils/og/cards";
import { loadOgFonts } from "@/utils/og/fonts";
import { OgGlyphError, renderOgPng } from "@/utils/og/render";
import { PNG_SIGNATURE, pngHeader } from "../png";

/** The first render parses the fonts, which can take a moment. */
const RENDER_TIMEOUT_MS = 30_000;
/** The dot grid puts a dot of the line color in the middle of each square. */
const GRID_STEP = 24;
const LINE_COLOR = "#262b35";
const BG_COLOR = "#0c0e13";
/** The left edge of the last whole square, right of where any text goes. */
const MARGIN_SQUARE = 1176;
/** Every card has an edge of the accent color this wide on its left. */
const EDGE_WIDTH = 8;
const ACCENT_COLOR = "#79c0ff";
/** The longest title on the site, which takes more than three lines. */
const LONG_TITLE =
  "Integrating ChatGPT with Slack using AWS API Gateway, Lambda, and Serverless Framework: A Step-by-Step Guide with Code Examples";

/** The color of every pixel of a PNG, as #rrggbb, by its position. */
async function colorsOf(
  png: Uint8Array
): Promise<{ height: number; colorAt(x: number, y: number): string }> {
  const { data, info } = await sharp(png)
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    height: info.height,
    colorAt(x, y) {
      const start = (y * info.width + x) * info.channels;
      const rgb = [...data.subarray(start, start + 3)];
      return `#${rgb.map(value => value.toString(16).padStart(2, "0")).join("")}`;
    },
  };
}

describe("social cards", () => {
  it("loads Geist, Pretendard and Geist Mono from the repo, once", async () => {
    const fonts = await loadOgFonts();
    expect(fonts.map(({ name, weight }) => [name, weight])).toEqual([
      ["Geist", 600],
      ["Pretendard", 600],
      ["Geist Mono", 400],
    ]);
    expect(await loadOgFonts()).toBe(fonts);
  });

  it(
    "renders a Korean title to a 1200x630 PNG",
    async () => {
      const png = await renderOgPng(
        postCard({
          title: "10년 차 개발자의 회고: 처음 5년",
          // A tag in Hangul sits in the line of mono text, and Geist Mono
          // has no Hangul.
          tags: ["생각", "career"],
          date: "2026-02-22",
        })
      );
      expect(pngHeader(png)).toEqual({
        signature: PNG_SIGNATURE,
        width: 1200,
        height: 630,
      });
    },
    RENDER_TIMEOUT_MS
  );

  it(
    "draws a dot of the line color every 24 px",
    async () => {
      const { height, colorAt } = await colorsOf(await renderOgPng(siteCard()));
      const rows = Array.from(
        { length: Math.floor(height / GRID_STEP) },
        (_, row) => row * GRID_STEP
      );
      // A dot sits where four pixels meet, so the pixel below and right of
      // the middle of a square is part of it, and the square's corner is not.
      const middles = rows.map(top =>
        colorAt(MARGIN_SQUARE + GRID_STEP / 2, top + GRID_STEP / 2)
      );
      const corners = rows.map(top => colorAt(MARGIN_SQUARE, top));
      expect(middles).toEqual(rows.map(() => LINE_COLOR));
      expect(corners).toEqual(rows.map(() => BG_COLOR));
    },
    RENDER_TIMEOUT_MS
  );

  it(
    "keeps the accent edge 8 px wide beside a long title",
    async () => {
      const png = await renderOgPng(
        postCard({ title: LONG_TITLE, tags: ["slack"], date: "2023-03-10" })
      );
      const { height, colorAt } = await colorsOf(png);
      // Halfway down, between two rows of dots.
      const y = Math.floor(height / 2);
      const row = Array.from({ length: EDGE_WIDTH + 1 }, (_, x) =>
        colorAt(x, y)
      );
      expect(row).toEqual([
        ...Array<string>(EDGE_WIDTH).fill(ACCENT_COLOR),
        BG_COLOR,
      ]);
    },
    RENDER_TIMEOUT_MS
  );

  it(
    "fails on glyphs no font covers",
    async () => {
      const rendering = renderOgPng(
        postCard({ title: "😀", tags: [], date: "2026-02-22" })
      );
      await expect(rendering).rejects.toBeInstanceOf(OgGlyphError);
      await expect(rendering).rejects.toMatchObject({ segment: "😀" });
    },
    RENDER_TIMEOUT_MS
  );
});
