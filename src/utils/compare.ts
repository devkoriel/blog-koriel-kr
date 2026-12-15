/**
 * Orders two pieces of text by their UTF-16 code units. `localeCompare` would
 * follow the locale of the machine that builds the site, so the same content
 * could come out in a different order on another machine.
 */
export function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
