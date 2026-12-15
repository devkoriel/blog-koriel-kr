import { inspect } from "node:util";
import { toString } from "mdast-util-to-string";
// A relative import, because astro.config.ts loads this file before the
// "@/" alias exists.
import { readingMinutes } from "../utils/reading-time";

/** The frontmatter field that carries the minutes from the plugin to a page. */
const FIELD = "readingMinutes";

/** The part of the file that Astro's Markdown pipeline shares with plugins. */
interface MarkdownFile {
  data: { astro?: { frontmatter?: Record<string, unknown> } };
}

/**
 * Stores the reading time of a document, code blocks included, in its
 * frontmatter. Pages read it back with `readingMinutesOf`.
 */
export function remarkReadingTime(): (
  tree: unknown,
  file: MarkdownFile
) => void {
  return (tree, file) => {
    const frontmatter = file.data.astro?.frontmatter;
    if (!frontmatter) {
      throw new Error(
        "remarkReadingTime found no file.data.astro.frontmatter. It only runs inside Astro's Markdown pipeline."
      );
    }
    // Astro hands this same object to the page, so it is written in place.
    frontmatter[FIELD] = readingMinutes(toString(tree));
  };
}

/**
 * The minutes that `remarkReadingTime` stored for a rendered document. Pass
 * the `remarkPluginFrontmatter` that `render()` returns.
 *
 * Astro reuses a cached render when only a plugin changed, so a document can
 * arrive without the field. That stops the build here, where the page would
 * otherwise show no number.
 */
export function readingMinutesOf(frontmatter: Record<string, unknown>): number {
  const minutes = frontmatter[FIELD];
  if (
    typeof minutes !== "number" ||
    !Number.isInteger(minutes) ||
    minutes < 1
  ) {
    throw new Error(
      `Expected ${FIELD} to be a whole number of minutes from remarkReadingTime, but found ${inspect(minutes)}. ` +
        "A render cached from before a Markdown plugin changed causes this. " +
        "Clear it with --force: astro build --force, or astro dev --force."
    );
  }
  return minutes;
}
