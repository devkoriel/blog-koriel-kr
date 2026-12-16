import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import {
  loadPublishedPosts,
  postTags,
  type PublishedPost,
} from "../content/scan";
import { listDistFiles, listPages, loadPage, ORIGIN, readDist } from "./site";

type JsonObject = Record<string, unknown>;

/** The name of the site, which ends every title but the home page's. */
const SITE_NAME = "devkoriel";
const PERSON = {
  "@type": "Person",
  name: "Jinsoo Heo",
  url: "https://koriel.kr/",
  jobTitle: "DevOps Engineer",
};
const OLD_JOB_TITLE = "Senior Site Reliability Engineer";
/** The post the plan names: it has its own card and no modified date. */
const UNMODIFIED_POST = "where-vim-came-from";
/** A page of a list after the first: `/posts/2` or `/tags/<slug>/2`. */
const LATER_PAGE = /^\/(?:posts|tags\/[^/]+)\/(\d+)$/;
/** The first page of a list. */
const FIRST_PAGE = /^\/(?:posts|tags\/[^/]+)$/;
/** The cards the site draws: its own, and the one of a post. */
const DRAWN_CARD =
  /^https:\/\/blog\.koriel\.kr\/(?:og\.png|posts\/[^/]+\/index\.png)$/;
const TEXT_FILE = /\.(html|svg|js|css|xml|txt|json|webmanifest)$/;
/**
 * Link texts that say nothing about where a link goes, as the link-text
 * audit of Lighthouse 13 lists them for English and Korean. A page with a
 * link that reads as one of them alone scores below 100 for SEO.
 */
const VAGUE_LINK_TEXTS = new Set([
  "click here",
  "click this",
  "go",
  "here",
  "information",
  "learn more",
  "more",
  "more info",
  "more information",
  "right here",
  "read more",
  "see more",
  "start",
  "this",
  "여기",
  "여기를 클릭",
  "클릭",
  "링크",
  "자세히",
  "자세히 보기",
  "계속",
  "이동",
  "전체 보기",
]);

const posts = loadPublishedPosts();
const postsByPath = new Map(posts.map(post => [`/posts/${post.id}`, post]));

/** The content of a meta tag, found by its property or by its name. */
function meta(page: HTMLElement, key: string): string | undefined {
  const tag =
    page.querySelector(`meta[property="${key}"]`) ??
    page.querySelector(`meta[name="${key}"]`);
  return tag?.getAttribute("content");
}

/** Every JSON-LD block of a page, parsed. */
function jsonLd(page: HTMLElement): JsonObject[] {
  return page
    .querySelectorAll('script[type="application/ld+json"]')
    .map(script => JSON.parse(script.text) as JsonObject);
}

/** The node of one type in a JSON-LD graph. */
function graphNode(graph: JsonObject, type: string): JsonObject | undefined {
  const nodes = graph["@graph"];
  return Array.isArray(nodes)
    ? (nodes as JsonObject[]).find(node => node["@type"] === type)
    : undefined;
}

function documentTitle(page: HTMLElement): string[] {
  return page.querySelectorAll("head > title").map(title => title.text);
}

function postOf(id: string): PublishedPost {
  const post = posts.find(candidate => candidate.id === id);
  if (!post) throw new Error(`No published post ${id}.`);
  return post;
}

describe("structured data", () => {
  it("post JSON-LD is a BlogPosting with breadcrumbs", () => {
    const post = postOf(UNMODIFIED_POST);
    const page = loadPage(`/posts/${post.id}`);
    const url = `${ORIGIN}/posts/${post.id}`;

    const blocks = jsonLd(page);
    const posting = graphNode(blocks[0] ?? {}, "BlogPosting");
    const breadcrumbs = graphNode(blocks[0] ?? {}, "BreadcrumbList");

    expect(blocks).toHaveLength(1);
    expect(blocks[0]["@context"]).toBe("https://schema.org");
    expect(posting).toMatchObject({
      headline: post.frontmatter.title,
      description: post.frontmatter.description,
      datePublished: post.published.toISOString(),
      inLanguage: "ko",
      keywords: postTags(post),
      image: meta(page, "og:image"),
      url,
      mainEntityOfPage: { "@type": "WebPage", "@id": url },
      author: PERSON,
      publisher: PERSON,
      isPartOf: { "@type": "Blog", name: SITE_NAME, url: `${ORIGIN}/` },
    });
    expect(posting?.dateModified).toBe(posting?.datePublished);
    expect(breadcrumbs?.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "Home", item: `${ORIGIN}/` },
      {
        "@type": "ListItem",
        position: 2,
        name: "Posts",
        item: `${ORIGIN}/posts`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: post.frontmatter.title,
        item: url,
      },
    ]);
  });

  it("home JSON-LD has WebSite and Person", () => {
    const blocks = jsonLd(loadPage("/"));

    expect(blocks).toHaveLength(1);
    expect(graphNode(blocks[0], "WebSite")).toMatchObject({
      name: SITE_NAME,
      url: `${ORIGIN}/`,
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${ORIGIN}/search?q={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    });
    expect(graphNode(blocks[0], "Person")).toMatchObject(PERSON);
  });

  it("only the home page and the posts carry JSON-LD", () => {
    const failures = listPages().flatMap(({ path }) => {
      const blocks = jsonLd(loadPage(path)).length;
      const expected = path === "/" || postsByPath.has(path) ? 1 : 0;
      return blocks === expected ? [] : [`${path}: ${blocks} blocks`];
    });

    expect(failures).toEqual([]);
  });

  it("posts give their dates and tags, and other pages give none", () => {
    const failures = listPages().flatMap(({ path }) => {
      const page = loadPage(path);
      const post = postsByPath.get(path);
      const tags = page
        .querySelectorAll('meta[property="article:tag"]')
        .map(tag => tag.getAttribute("content"));
      const found = {
        published: meta(page, "article:published_time"),
        modified: meta(page, "article:modified_time"),
        tags,
        dateModified: graphNode(jsonLd(page)[0] ?? {}, "BlogPosting")
          ?.dateModified,
      };
      const expected = post
        ? {
            published: post.published.toISOString(),
            modified: post.modified?.toISOString(),
            tags: postTags(post),
            dateModified: (post.modified ?? post.published).toISOString(),
          }
        : { published: undefined, modified: undefined, tags: [] };
      return JSON.stringify(found) === JSON.stringify(expected)
        ? []
        : [`${path}: ${JSON.stringify(found)}`];
    });

    expect(failures).toEqual([]);
  });

  it("the old job title is gone", () => {
    const files = listDistFiles().filter(file => TEXT_FILE.test(file));

    const hits = files.filter(file => readDist(file).includes(OLD_JOB_TITLE));

    expect(files.length).toBeGreaterThan(0);
    expect(hits).toEqual([]);
  });
});

describe("the head of every page", () => {
  it("paginated pages have distinct titles", () => {
    const lists = listPages()
      .filter(({ path }) => FIRST_PAGE.test(path) || LATER_PAGE.test(path))
      .map(({ path }) => ({ path, title: documentTitle(loadPage(path))[0] }));

    const unnumbered = lists.filter(({ path, title }) => {
      const page = LATER_PAGE.exec(path)?.[1];
      return (
        page !== undefined && !title.endsWith(`, page ${page} | ${SITE_NAME}`)
      );
    });
    const shared = lists.filter(
      ({ title }, index) =>
        lists.findIndex(list => list.title === title) !== index
    );

    expect(lists.some(({ path }) => path === "/posts/2")).toBe(true);
    expect(unnumbered).toEqual([]);
    expect(shared).toEqual([]);
  });

  it("every title ends in the site's name, which is the home page's whole title", () => {
    const failures = listPages().flatMap(({ path }) => {
      const titles = documentTitle(loadPage(path));
      const post = postsByPath.get(path);
      const expected =
        path === "/"
          ? SITE_NAME
          : post
            ? `${String(post.frontmatter.title)} | ${SITE_NAME}`
            : undefined;
      const fits =
        titles.length === 1 &&
        (expected
          ? titles[0] === expected
          : titles[0].endsWith(` | ${SITE_NAME}`) &&
            titles[0].length > ` | ${SITE_NAME}`.length);
      return fits ? [] : [`${path}: ${JSON.stringify(titles)}`];
    });

    expect(failures).toEqual([]);
  });

  it("viewport includes initial-scale=1", () => {
    const failures = listPages()
      .filter(({ path }) => {
        const content = meta(loadPage(path), "viewport") ?? "";
        const parts = content.split(",").map(part => part.trim());
        return !parts.includes("initial-scale=1");
      })
      .map(({ path }) => path);

    expect(failures).toEqual([]);
  });

  it("no prefetch of llms.txt or ai.txt", () => {
    const failures = listPages()
      .filter(({ path }) =>
        loadPage(path)
          .querySelectorAll('link[rel="prefetch"]')
          .some(link =>
            /(?:llms|ai)\.txt$/.test(link.getAttribute("href") ?? "")
          )
      )
      .map(({ path }) => path);

    expect(failures).toEqual([]);
  });

  it("every page describes itself and its card once, without a title meta", () => {
    const failures = listPages().flatMap(({ path }) => {
      const page = loadPage(path);
      const lang = page.querySelector("html")?.getAttribute("lang");
      const problems = [
        page.querySelectorAll('meta[name="title"]').length > 0 &&
          "a title meta",
        page.querySelectorAll('meta[name="description"]').length !== 1 &&
          "not one description",
        !meta(page, "description") && "an empty description",
        !meta(page, "og:title") && "no og:title",
        !meta(page, "og:description") && "no og:description",
        meta(page, "og:type") !==
          (postsByPath.has(path) ? "article" : "website") &&
          `og:type ${meta(page, "og:type")}`,
        meta(page, "og:locale") !== (lang === "ko" ? "ko_KR" : "en_US") &&
          `og:locale ${meta(page, "og:locale")} for lang ${lang}`,
        !meta(page, "og:image")?.startsWith("https://") &&
          `og:image ${meta(page, "og:image")}`,
        meta(page, "twitter:card") !== "summary_large_image" &&
          `twitter:card ${meta(page, "twitter:card")}`,
      ];
      return problems
        .filter(problem => typeof problem === "string")
        .map(problem => `${path}: ${problem}`);
    });

    expect(failures).toEqual([]);
  });

  it("a drawn card gives its size, and any other image gives none", () => {
    const failures = listPages().flatMap(({ path }) => {
      const page = loadPage(path);
      const image = meta(page, "og:image") ?? "";
      const size = [
        meta(page, "og:image:width"),
        meta(page, "og:image:height"),
      ];
      const expected = DRAWN_CARD.test(image)
        ? ["1200", "630"]
        : [undefined, undefined];
      return JSON.stringify(size) === JSON.stringify(expected)
        ? []
        : [`${path}: ${image} at ${JSON.stringify(size)}`];
    });

    expect(failures).toEqual([]);
  });
});

describe("the links of every page", () => {
  it("no link reads as a word that says nothing about where it goes", () => {
    const failures = listPages().flatMap(({ path }) =>
      loadPage(path)
        .querySelectorAll("a[href]")
        // Lighthouse leaves out links within the page, such as the contents.
        .filter(link => !link.getAttribute("href")?.startsWith("#"))
        .map(link => link.text.replace(/\s+/g, " ").trim().toLowerCase())
        .filter(text => VAGUE_LINK_TEXTS.has(text))
        .map(text => `${path}: a link reads "${text}"`)
    );

    expect(failures).toEqual([]);
  });
});
