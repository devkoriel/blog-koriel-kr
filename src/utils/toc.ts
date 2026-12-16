import { FOOTNOTES_HEADING_ID } from "@/markdown/rehype-english-labels";

/** A heading of a rendered post, as Astro reports it. */
export interface TocHeading {
  /** 1 for an h1, 2 for an h2 and so on. */
  depth: number;
  /** The id of the heading, without the `#`. */
  slug: string;
  text: string;
}

/** One line of a table of contents. */
export interface TocItem {
  slug: string;
  text: string;
}

/** A main section of a post with the parts under it. */
export interface TocSection extends TocItem {
  children: TocItem[];
}

/** The fewest sections for which a post gets a table of contents. */
const MIN_SECTIONS = 3;

const MAIN_DEPTH = 2;
const PART_DEPTH = 3;

/**
 * The table of contents of a post: its h2 headings, each with the h3 headings
 * under it. A post with fewer than three of them gets an empty table, since a
 * reader sees all of a short post at a glance. The heading that the renderer
 * puts above the footnotes is not a section of the post.
 */
export function buildToc(headings: readonly TocHeading[]): TocSection[] {
  const listed = headings.filter(
    ({ depth, slug }) =>
      (depth === MAIN_DEPTH || depth === PART_DEPTH) &&
      slug !== FOOTNOTES_HEADING_ID
  );
  if (listed.length < MIN_SECTIONS) return [];

  // An h3 that comes before any h2 has no section to go under.
  const firstMain = listed.findIndex(({ depth }) => depth === MAIN_DEPTH);
  const early = firstMain < 0 ? listed : listed.slice(0, firstMain);
  const rest = firstMain < 0 ? [] : listed.slice(firstMain);

  const sections = rest.reduce<TocSection[]>((done, { depth, slug, text }) => {
    const last = done.at(-1);
    if (depth === MAIN_DEPTH || !last) {
      return [...done, { slug, text, children: [] }];
    }
    const grown = { ...last, children: [...last.children, { slug, text }] };
    return [...done.slice(0, -1), grown];
  }, []);

  return [
    ...early.map(({ slug, text }) => ({ slug, text, children: [] })),
    ...sections,
  ];
}
