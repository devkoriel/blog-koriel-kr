import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

const BLOG_DIR = fileURLToPath(
  new URL("../../src/data/blog/", import.meta.url)
);

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/;

/** The one date form the posts use: ISO 8601 in UTC. */
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

/** A post as it sits in `src/data/blog`. */
export interface SourcePost {
  /** The file name without `.md`. It is also the post's URL slug. */
  id: string;
  frontmatter: Record<string, unknown>;
  /** The Markdown after the frontmatter. */
  body: string;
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
  };
}

/** Every post in `src/data/blog`. A file starting with `_` is not a post. */
export function loadPosts(): SourcePost[] {
  return readdirSync(BLOG_DIR)
    .filter(name => name.endsWith(".md") && !name.startsWith("_"))
    .sort()
    .map(readPost);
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
