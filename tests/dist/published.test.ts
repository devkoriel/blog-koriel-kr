import { XMLParser } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { loadPosts } from "../content/scan";
import { existsInDist, indexedPages, postSlugOf, readDist } from "./site";

type SitemapIndex = { sitemapindex: { sitemap: { loc: string }[] } };
type UrlSet = { urlset: { url: { loc: string }[] } };
type Feed = { rss: { channel: { item: { link: string }[] } } };

const parser = new XMLParser({
  isArray: tagName => ["item", "sitemap", "url"].includes(tagName),
});

/** The posts the feed lists, which are all the posts the site publishes. */
function feedSlugs(): Set<string | undefined> {
  const feed = parser.parse(readDist("rss.xml")) as Feed;
  return new Set(feed.rss.channel.item.map(({ link }) => postSlugOf(link)));
}

/** The posts that have a line in the sitemap. */
function sitemapSlugs(): Set<string | undefined> {
  const index = parser.parse(readDist("sitemap-index.xml")) as SitemapIndex;
  const locs = index.sitemapindex.sitemap.flatMap(({ loc }) => {
    const sitemap = parser.parse(
      readDist(new URL(loc).pathname.slice(1))
    ) as UrlSet;
    return sitemap.urlset.url.map(entry => entry.loc);
  });
  return new Set(locs.map(postSlugOf));
}

/** The posts that a search can find. Pagefind keeps their slashed paths. */
function searchSlugs(): Set<string | undefined> {
  return new Set(
    indexedPages().map(page => postSlugOf(page.url.replace(/\/$/, "")))
  );
}

// A post that is a draft, or is dated more than the margin ahead, stays off
// the lists and the feed until a build after its time. Nothing else may
// publish it before then.
describe("a post that the lists leave out", () => {
  it("has no page, no card, no line in the sitemap and no search entry", () => {
    const listed = feedSlugs();
    const inSitemap = sitemapSlugs();
    const inSearch = searchSlugs();

    const leaks = loadPosts()
      .map(post => post.id)
      .filter(id => !listed.has(id))
      .flatMap(id =>
        [
          existsInDist(`/posts/${id}`) && "a page",
          existsInDist(`/posts/${id}/index.png`) && "a card",
          inSitemap.has(id) && "a line in the sitemap",
          inSearch.has(id) && "a search entry",
        ]
          .filter(found => typeof found === "string")
          .map(found => `${id}: ${found}`)
      );

    expect(listed.size).toBeGreaterThan(0);
    expect(leaks).toEqual([]);
  });
});
