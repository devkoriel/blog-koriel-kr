/** What a result says about the post it found. */
export interface PagefindResultData {
  /** The address of the post as Pagefind names it, with a slash at the end. */
  url: string;
  /** Words around the match, the matched ones in <mark>. */
  excerpt: string;
  /** The title, and the tag and the language that the post page sets. */
  meta: Readonly<Partial<Record<string, string>>>;
}

/** A result of a search. Its data loads only when asked for. */
export interface PagefindResult {
  data(): Promise<PagefindResultData>;
}

export interface PagefindResponse {
  results: readonly PagefindResult[];
}

/** The part of the Pagefind API that the site uses. */
export interface Pagefind {
  options(options: { excerptLength: number }): Promise<void>;
  init(): Promise<void>;
  /** Resolves to null when a later call has taken this one's place. */
  debouncedSearch(
    term: string,
    options: object,
    timeoutMs: number
  ): Promise<PagefindResponse | null>;
}

/** The search index, or the code that reads it, could not be loaded. */
export class SearchUnavailableError extends Error {
  constructor(cause: unknown) {
    super("The search index could not be loaded.", { cause });
    this.name = "SearchUnavailableError";
  }
}

/** Written by `pagefind --site dist` after the build. */
const PAGEFIND_URL = "/pagefind/pagefind.js";
/** How many words of a post a result shows around the match. */
const EXCERPT_LENGTH = 24;

let loading: Promise<Pagefind> | undefined;

/**
 * Loads Pagefind once for the page. A failure is kept too, so the search
 * says the same thing each time it opens, until the page is loaded again.
 */
export function loadPagefind(): Promise<Pagefind> {
  loading ??= (async () => {
    try {
      const pagefind = (await import(
        /* @vite-ignore */ PAGEFIND_URL
      )) as Pagefind;
      await pagefind.options({ excerptLength: EXCERPT_LENGTH });
      await pagefind.init();
      return pagefind;
    } catch (error: unknown) {
      throw new SearchUnavailableError(error);
    }
  })();
  return loading;
}
