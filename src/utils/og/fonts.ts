import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Font } from "satori";

/** Where the fonts of the social cards are kept, from the root of the repo. */
const FONT_DIR = "src/assets/og-fonts";

/**
 * The fonts of the cards. Satori falls back through them in this order, so
 * Geist draws Latin, Pretendard draws Hangul and Geist Mono the mono lines.
 */
const FONT_FILES = [
  { name: "Geist", file: "Geist-SemiBold.woff", weight: 600 },
  { name: "Pretendard", file: "Pretendard-SemiBold.subset.woff", weight: 600 },
  { name: "Geist Mono", file: "GeistMono-Regular.woff", weight: 400 },
] as const;

let loading: Promise<Font[]> | undefined;

/**
 * Reads the fonts from the repo, once a build. Every card gets the same
 * array, and satori keeps what it learns about the fonts by that array.
 */
export function loadOgFonts(): Promise<Font[]> {
  loading ??= Promise.all(
    FONT_FILES.map(async ({ name, file, weight }) => ({
      name,
      data: await readFile(path.resolve(FONT_DIR, file)),
      weight,
      style: "normal" as const,
    }))
  );
  return loading;
}
