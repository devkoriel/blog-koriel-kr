import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { parse, type HTMLElement } from "node-html-parser";

/**
 * The production origin, spelled out here so that a wrong constant in `src`
 * cannot make these tests agree with it.
 */
export const ORIGIN = "https://blog.koriel.kr";

const DIST = fileURLToPath(new URL("../../dist/", import.meta.url));

function assertBuilt(): void {
  if (!existsSync(path.join(DIST, "index.html"))) {
    throw new Error(`No build in ${DIST}. Run "pnpm build" first.`);
  }
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function isFile(rel: string): boolean {
  const full = path.join(DIST, rel);
  return existsSync(full) && statSync(full).isFile();
}

/** A URL path as a path inside dist: decoded, no slash at either end. */
function toRelative(pathname: string): string {
  return decodeURIComponent(pathname).replace(/^\/+|\/+$/g, "");
}

/** The HTML file that answers a page path, or null when there is none. */
function pageFile(pathname: string): string | null {
  const rel = toRelative(pathname);
  if (rel === "") return "index.html";
  return [`${rel}/index.html`, `${rel}.html`].find(isFile) ?? null;
}

/** Every file in the build, by its path relative to dist. */
export function listDistFiles(): string[] {
  assertBuilt();
  return walk(DIST)
    .map(full => path.relative(DIST, full).split(path.sep).join("/"))
    .sort();
}

/** Every HTML page in the build with the path it is served at. */
export function listPages(): { path: string; file: string }[] {
  return listDistFiles()
    .filter(file => file.endsWith(".html"))
    .map(file => ({
      path:
        file === "index.html"
          ? "/"
          : `/${file.replace(/(\/index)?\.html$/, "")}`,
      file,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The parsed page served at `pathname`. Code blocks are parsed, not kept as text. */
export function loadPage(pathname: string): HTMLElement {
  assertBuilt();
  const file = pageFile(pathname);
  if (!file) throw new Error(`No page for ${pathname} in ${DIST}.`);
  return parse(readDist(file), {
    blockTextElements: { script: true, style: true },
  });
}

/** The `<main>` element of the page served at `pathname`. */
export function loadMain(pathname: string): HTMLElement {
  const main = loadPage(pathname).querySelector("main");
  if (!main) throw new Error(`${pathname} has no <main> element.`);
  return main;
}

/**
 * A script type that the browser runs: none, "module" or a JavaScript MIME
 * type. Any other type, such as JSON-LD, marks a block of data.
 */
const RUNNABLE_TYPE =
  /^(?:module|(?:text|application)\/(?:x-)?(?:java|ecma)script)?$/i;

/** Whether the browser runs a script element, rather than keeping it as data. */
export function isRunnableScript(script: HTMLElement): boolean {
  return RUNNABLE_TYPE.test(script.getAttribute("type")?.trim() ?? "");
}

/**
 * The last segment of a link to `/posts/<segment>` on this site, or undefined
 * for any other link. `/posts/2` fits too, so callers check for a known id.
 */
export function postSlugOf(href: string): string | undefined {
  const url = new URL(href, ORIGIN);
  if (url.origin !== ORIGIN) return undefined;
  return /^\/posts\/([^/]+)$/.exec(url.pathname)?.[1];
}

/**
 * The last segment of every `/posts/<segment>` link in an element, each once,
 * in document order. Callers keep the segments that are post ids.
 */
export function linkedPostSlugs(root: HTMLElement): string[] {
  const slugs = root
    .querySelectorAll("a[href]")
    .map(anchor => postSlugOf(anchor.getAttribute("href") ?? ""))
    .filter(slug => slug !== undefined);
  return [...new Set(slugs)];
}

/** A link to the page of a tag, as a list of tags shows it. */
export interface TagChip {
  /** The tag as the chip spells it, without the leading "#". */
  name: string;
  /** How many posts the chip says have the tag. */
  count: number;
  /** The path the chip links to, with nothing percent-encoded. */
  path: string;
}

/**
 * The tag chips in an element. A chip reads "#name 3 posts", or "#name 1 post"
 * for a single post. One that reads anything else is an error.
 */
export function tagChips(root: HTMLElement): TagChip[] {
  return root.querySelectorAll('a[href^="/tags/"]').map(link => {
    const text = link.text.replace(/\s+/g, " ").trim();
    const match = /^#(.+) (\d+) (posts?)$/.exec(text);
    if (!match) {
      throw new Error(`A tag chip reads "${text}", not "#name N posts".`);
    }

    const [, name, digits, noun] = match;
    const count = Number(digits);
    if ((count === 1) !== (noun === "post")) {
      throw new Error(`The tag chip "${text}" counts in the wrong number.`);
    }
    const href = link.getAttribute("href") ?? "";
    // A URL spells Hangul in percent escapes. A tag is compared as written.
    const path = decodeURIComponent(new URL(href, ORIGIN).pathname);
    return { name, count, path };
  });
}

/** The text of a file in dist, by its path relative to dist. */
export function readDist(rel: string): string {
  assertBuilt();
  return readFileSync(path.join(DIST, rel), "utf8");
}

/** The bytes of a file in dist, by its path relative to dist. */
export function readDistBytes(rel: string): Uint8Array {
  assertBuilt();
  return readFileSync(path.join(DIST, rel));
}

/**
 * True when the build has a page or a file for `pathname`. A trailing slash
 * is ignored here: tests that care about it check it on its own.
 */
export function existsInDist(pathname: string): boolean {
  assertBuilt();
  return pageFile(pathname) !== null || isFile(toRelative(pathname));
}

/**
 * The addresses on this site by which the pages name an image that they
 * show or preload, each once.
 */
export function imageAddresses(): string[] {
  const named = listPages().flatMap(({ path: pagePath }) => {
    const page = loadPage(pagePath);
    return [
      ...page
        .querySelectorAll("img[src]")
        .map(image => image.getAttribute("src")),
      ...page
        .querySelectorAll('link[rel="preload"][as="image"]')
        .map(link => link.getAttribute("href")),
    ];
  });
  const own = named.filter(
    (address): address is string =>
      address !== undefined && /^\/(?!\/)/.test(address)
  );
  return [...new Set(own)].sort();
}

/** What the search index holds for one page. */
export interface IndexedPage {
  /** The path that a search result links to. */
  url: string;
  /** The text that a search runs over. */
  content: string;
  /** What a result can show beside that text, such as the title. */
  meta: Record<string, string>;
}

/** The marker that Pagefind writes at the start of every file it packs. */
const PAGEFIND_MARKER = "pagefind_dcd";

/** Every page in the search index, as Pagefind stored it. */
export function indexedPages(): IndexedPage[] {
  assertBuilt();
  const dir = path.join(DIST, "pagefind", "fragment");
  return readdirSync(dir).map(name => {
    const packed = gunzipSync(readFileSync(path.join(dir, name)));
    const text = packed.toString("utf8");
    if (!text.startsWith(PAGEFIND_MARKER)) {
      throw new Error(`${name} is not a page of a Pagefind index.`);
    }
    return JSON.parse(text.slice(PAGEFIND_MARKER.length)) as IndexedPage;
  });
}
