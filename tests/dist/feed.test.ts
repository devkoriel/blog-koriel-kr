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
