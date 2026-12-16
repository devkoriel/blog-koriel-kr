/**
 * How far into a post, in characters, an image may start and still be what
 * the reader sees first. Past this, the opening screen is text.
 */
const OPENING_CHARS = 100;

/** The first image of a Markdown text, with its address in the first group. */
const FIRST_IMAGE = /!\[[^\]]*\]\(\s*([^\s)]+)/;

/** An address on this site, from its root: `/images/a.webp`, not `//host/a`. */
const fromSiteRoot = (address: string): boolean =>
  address.startsWith("/") && !address.startsWith("//");

/**
 * The address of the image that a post opens with, as the Markdown writes it,
 * for the page to ask for early. Undefined when the post opens with text, or
 * when its first image is on another site or beside the post: only the first
 * image loads early, and only a file in `public/` keeps its address.
 */
export function leadImage(body: string): string | undefined {
  const match = FIRST_IMAGE.exec(body);
  if (!match || match.index > OPENING_CHARS) return undefined;

  const address = match[1];
  return fromSiteRoot(address) ? address : undefined;
}
