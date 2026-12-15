import { XMLParser } from "fast-xml-parser";
import { describe, expect, it } from "vitest";
import { existsInDist, listPages, loadPage, ORIGIN, readDist } from "./site";

type SitemapIndex = { sitemapindex: { sitemap: { loc: string }[] } };
type UrlSet = { urlset: { url: { loc: string }[] } };
type Feed = { rss: { channel: { item: { link: string; guid: string }[] } } };

const pages = listPages();

/** True for a URL on this site that has no trailing slash and is in the build. */
function isServedSlashless(href: string): boolean {
  const { origin, pathname } = new URL(href);
  const slashless = pathname === "/" || !pathname.endsWith("/");
  return origin === ORIGIN && slashless && existsInDist(pathname);
}

/** The URLs on this site that a plain text file mentions. */
function ownUrlsIn(text: string): string[] {
  return text.split(/[\s()[\]]+/).filter(token => token.startsWith(ORIGIN));
}

/** Paths of the same-site links on a page, without query or fragment. */
function internalLinkPaths(pagePath: string): string[] {
  return loadPage(pagePath)
    .querySelectorAll("a[href]")
    .map(anchor => anchor.getAttribute("href") ?? "")
    .filter(href => href !== "" && !href.startsWith("#"))
    .map(href => new URL(href, ORIGIN))
    .filter(url => url.origin === ORIGIN)
    .map(url => url.pathname);
}

/** Every same-site link target in the build, with the first page linking to it. */
function collectInternalLinks(): Map<string, string> {
  const firstSource = new Map<string, string>();
  for (const { path } of pages) {
    for (const target of internalLinkPaths(path)) {
      if (!firstSource.has(target)) firstSource.set(target, path);
    }
  }
  return firstSource;
}

function sitemapLocs(): string[] {
  const parser = new XMLParser({
    isArray: tagName => tagName === "sitemap" || tagName === "url",
  });
  const index = parser.parse(readDist("sitemap-index.xml")) as SitemapIndex;
  return index.sitemapindex.sitemap.flatMap(({ loc }) => {
    const file = new URL(loc).pathname.slice(1);
    const sitemap = parser.parse(readDist(file)) as UrlSet;
    return sitemap.urlset.url.map(entry => entry.loc);
  });
}

describe("URLs in the built site", () => {
  const internalLinks = collectInternalLinks();

  it("canonical is absolute, slashless and equals og:url on every page", () => {
    const failures = pages.flatMap(({ path }) => {
      const page = loadPage(path);
      const canonical = page
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href");
      const ogUrl = page
        .querySelector('meta[property="og:url"]')
        ?.getAttribute("content");
      // URL percent-encodes the Korean tag paths, as the canonical must.
      const expected = new URL(path, ORIGIN).href;
      return canonical === expected && ogUrl === expected
        ? []
        : [`${path}: canonical ${canonical}, og:url ${ogUrl}`];
    });

    expect(failures).toEqual([]);
  });

  it("internal links never end in a slash", () => {
    const failures = [...internalLinks]
      .filter(([target]) => target !== "/" && target.endsWith("/"))
      .map(([target, source]) => `${source} links to ${target}`);

    expect(internalLinks.size).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  it("internal links point at pages that exist", () => {
    const failures = [...internalLinks]
      .filter(([target]) => !existsInDist(target))
      .map(([target, source]) => `${source} links to ${target}`);

    expect(failures).toEqual([]);
  });

  it("sitemap lists slashless URLs that exist", () => {
    const locs = sitemapLocs();

    const failures = locs.filter(loc => !isServedSlashless(loc));

    expect(locs).toContain(`${ORIGIN}/`);
    expect(failures).toEqual([]);
  });

  it("feed items link to slashless URLs that exist", () => {
    const parser = new XMLParser({ isArray: tagName => tagName === "item" });
    const feed = parser.parse(readDist("rss.xml")) as Feed;
    const links = feed.rss.channel.item.flatMap(item => [item.link, item.guid]);

    const failures = links.filter(link => !isServedSlashless(link));

    expect(links.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  it.each(["llms.txt", "ai.txt"])(
    "%s lists slashless URLs that exist",
    file => {
      const urls = ownUrlsIn(readDist(file));

      const failures = urls.filter(url => !isServedSlashless(url));

      expect(urls.length).toBeGreaterThan(0);
      expect(failures).toEqual([]);
    }
  );
});
