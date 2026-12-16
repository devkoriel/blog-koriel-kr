import { readFileSync } from "node:fs";
import { XMLParser } from "fast-xml-parser";
import { parse } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { loadPublishedPosts } from "../content/scan";
import { loadMain, ORIGIN, readDist } from "./site";

interface AtomLink {
  "@_href": string;
  "@_rel": string;
  "@_type": string;
}

interface FeedItem {
  link: string;
  guid: { "#text": string; "@_isPermaLink": string };
  description: string;
  "content:encoded"?: string;
  "dc:creator"?: string;
}

interface Feed {
  rss: {
    "@_xmlns:atom"?: string;
    "@_xmlns:dc"?: string;
    channel: { language?: string; "atom:link"?: AtomLink; item: FeedItem[] };
  };
}

const ATOM = "http://www.w3.org/2005/Atom";
const DUBLIN_CORE = "http://purl.org/dc/elements/1.1/";
const AUTHOR = "Jinsoo Heo";
/** An address that starts at the root, which a feed reader cannot resolve. */
const ROOT_RELATIVE = /\b(?:src|href|srcset|poster)="\/(?!\/)/;
/** What a post page adds for its readers, and a feed has no use for. */
const PAGE_CONTROLS = /heading-anchor|code-copy/;
/**
 * The guids of the feed before the redesign, taken from the live feed. Feed
 * readers tell items apart by them, so readers already hold these.
 */
const LEGACY_GUIDS = readFileSync(
  new URL("../fixtures/legacy-feed-guids.txt", import.meta.url),
  "utf8"
)
  .trim()
  .split("\n");

function loadFeed(): Feed {
  const parser = new XMLParser({
    ignoreAttributes: false,
    isArray: name => name === "item",
  });
  return parser.parse(readDist("rss.xml")) as Feed;
}

describe("the feed", () => {
  it("channel has language ko and an atom self link", () => {
    const { rss } = loadFeed();

    expect(rss["@_xmlns:atom"]).toBe(ATOM);
    expect(rss.channel.language).toBe("ko");
    expect(rss.channel["atom:link"]).toEqual({
      "@_href": `${ORIGIN}/rss.xml`,
      "@_rel": "self",
      "@_type": "application/rss+xml",
    });
  });

  it("items carry full content with absolute URLs and dc:creator", () => {
    const { rss } = loadFeed();
    const items = rss.channel.item;

    const failures = items.flatMap(item => {
      const content = item["content:encoded"] ?? "";
      const text = parse(content).text.trim();
      return [
        text.length <= item.description.length && "no more than its summary",
        ROOT_RELATIVE.test(content) && "an address from the root",
        PAGE_CONTROLS.test(content) && "a heading anchor or a copy button",
        item["dc:creator"] !== AUTHOR && `dc:creator ${item["dc:creator"]}`,
      ]
        .filter(problem => typeof problem === "string")
        .map(problem => `${item.link}: ${problem}`);
    });

    expect(rss["@_xmlns:dc"]).toBe(DUBLIN_CORE);
    expect(items.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  // A new guid makes every feed reader list the post again as unread.
  it("every item keeps the guid that the feed has always given it", () => {
    const items = loadFeed().rss.channel.item;
    const guids = new Set(items.map(item => item.guid["#text"]));

    // The guid is the post's address with the slash it used to end in. The
    // site no longer serves that address, so the guid is not a link.
    const changed = items
      .filter(
        ({ link, guid }) =>
          guid["#text"] !== `${link}/` || guid["@_isPermaLink"] !== "false"
      )
      .map(({ link, guid }) => `${link}: ${JSON.stringify(guid)}`);

    expect(LEGACY_GUIDS.filter(guid => !guids.has(guid))).toEqual([]);
    expect(changed).toEqual([]);
  });

  it("each item has the images of its post, at absolute addresses", () => {
    const content = new Map(
      loadFeed().rss.channel.item.map(item => [
        item.link,
        item["content:encoded"] ?? "",
      ])
    );

    const failures = loadPublishedPosts().flatMap(post => {
      const html = content.get(`${ORIGIN}/posts/${post.id}`);
      if (html === undefined) return [`${post.id}: no item`];
      const onPage = loadMain(`/posts/${post.id}`)
        .querySelectorAll(".app-prose img")
        .map(image => new URL(image.getAttribute("src") ?? "", ORIGIN).href);
      const inFeed = parse(html)
        .querySelectorAll("img")
        .map(image => image.getAttribute("src"));
      return JSON.stringify(inFeed) === JSON.stringify(onPage)
        ? []
        : [`${post.id}: ${JSON.stringify(inFeed)} in the feed`];
    });

    expect(failures).toEqual([]);
  });
});
