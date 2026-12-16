import {
  INDEX_MISSING,
  matchStatus,
  SEARCHING,
  TYPE_TO_SEARCH,
  UNAVAILABLE,
} from "./messages";
import { excerptParts, normalizeResultUrl } from "./normalize";
import { loadPagefind, type PagefindResultData } from "./pagefind";

/** How many results a search lists. */
const MAX_RESULTS = 8;
/** How long the reader has to stop typing before a search runs. */
const DEBOUNCE_MS = 200;
/** The key code of a key that an input method takes for its word. */
const COMPOSING_KEY_CODE = 229;

const OPTION_CLASS =
  "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-box px-3 py-2 text-ink-2 hover:bg-surface aria-selected:bg-surface aria-selected:outline-2 aria-selected:-outline-offset-2 aria-selected:outline-accent";
const TITLE_CLASS = "font-title text-ink";
const TAG_CLASS = "font-mono text-meta text-muted";
const EXCERPT_CLASS = "col-span-2 line-clamp-2 text-small";

export interface SearchControls {
  /** Puts the cursor in the search box. */
  focus(): void;
  /** Writes `query` into the box and searches for it. */
  setQuery(query: string): void;
}

export interface SearchOptions {
  /** Keeps the query in the address, as ?q=, on the page that is all search. */
  syncQuery: boolean;
}

/** Makes an element with a class and, if given, some text. */
function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Whether a key belongs to a word that an input method is composing. Safari
 * ends the composition before it sends the key, and marks the key only with
 * the legacy key code, which no newer property carries.
 */
function isComposing(event: KeyboardEvent): boolean {
  const { keyCode } = event as { keyCode?: number };
  return event.isComposing || keyCode === COMPOSING_KEY_CODE;
}

/** One result in the list: a link to the post, set as an option. */
function optionFor(data: PagefindResultData, id: string): HTMLAnchorElement {
  const option = element("a", OPTION_CLASS);
  option.id = id;
  option.href = normalizeResultUrl(data.url);
  option.tabIndex = -1;
  option.setAttribute("role", "option");
  option.setAttribute("aria-selected", "false");
  // The words of a result are in the language of its post.
  if (data.meta.lang) option.lang = data.meta.lang;

  // An option is named by all of its text, as a reader sees it, so the title
  // goes first.
  option.append(element("span", TITLE_CLASS, data.meta.title ?? data.url));
  if (data.meta.tag) {
    // A tag is one of the site's own words, in English.
    const tag = element("span", TAG_CLASS, data.meta.tag);
    tag.lang = "en";
    option.append(tag);
  }
  // The excerpt is text from the post: it goes in as text, never as markup.
  const excerpt = element("span", EXCERPT_CLASS);
  for (const { text, marked } of excerptParts(data.excerpt)) {
    excerpt.append(marked ? element("mark", "", text) : text);
  }
  option.append(excerpt);
  return option;
}

/**
 * Makes a search box work: its input, the status line under it and the
 * list of results, as an ARIA combobox. The cursor stays in the input, and
 * the arrow keys move the choice through the results.
 */
export function mountSearch(
  root: HTMLElement,
  { syncQuery }: SearchOptions
): SearchControls {
  const input = root.querySelector<HTMLInputElement>('input[type="search"]');
  const status = root.querySelector<HTMLElement>('[role="status"]');
  const list = root.querySelector<HTMLElement>('[role="listbox"]');
  if (!input || !status || !list) {
    throw new Error("A search box needs an input, a status and a listbox.");
  }

  const engine = loadPagefind();
  let failed = false;
  // Numbers the searches, so an older one never replaces a newer one's results.
  let ticket = 0;
  let options: HTMLAnchorElement[] = [];
  let chosen = -1;

  // A screen reader reads the status line out each time it is written.
  const say = (message: string): void => {
    if (status.textContent !== message) status.textContent = message;
  };

  const show = (results: readonly PagefindResultData[]): void => {
    options = results.map((data, index) =>
      optionFor(data, `${list.id}-${index}`)
    );
    list.replaceChildren(
      ...options.map(option => {
        const item = element("li", "");
        item.setAttribute("role", "none");
        item.append(option);
        return item;
      })
    );
    chosen = -1;
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", String(options.length > 0));
  };

  const choose = (index: number): void => {
    const option = options[index];
    if (!option) return;
    options[chosen]?.setAttribute("aria-selected", "false");
    option.setAttribute("aria-selected", "true");
    chosen = index;
    input.setAttribute("aria-activedescendant", option.id);
    option.scrollIntoView({ block: "nearest" });
  };

  const sayUnavailable = (): void => {
    show([]);
    say(import.meta.env.DEV ? INDEX_MISSING : UNAVAILABLE);
  };

  // Without the search code or the index nothing on this page can search,
  // and a reload tries again. A search that fails, as when one result does
  // not load, says so, and the next input searches again.
  const fail = (): void => {
    failed = true;
    sayUnavailable();
  };

  const keepInAddress = (term: string): void => {
    const url = new URL(location.href);
    if (term) url.searchParams.set("q", term);
    else url.searchParams.delete("q");
    history.replaceState(history.state, "", url);
  };

  const search = async (query: string): Promise<void> => {
    const mine = ++ticket;
    const term = query.trim();
    if (syncQuery) keepInAddress(term);
    if (failed) return;
    if (!term) {
      show([]);
      say(TYPE_TO_SEARCH);
      return;
    }
    say(SEARCHING);
    try {
      const pagefind = await engine;
      const response = await pagefind.debouncedSearch(term, {}, DEBOUNCE_MS);
      if (!response || mine !== ticket) return;
      const results = await Promise.all(
        response.results.slice(0, MAX_RESULTS).map(result => result.data())
      );
      if (mine !== ticket) return;
      show(results);
      say(matchStatus(response.results.length, results.length));
    } catch {
      if (mine === ticket) sayUnavailable();
    }
  };

  engine.catch(fail);
  input.addEventListener("input", () => void search(input.value));
  input.addEventListener("keydown", event => {
    if (isComposing(event)) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!options.length) return;
      event.preventDefault();
      // With nothing chosen, down goes to the first result and up to the last.
      const step = event.key === "ArrowDown" ? 1 : -1;
      const from = chosen < 0 && step < 0 ? 0 : chosen;
      choose((from + step + options.length) % options.length);
    } else if (event.key === "Enter") {
      const option = options[chosen] ?? options[0];
      if (!option) return;
      event.preventDefault();
      option.click();
    }
  });
  // What the reader typed before this code arrived.
  if (input.value) void search(input.value);

  return {
    focus: () => input.focus(),
    setQuery: query => {
      input.value = query;
      void search(query);
    },
  };
}
