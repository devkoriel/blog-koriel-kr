/** What the status line says before the reader has typed anything. */
export const TYPE_TO_SEARCH = "Type to search.";
/** While the index loads, or a search runs. */
export const SEARCHING = "Searching.";
/** When the index cannot be loaded. */
export const UNAVAILABLE = "Search is unavailable right now.";
/**
 * The same, under `astro dev`. Only the built site has an index, and
 * `pnpm preview` serves it.
 */
export const INDEX_MISSING =
  "Search needs the built index. Run pnpm build, then pnpm preview.";

/**
 * What the status line says of a search that found `total` posts and lists
 * `shown` of them.
 */
export function matchStatus(total: number, shown: number): string {
  if (total === 0) return "No posts match.";
  const found = total === 1 ? "1 post matches." : `${total} posts match.`;
  return shown < total ? `${found} Showing the first ${shown}.` : found;
}
