import { XMLParser } from "fast-xml-parser";
import { NodeType, type HTMLElement, type Node } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { loadPublishedPosts, postTags } from "../content/scan";
import {
  existsInDist,
  linkedPostSlugs,
  loadMain,
  ORIGIN,
  postSlugOf,
  readDist,
} from "./site";

interface FeedItem {
  link: string;
  pubDate: string;
}

type Feed = { rss: { channel: { item: FeedItem[] } } };

interface ArchiveEntry {
  id: string;
  year: number;
  month: string;
}

const TIME_ZONE = "Asia/Seoul";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const posts = loadPublishedPosts();
const allIds = posts.map(post => post.id);
const knownIds = new Set(allIds);

/** The id of the post a link points at, or undefined for any other link. */
function knownPostId(href: string): string | undefined {
  const id = postSlugOf(href);
  return id !== undefined && knownIds.has(id) ? id : undefined;
}

const isDefined = <T>(value: T | undefined): value is T => value !== undefined;

/** Ids of the posts an element links to, in document order, each once. */
function linkedPostIds(root: HTMLElement): string[] {
  return linkedPostSlugs(root).filter(slug => knownIds.has(slug));
}

/** The posts on every page of a list: `<base>`, `<base>/2` and so on. */
function listedPostIds(basePath: string): string[] {
  const ids: string[] = [];
  for (let page = 1; ; page++) {
    const pagePath = page === 1 ? basePath : `${basePath}/${page}`;
    if (!existsInDist(pagePath)) return ids;
    ids.push(...linkedPostIds(loadMain(pagePath)));
  }
}

/** The page that /tags links to for each tag, by the name it shows. */
function tagPagesByName(): Map<string, string> {
  const links = loadMain("/tags").querySelectorAll('a[href^="/tags/"]');
  return new Map(
    links.map(link => [
      link.text.replace(/^\s*Tag:\s*/, "").trim(),
      new URL(link.getAttribute("href") ?? "", ORIGIN).pathname,
    ])
  );
}

/**
 * Every post link in the archive with the year and month label above it.
 * Labels are found by their text, whatever element holds them.
 */
function archiveEntries(root: HTMLElement): ArchiveEntry[] {
  const entries: ArchiveEntry[] = [];
  const seen = new Set<string>();
  let year = Number.NaN;
  let month = "";

  const visit = (node: Node): void => {
    if (node.nodeType === NodeType.TEXT_NODE) {
      const text = node.text.trim();
      if (/^\d{4}$/.test(text)) {
        year = Number(text);
        month = "";
      } else if (MONTH_NAMES.includes(text)) {
        month = text;
      }
      return;
    }
    if (node.nodeType !== NodeType.ELEMENT_NODE) return;

    const element = node as HTMLElement;
    const id =
      element.tagName === "A"
        ? knownPostId(element.getAttribute("href") ?? "")
        : undefined;
    if (id !== undefined && !seen.has(id)) {
      seen.add(id);
      entries.push({ id, year, month });
    }
    element.childNodes.forEach(visit);
  };

  visit(root);
  return entries;
}

function feedItems(): FeedItem[] {
  const parser = new XMLParser({ isArray: tagName => tagName === "item" });
  const feed = parser.parse(readDist("rss.xml")) as Feed;
  return feed.rss.channel.item;
}

function seoulYearAndMonth(date: Date): { year: number; month: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "long",
  }).formatToParts(date);
  const read = (type: "year" | "month"): string =>
    parts.find(part => part.type === type)?.value ?? "";

  return { year: Number(read("year")), month: read("month") };
}

function expectOrder(actual: string[], expected: string[]): void {
  expect(expected.length, "nothing to compare with").toBeGreaterThan(0);
  expect(actual).toEqual(expected);
}

describe("post order in the built site", () => {
  it("the posts pages list every post, newest first", () => {
    expectOrder(listedPostIds("/posts"), allIds);
  });

  it("every tag has its own pages, which list its posts newest first", () => {
    const pages = tagPagesByName();
    const names = [...new Set(posts.flatMap(postTags))];

    const failures = names.flatMap(name => {
      const page = pages.get(name);
      if (page === undefined) return [`${name}: /tags does not link to it`];

      const tagged = posts
        .filter(post => postTags(post).includes(name))
        .map(post => post.id);
      const listed = listedPostIds(page);
      return listed.join() === tagged.join()
        ? []
        : [`${name} at ${page}: lists ${listed.join()}, has ${tagged.join()}`];
    });

    expect(names.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
    // And no page for a tag that no post has.
    expect([...pages.keys()].sort()).toEqual([...names].sort());
  });

  it("the archive files every post, newest first, under its Seoul month", () => {
    const expected = posts.map(post => ({
      id: post.id,
      ...seoulYearAndMonth(post.published),
    }));

    expect(expected.length).toBeGreaterThan(0);
    expect(archiveEntries(loadMain("/archives"))).toEqual(expected);
  });

  it("the feed lists every post, newest first", () => {
    // An item that is not a known post keeps its link, so it shows up below.
    const items = feedItems().map(({ link }) => knownPostId(link) ?? link);

    expectOrder(items, allIds);
  });

  it("feed items are dated by when the post was published", () => {
    const published = new Map(
      posts.map(post => [post.id, post.published.toISOString()])
    );

    const failures = feedItems()
      .filter(({ link, pubDate }) => {
        const expected = published.get(knownPostId(link) ?? "");
        return new Date(pubDate).toISOString() !== expected;
      })
      .map(({ link, pubDate }) => `${link}: ${pubDate}`);

    expect(failures).toEqual([]);
  });

  it("llms.txt lists every post, newest first", () => {
    const linkTargets = [
      ...readDist("llms.txt").matchAll(/\]\(([^)\s]+)\)/g),
    ].map(match => match[1]);

    expectOrder(linkTargets.map(knownPostId).filter(isDefined), allIds);
  });

  it("ai.txt names the five newest posts", () => {
    const newest = posts.slice(0, 5).map(post => post.frontmatter.title);

    expect(newest).toHaveLength(5);
    expect(readDist("ai.txt")).toContain(newest.join("; "));
  });
});
