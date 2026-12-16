/** A run of the words of an excerpt, and whether they matched the query. */
export interface ExcerptPart {
  text: string;
  marked: boolean;
}

/** The tags Pagefind puts around the words that matched. */
const MARK_TAG = /<\/?mark>/;

/**
 * The address of a result as the site writes its own links: without the
 * slash that ends a folder, `index.html` or `.html`. A query and a fragment
 * stay, and the home page keeps its slash.
 */
export function normalizeResultUrl(url: string): string {
  const [, path = "", rest = ""] = /^([^?#]*)(.*)$/s.exec(url) ?? [];
  const clean = path
    .replace(/\/index\.html$/, "/")
    .replace(/\.html$/, "")
    .replace(/(.)\/$/, "$1");
  return clean + rest;
}

/**
 * The words of a Pagefind excerpt, split at its marks. Pagefind writes the
 * < and > of the text as entities and leaves the rest as the page has it,
 * so the parts are plain text, to be set as text and never as HTML.
 */
export function excerptParts(excerpt: string): ExcerptPart[] {
  return excerpt
    .split(MARK_TAG)
    .map((text, index) => ({
      text: text.replaceAll("&lt;", "<").replaceAll("&gt;", ">"),
      marked: index % 2 === 1,
    }))
    .filter(part => part.text !== "");
}
