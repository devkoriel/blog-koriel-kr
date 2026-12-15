import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const BLOG_DIR = fileURLToPath(
  new URL("../../src/data/blog/", import.meta.url)
);

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;

/** The one date form the posts use: ISO 8601 in UTC. */
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** What `src/content.config.ts` gives a post that names no tags. */
const DEFAULT_TAGS = ["others"];

/** A post as it sits in `src/data/blog`. */
export interface SourcePost {
  /** The file name without `.md`. It is also the post's URL slug. */
  id: string;
  frontmatter: Record<string, unknown>;
  /** The Markdown after the frontmatter. */
  body: string;
  /** The line of the file on which `body` starts. */
  bodyLine: number;
}

/** A post the site publishes, with its dates parsed. */
export interface PublishedPost extends SourcePost {
  published: Date;
  modified?: Date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readPost(fileName: string): SourcePost {
  const source = readFileSync(path.join(BLOG_DIR, fileName), "utf8");
  const match = FRONTMATTER.exec(source);
  if (!match) throw new Error(`${fileName} does not start with frontmatter.`);

  const frontmatter: unknown = parse(match[1]);
  if (!isRecord(frontmatter)) {
    throw new Error(`${fileName}: the frontmatter is not a mapping.`);
  }

  return {
    id: fileName.slice(0, -".md".length),
    frontmatter,
    body: source.slice(match[0].length),
    bodyLine: match[0].split("\n").length,
  };
}

/** Every Markdown file under `src/data/blog`, as a path relative to it. */
export function listMarkdownFiles(): string[] {
  return readdirSync(BLOG_DIR, { recursive: true, encoding: "utf8" })
    .filter(file => file.endsWith(".md"))
    .map(file => file.split(path.sep).join("/"))
    .sort();
}

/** Every post in `src/data/blog`. A file starting with `_` is not a post. */
export function loadPosts(): SourcePost[] {
  return readdirSync(BLOG_DIR)
    .filter(name => name.endsWith(".md") && !name.startsWith("_"))
    .sort()
    .map(readPost);
}

/** The tags of a post, or the site's default tag when it names none. */
export function postTags(post: SourcePost): string[] {
  const { tags } = post.frontmatter;
  if (tags === undefined || tags === null) return [...DEFAULT_TAGS];
  if (
    !Array.isArray(tags) ||
    !tags.every((tag): tag is string => typeof tag === "string")
  ) {
    throw new Error(
      `${post.id}: tags must be a list of text, got ${JSON.stringify(tags)}.`
    );
  }
  return tags;
}

/** `<id>.md:<line>` for a line of a post's body, as an editor counts lines. */
export function locate(post: SourcePost, line: number): string {
  return `${post.id}.md:${post.bodyLine + line - 1}`;
}

function readDate(post: SourcePost, field: string): Date | undefined {
  const value = post.frontmatter[field];
  if (value === undefined || value === null) return undefined;
  // YAML 1.2 leaves a timestamp as a string. Any other form could be read
  // differently here than by Astro, so it is refused.
  if (typeof value !== "string" || !ISO_UTC.test(value)) {
    throw new Error(
      `${post.id}: ${field} must be ISO 8601 in UTC, got ${String(value)}.`
    );
  }
  return new Date(value);
}

/**
 * The posts the site publishes, newest first by publish date and then by id:
 * the order every list on the site must follow. It is worked out here on its
 * own, so that a mistake in `src` cannot make a test agree with it.
 */
export function loadPublishedPosts(): PublishedPost[] {
  return loadPosts()
    .filter(post => post.frontmatter.draft !== true)
    .map(post => {
      const published = readDate(post, "pubDatetime");
      if (!published) throw new Error(`${post.id} has no pubDatetime.`);
      return { ...post, published, modified: readDate(post, "modDatetime") };
    })
    .sort(
      (a, b) =>
        b.published.getTime() - a.published.getTime() || (a.id < b.id ? -1 : 1)
    );
}

/** What `scanBody` finds in the Markdown of a post. Lines count from 1. */
export interface ScannedBody {
  /** `#` headings outside fences. The `===` and `---` forms are not seen. */
  headings: { depth: number; line: number }[];
  /** Fenced code blocks, by the line each opens on. */
  fences: { lang: string; line: number; closed: boolean }[];
  /** Inline images outside fences. */
  images: { alt: string; src: string; title?: string; line: number }[];
  /** The lines with fenced code blanked, so index + 1 is the line number. */
  outsideFences: string[];
}

// Any indentation and any block-quote markers may come first, so that a
// fence inside a list item or a quote is seen too.
const FENCE = /^[ \t>]*(`{3,}|~{3,})(.*)$/;
// A heading may open a list item or a block quote: "- ### Title", "> # Title".
const HEADING =
  /^(?: {0,3}(?:>[ \t]?|(?:[-*+]|\d{1,9}[.)])[ \t]+))* {0,3}(#{1,6})(?:[ \t]|$)/;
// ![alt](src "title"): the src may sit in <...> or hold one level of (...).
const IMAGE =
  /!\[((?:\\.|[^\]\\])*)\]\(\s*(?:<([^>]*)>|((?:\\.|[^\s()\\]|\((?:\\.|[^\s()\\])*\))*))(?:\s+(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'))?\s*\)/g;
const ESCAPED_PUNCTUATION = /\\([!-/:-@[-`{-~])/g;

const unescape = (text: string): string =>
  text.replace(ESCAPED_PUNCTUATION, "$1");

interface OpenFence {
  marker: string;
  lang: string;
  line: number;
}

/** The fence that a line opens, if it opens one. */
function fenceOpenedBy(text: string, line: number): OpenFence | undefined {
  const match = FENCE.exec(text);
  if (!match) return undefined;
  const [, marker, info] = match;
  // Backticks later on the line make it inline code, not a fence.
  if (marker.startsWith("`") && info.includes("`")) return undefined;
  return { marker, lang: info.trim().split(/\s+/)[0], line };
}

function closesFence(text: string, open: OpenFence): boolean {
  const match = FENCE.exec(text);
  if (!match) return false;
  const [, marker, rest] = match;
  return (
    marker[0] === open.marker[0] &&
    marker.length >= open.marker.length &&
    rest.trim() === ""
  );
}

function imagesOn(text: string, line: number): ScannedBody["images"] {
  return [...text.matchAll(IMAGE)].map(match => {
    const title = match[4] ?? match[5];
    return {
      alt: unescape(match[1]),
      src: match[2] ?? unescape(match[3]),
      ...(title === undefined ? {} : { title: unescape(title) }),
      line,
    };
  });
}

/**
 * Finds the headings, code fences and images in the Markdown of a post. It
 * reads line by line and knows only the syntax the posts use, so it is a
 * guard for authors, not a Markdown parser.
 */
export function scanBody(body: string): ScannedBody {
  const scanned: ScannedBody = {
    headings: [],
    fences: [],
    images: [],
    outsideFences: [],
  };
  let open: OpenFence | undefined;

  for (const [index, text] of body.split(/\r?\n/).entries()) {
    const line = index + 1;

    if (open) {
      scanned.outsideFences.push("");
      if (closesFence(text, open)) {
        scanned.fences.push({ lang: open.lang, line: open.line, closed: true });
        open = undefined;
      }
      continue;
    }

    open = fenceOpenedBy(text, line);
    if (open) {
      scanned.outsideFences.push("");
      continue;
    }

    scanned.outsideFences.push(text);
    const heading = HEADING.exec(text);
    if (heading) scanned.headings.push({ depth: heading[1].length, line });
    scanned.images.push(...imagesOn(text, line));
  }

  if (open) {
    scanned.fences.push({ lang: open.lang, line: open.line, closed: false });
  }
  return scanned;
}

// A blank line, a rule, or a comment that the page does not show.
const SHOWS_NOTHING =
  /^\s*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,}|(?:_[ \t]*){3,}|<!--.*-->)?\s*$/;

/**
 * The headings that stand over nothing: the post ends, or a heading as
 * shallow or shallower comes next, with no text, image or code in between.
 * A deeper heading counts as content, because it opens a part of the section.
 */
export function emptySections(scanned: ScannedBody): ScannedBody["headings"] {
  const { headings, fences, outsideFences } = scanned;

  return headings.filter((heading, index) => {
    const next = headings.at(index + 1);
    if (next && next.depth > heading.depth) return false;

    const end = next ? next.line : outsideFences.length + 1;
    const hasCode = fences.some(
      fence => fence.line > heading.line && fence.line < end
    );
    const hasText = outsideFences
      .slice(heading.line, end - 1)
      .some(text => !SHOWS_NOTHING.test(text));
    return !hasCode && !hasText;
  });
}

// Inline code: a run of backticks up to the next run of the same length.
const CODE_SPAN = /(`+).*?\1/g;
// An autolink such as <https://example.com>, or an HTML tag.
const ANGLE_BRACKETS = /<[^<>\s][^<>]*>/g;
// The (target "title") of a link or an image.
const LINK_TARGET = /\]\([^)]*\)/g;
const BARE_URL = /(?:https?:\/\/|www\.)[^\s[\]]+/gi;
const HANGUL_THEN_PUNCTUATION = /\p{Script=Hangul}[\p{P}\p{S}]*$/u;

/**
 * The URLs that a line of Markdown leaves for the renderer to turn into
 * links, each with everything up to the next white space. A URL in a code
 * span or in `<...>` is left out, and so is the target of a link or an image.
 * A URL written as the text of a link counts, because Ghost exported its
 * autolinks that way.
 */
export function bareUrls(line: string): string[] {
  const visible = line
    .replace(CODE_SPAN, " ")
    .replace(ANGLE_BRACKETS, " ")
    .replace(LINK_TARGET, "] ");
  return visible.match(BARE_URL) ?? [];
}

/**
 * Whether a bare URL ends in Hangul, as "https://example.com에서" does. The
 * renderer cannot tell where such a URL stops, so the particle becomes part
 * of the link. Punctuation that closes the sentence after it does not count.
 */
export function endsInHangul(url: string): boolean {
  return HANGUL_THEN_PUNCTUATION.test(url);
}

const lettersOf = (text: string): string =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/** Percent-decodes a path. Text whose "%" encodes nothing comes back as it is. */
export function percentDecoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The last segment of a URL path, decoded, without query or fragment. */
function fileNameOf(src: string): string {
  return percentDecoded(src.split(/[?#]/)[0].split("/").pop() ?? "");
}

/**
 * Why an alt text tells a reader nothing, when it does not: it is empty, or
 * it is one word that repeats the name of the file. Several words that match
 * the file name pass, because a file can be named after what it shows.
 */
export function altProblem(image: {
  alt: string;
  src: string;
}): "empty" | "file name" | undefined {
  const alt = image.alt.trim();
  const letters = lettersOf(alt);
  if (letters === "") return "empty";
  if (/\s/.test(alt)) return undefined;

  const fileName = fileNameOf(image.src);
  const stem = fileName.replace(/\.[^.]*$/, "");
  return [fileName, stem].some(name => lettersOf(name) === letters)
    ? "file name"
    : undefined;
}
