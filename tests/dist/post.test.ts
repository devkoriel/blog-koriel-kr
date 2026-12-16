import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { leadImage } from "@/utils/lead-image";
import { readingMinutes } from "@/utils/reading-time";
import {
  loadPublishedPosts,
  postTags,
  scanBody,
  type PublishedPost,
} from "../content/scan";
import {
  existsInDist,
  indexedPages,
  linkedPostSlugs,
  listPages,
  loadMain,
  loadPage,
  ORIGIN,
  postSlugOf,
  readDist,
} from "./site";

const TIME_ZONE = "Asia/Seoul";
const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** The language a post is in when its frontmatter names none. */
const DEFAULT_LANG = "ko";
/** Each language by its own name. */
const LANGUAGE_NAMES: Record<string, string> = {
  ko: "한국어",
  en: "English",
};

/** The fewest sections for which a post gets a table of contents. */
const TOC_MIN_SECTIONS = 3;
const TOC_NAV = 'nav[aria-label="On this page"]';
const TOC_TITLE = "On this page";

const POST_NAV = 'nav[aria-label="More posts"]';
const RELATED = 'section[aria-labelledby="related-title"]';
const RELATED_COUNT = 3;
const SHARE_LIST = 'ul[aria-labelledby="share-title"]';
const COMMENTS = "#comments";
/** The id of the box that the comments load into. */
const COMMENTS_BOX_ID = "discussion";

/** The services a post can be shared on, in the order the page lists them. */
const SHARE_TARGETS = [
  "https://x.com/intent/post?url=",
  "https://t.me/share/url?url=",
  "https://www.facebook.com/sharer.php?u=",
  "https://www.linkedin.com/sharing/share-offsite/?url=",
  "https://wa.me/?text=",
  "mailto:?subject=See%20this%20post&body=",
];
const EDIT_BASE = "https://github.com/devkoriel/blog-koriel-kr/edit/main/";

/**
 * The comment settings. A thread belongs to a repository, a category and the
 * path of its page, so another value here would hide every comment so far.
 */
const GISCUS_SETTINGS: Record<string, string> = {
  "data-repo": "devkoriel/blog-koriel-kr",
  "data-repo-id": "R_kgDORVH_1w",
  "data-category": "General",
  "data-category-id": "DIC_kwDORVH_184C247J",
  "data-mapping": "pathname",
  "data-strict": "0",
  "data-reactions-enabled": "1",
  "data-emit-metadata": "0",
  "data-input-position": "top",
  "data-lang": "en",
};

/**
 * The words before a tag in the links of a post's header. A screen reader and
 * a search engine read them; the page shows the tag alone.
 */
const TAG_LINK_PREFIX = "Posts tagged";
const HANGUL = /\p{Script=Hangul}/u;

/** Words of the page around a post. A search must not find a post by them. */
const PAGE_LABELS = [
  TOC_TITLE,
  "Related posts",
  "Edit on GitHub",
  "GitHub Discussions",
  TAG_LINK_PREFIX,
];

const posts = loadPublishedPosts();
const allIds = posts.map(post => post.id);
const knownIds = new Set(allIds);
const mains = new Map(
  posts.map(post => [post.id, loadMain(`/posts/${post.id}`)])
);
const tagsOf = new Map(posts.map(post => [post.id, postTags(post)]));

/** The posts that changed a day or more after they were published. */
const updatedPosts = posts.flatMap(({ id, published, modified }) =>
  modified !== undefined &&
  modified.getTime() - published.getTime() >= DAY_IN_MS
    ? [{ id, published, modified }]
    : []
);

const oneSpace = (text: string): string => text.replace(/\s+/g, " ").trim();
const textOf = (element: HTMLElement): string => oneSpace(element.text);

/** How often `part` occurs in `text`. */
const countOf = (text: string, part: string): number =>
  text.split(part).length - 1;

function mainOf(id: string): HTMLElement {
  const main = mains.get(id);
  if (!main) throw new Error(`No page was loaded for ${id}.`);
  return main;
}

/** A field of the frontmatter that has to be text. */
function textField(post: PublishedPost, field: string): string {
  const value = post.frontmatter[field];
  if (typeof value !== "string") {
    throw new Error(`${post.id}: ${field} is not text.`);
  }
  return value;
}

/** The `<time>` in `main` that carries `date`, if the page shows one. */
function timeFor(
  main: HTMLElement,
  date: Date | undefined
): HTMLElement | undefined {
  return main
    .querySelectorAll("time[datetime]")
    .find(time => time.getAttribute("datetime") === date?.toISOString());
}

/** `YYYY-MM-DD` in Seoul, by another route than the one the site takes. */
function seoulDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * The date of an update as the page writes it: without the year when that is
 * the year the post came out in.
 */
function updateDate(published: Date, modified: Date): string {
  const [from, to] = [seoulDate(published), seoulDate(modified)];
  return from.slice(0, 4) === to.slice(0, 4) ? to.slice(5) : to;
}

/** The post that "Previous" or "Next" under a post opens. */
function adjacentPost(
  main: HTMLElement,
  label: "Previous" | "Next"
): string | undefined {
  const link = main
    .querySelectorAll(`${POST_NAV} a[href]`)
    .find(anchor => textOf(anchor).startsWith(label));
  const id = link ? postSlugOf(link.getAttribute("href") ?? "") : undefined;
  return id !== undefined && knownIds.has(id) ? id : undefined;
}

/** The view-transition-name that the title of a post carries on every page. */
const titleName = (id: string): string => `post-${id}`;

/** Every view-transition-name that the HTML of a page declares. */
function declaredNames(html: string): string[] {
  const declarations = html.matchAll(/view-transition-name:\s*([^;}"'\s!]+)/g);
  return [...declarations].map(match => match[1]);
}

/** The posts whose titles a page has to name: its own, or those it lists. */
function titledPosts(pagePath: string): string[] {
  const own = postSlugOf(pagePath);
  if (own !== undefined && knownIds.has(own)) return [own];
  return linkedPostSlugs(loadMain(pagePath)).filter(slug => knownIds.has(slug));
}

/** The row under the title of a post: its dates, length and language. */
function metaRowOf(main: HTMLElement): HTMLElement | undefined {
  const row = main.querySelector("article header time")?.parentNode;
  return row ?? undefined;
}

/** The minutes in the "N min" label under the title, or NaN without one. */
function shownMinutes(main: HTMLElement): number {
  const label = main
    .querySelectorAll("article header span")
    .map(textOf)
    .find(text => /^\d+ min$/.test(text));
  return label === undefined ? Number.NaN : Number.parseInt(label, 10);
}

interface Section {
  id: string;
  text: string;
  depth: number;
}

/** The h2 and h3 headings in the text of a post, as its page renders them. */
function sectionsOf(main: HTMLElement): Section[] {
  return main
    .querySelectorAll(".app-prose h2, .app-prose h3")
    .filter(heading => !heading.closest("[data-footnotes]"))
    .map(heading => ({
      id: heading.getAttribute("id") ?? "",
      text: textOf(heading),
      depth: heading.tagName === "H2" ? 2 : 3,
    }));
}

/** How many h2 and h3 headings the Markdown of a post has. */
function sectionCount(body: string): number {
  return scanBody(body).headings.filter(
    ({ depth }) => depth === 2 || depth === 3
  ).length;
}

/** How many lists deep a link of a table of contents sits: 1 or 2. */
function listDepth(link: HTMLElement, nav: HTMLElement): number {
  let depth = 0;
  for (
    let parent = link.parentNode;
    parent && parent !== nav;
    parent = parent.parentNode
  ) {
    if (parent.tagName === "OL") depth += 1;
  }
  return depth;
}

interface TocEntry {
  href: string;
  text: string;
  /** "01", "02" and so on before a main section, nothing before a part. */
  number: string;
  listDepth: number;
}

/** The entries of one table of contents, in order. */
function tocEntries(nav: HTMLElement): TocEntry[] {
  return nav.querySelectorAll("a[href]").map(link => {
    const number = link.querySelector('[aria-hidden="true"]');
    const label = link.querySelectorAll("span").at(-1);
    return {
      href: decodeURIComponent(link.getAttribute("href") ?? ""),
      text: label ? textOf(label) : "",
      number: number ? textOf(number) : "",
      listDepth: listDepth(link, nav),
    };
  });
}

/** What a table of contents has to list for these sections. */
function expectedToc(sections: readonly Section[]): TocEntry[] {
  let main = 0;
  let underMain = false;
  return sections.map(({ id, text, depth }) => {
    const nested = depth === 3 && underMain;
    if (!nested) main += 1;
    if (depth === 2) underMain = true;
    return {
      href: `#${id}`,
      text,
      number: nested ? "" : String(main).padStart(2, "0"),
      listDepth: nested ? 2 : 1,
    };
  });
}

/** The posts that the "Related posts" list of a page links to, in order. */
function relatedOf(main: HTMLElement): string[] {
  const section = main.querySelector(RELATED);
  return section
    ? linkedPostSlugs(section).filter(slug => knownIds.has(slug))
    : [];
}

/** How many tags two posts have in common. */
function sharedTags(a: string, b: string): number {
  const other = new Set(tagsOf.get(b));
  return (tagsOf.get(a) ?? []).filter(tag => other.has(tag)).length;
}

describe("post pages in the built site", () => {
  // A search result shows the tag, and marks its words with the language of
  // the post, inside a dialog in English.
  it("each post has one article, filed in the search index under its first tag and its language", () => {
    const failures = posts.flatMap(post => {
      const articles = mainOf(post.id).querySelectorAll("article");
      if (articles.length !== 1) {
        return [`${post.id}: ${articles.length} articles`];
      }
      const [article] = articles;
      const meta = article.getAttribute("data-pagefind-meta");
      const lang = String(post.frontmatter.lang ?? DEFAULT_LANG);
      // Pagefind takes an inline key:value only as the last item, and reads
      // the rest of the list into it, so the language comes from the
      // article's own lang attribute.
      return article.hasAttribute("data-pagefind-body") &&
        article.getAttribute("lang") === lang &&
        meta === `lang[lang], tag:${postTags(post)[0]}`
        ? []
        : [`${post.id}: lang=${article.getAttribute("lang")}, meta=${meta}`];
    });

    expect(failures).toEqual([]);
  });

  it("the article holds the title and the text, and the rest of the page stays outside it", () => {
    const failures = posts.flatMap(({ id }) => {
      const main = mainOf(id);
      const article = main.querySelector("article");
      if (!article) return [`${id}: no <article>`];

      const problems: string[] = [];
      if (!article.querySelector("h1")) problems.push("the title is outside");
      if (!article.querySelector(".app-prose")) {
        problems.push("the text is outside");
      }
      for (const selector of [POST_NAV, RELATED, SHARE_LIST, COMMENTS]) {
        const found = main.querySelectorAll(selector);
        if (found.length !== 1) {
          problems.push(`${found.length} of ${selector}`);
        } else if (found[0].closest("article")) {
          problems.push(`${selector} is inside`);
        }
      }
      // The table of contents repeats the headings, so a search skips it.
      // Pagefind leaves out a nav by itself; the attribute keeps the table
      // out of the index should its markup change.
      const indexed = main
        .querySelectorAll(TOC_NAV)
        .filter(nav => !nav.closest("[data-pagefind-ignore]"));
      if (indexed.length > 0) problems.push("a table of contents is indexed");

      return problems.map(problem => `${id}: ${problem}`);
    });

    expect(failures).toEqual([]);
  });

  it("the search index has the title, the first tag, the language and the text of each post, without the page around it", () => {
    const indexed = new Map(
      indexedPages().map(page => [page.url.replace(/\/$/, ""), page])
    );

    const failures = posts.flatMap(post => {
      const page = indexed.get(`/posts/${post.id}`);
      if (!page) return [`${post.id}: not in the index`];

      const title = textField(post, "title");
      const description = textField(post, "description");
      const content = oneSpace(page.content);
      const written = `${title}\n${description}\n${post.body}`;

      const problems: string[] = [];
      if (page.meta.title !== title) {
        problems.push(`the title is "${page.meta.title}"`);
      }
      if (page.meta.tag !== postTags(post)[0]) {
        problems.push(`the tag is "${page.meta.tag}"`);
      }
      const lang = String(post.frontmatter.lang ?? DEFAULT_LANG);
      if (page.meta.lang !== lang) {
        problems.push(`the language is "${page.meta.lang}"`);
      }
      if (!content.includes(oneSpace(title))) {
        problems.push("the text lacks the title");
      }
      if (!content.includes(oneSpace(description))) {
        problems.push("the text lacks the description");
      }
      for (const label of PAGE_LABELS) {
        if (countOf(content, label) > countOf(written, label)) {
          problems.push(`the text holds "${label}"`);
        }
      }
      return problems.map(problem => `${post.id}: ${problem}`);
    });

    expect(indexed.size).toBe(posts.length);
    expect(failures).toEqual([]);
  });

  // The row reads like "2017-10-24 · 8 min · 한국어", which a search for words
  // would only match by chance.
  it("the search index leaves out the row under the title", () => {
    const indexed = new Map(
      indexedPages().map(page => [page.url.replace(/\/$/, ""), page])
    );
    // A post that writes its own date in its text is no proof either way.
    const checked = posts.filter(
      post => !post.body.includes(seoulDate(post.published))
    );

    const failures = checked.flatMap(post => {
      const content = indexed.get(`/posts/${post.id}`)?.content ?? "";
      return content.includes(seoulDate(post.published))
        ? [`${post.id}: the text holds the date of the post`]
        : [];
    });

    expect(checked.length).toBeGreaterThan(posts.length / 2);
    expect(failures).toEqual([]);
  });

  // A post that opens with an image shows it first, so the page asks for it
  // before its style sheet is in, and the image does not wait to load.
  it("a post that opens with an image preloads it and loads it first, and no other post preloads one", () => {
    const opening = posts.filter(post => leadImage(post.body) !== undefined);

    const failures = posts.flatMap(post => {
      const lead = leadImage(post.body);
      const preloads = loadPage(`/posts/${post.id}`)
        .querySelectorAll('link[rel="preload"][as="image"]')
        .map(link => link.getAttribute("href"));

      const problems: string[] = [];
      if (JSON.stringify(preloads) !== JSON.stringify(lead ? [lead] : [])) {
        problems.push(`preloads ${JSON.stringify(preloads)}`);
      }
      if (lead) {
        const first = mainOf(post.id).querySelector("article .app-prose img");
        if (first?.getAttribute("src") !== lead) {
          problems.push(`shows ${first?.getAttribute("src")} first`);
        }
        if (first?.getAttribute("loading") !== "eager") {
          problems.push("waits to load its first image");
        }
        if (first?.getAttribute("fetchpriority") !== "high") {
          problems.push("does not ask for its first image first");
        }
      }
      return problems.map(problem => `${post.id}: ${problem}`);
    });

    expect(opening.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  it("the header of a post links each of its tags and shows its description", () => {
    const failures = posts.flatMap(post => {
      const header = mainOf(post.id).querySelector("article header");
      if (!header) return [`${post.id}: no header in the article`];

      const problems: string[] = [];
      const tags = postTags(post);
      const tagLinks = header.querySelectorAll('a[href^="/tags/"]');
      const read = tagLinks.map(textOf);
      const expected = tags.map(tag => `${TAG_LINK_PREFIX} ${tag}`);
      if (read.join(", ") !== expected.join(", ")) {
        problems.push(`the tags read "${read.join(", ")}"`);
      }
      tagLinks.forEach((link, index) => {
        // The words before the tag are out of sight and in English, and only
        // a tag in Hangul is marked as Korean.
        const hidden = link.querySelectorAll(".sr-only");
        const prefix = hidden.length === 1 ? hidden[0] : undefined;
        if (
          !prefix ||
          textOf(prefix) !== TAG_LINK_PREFIX ||
          prefix.closest("[lang]")?.getAttribute("lang") !== "en"
        ) {
          problems.push(
            `"${read[index]}" shows its first words or not in English`
          );
        }
        const tag = tags[index] ?? "";
        const marked = link
          .querySelectorAll("[lang]")
          .map(
            element => `${element.getAttribute("lang")}: ${textOf(element)}`
          );
        const korean = HANGUL.test(tag) ? [`ko: ${tag}`] : [];
        if (marked.join() !== korean.join()) {
          problems.push(`"${read[index]}" marks [${marked.join()}]`);
        }
      });
      const unbuilt = tagLinks
        .map(link => link.getAttribute("href") ?? "")
        .filter(href => !existsInDist(href));
      if (unbuilt.length > 0) {
        problems.push(`no page for ${unbuilt.join(", ")}`);
      }
      const description = textField(post, "description");
      if (!header.querySelectorAll("p").some(p => textOf(p) === description)) {
        problems.push("the description is not shown");
      }
      return problems.map(problem => `${post.id}: ${problem}`);
    });

    expect(failures).toEqual([]);
  });

  it("the row under the title reads the date, an update, the length and the language", () => {
    const rows = posts.map(post => {
      const row = metaRowOf(mainOf(post.id));
      return `${post.id}: ${row ? textOf(row) : "no row"}`;
    });

    expect(rows).toEqual(
      posts.map(post => {
        const main = mainOf(post.id);
        const updated = updatedPosts.find(({ id }) => id === post.id);
        const lang = post.frontmatter.lang ?? DEFAULT_LANG;
        const parts = [
          seoulDate(post.published),
          ...(updated
            ? [`updated ${updateDate(updated.published, updated.modified)}`]
            : []),
          `${shownMinutes(main)} min`,
          LANGUAGE_NAMES[String(lang)],
        ];
        return `${post.id}: ${parts.join(" · ")}`;
      })
    );
  });

  it("the name of the language is marked as that language", () => {
    const failures = posts.flatMap(post => {
      const lang = String(post.frontmatter.lang ?? DEFAULT_LANG);
      const row = metaRowOf(mainOf(post.id));
      const name = row
        ?.querySelectorAll("span")
        .find(span => textOf(span) === LANGUAGE_NAMES[lang]);
      return row?.getAttribute("lang") === "en" &&
        name?.getAttribute("lang") === lang
        ? []
        : [`${post.id}: ${name?.getAttribute("lang")}`];
    });

    expect(failures).toEqual([]);
  });

  it("previous and next follow publish order", () => {
    const failures = posts.flatMap(({ id }, index) => {
      const main = mainOf(id);
      const found = [
        adjacentPost(main, "Previous"),
        adjacentPost(main, "Next"),
      ];
      // Previous is the older neighbour, next the newer one.
      const expected = [allIds[index + 1], allIds[index - 1]];
      return found[0] === expected[0] && found[1] === expected[1]
        ? []
        : [`${id}: previous ${found[0]}, next ${found[1]}`];
    });

    expect(posts.length).toBeGreaterThan(1);
    expect(failures).toEqual([]);
  });

  it("the first date shown is the publish date in Seoul", () => {
    const failures = posts.flatMap(({ id, published }) => {
      const first = mainOf(id).querySelector("time[datetime]");
      const datetime = first?.getAttribute("datetime");
      const text = first?.text.trim();
      return datetime === published.toISOString() &&
        text === seoulDate(published)
        ? []
        : [`${id}: ${text} (${datetime})`];
    });

    expect(failures).toEqual([]);
  });

  it("an update is shown only when it came a day or more after publishing", () => {
    const shown = posts
      .filter(({ id, modified }) => timeFor(mainOf(id), modified))
      .map(post => post.id);

    expect(updatedPosts.length).toBeGreaterThan(0);
    expect(shown).toEqual(updatedPosts.map(post => post.id));
  });

  it("an update reads as the word and its date in Seoul, with the year when that differs", () => {
    const labels = updatedPosts.map(({ id, modified }) => {
      const label = timeFor(mainOf(id), modified)?.parentNode;
      return `${id}: ${label ? textOf(label) : "no label"}`;
    });

    expect(labels).toEqual(
      updatedPosts.map(
        ({ id, published, modified }) =>
          `${id}: updated ${updateDate(published, modified)}`
      )
    );
  });

  // A title morphs between a list and its post when both pages give it the
  // same view-transition-name. A name used twice on a page stops the morph.
  it("a post title has one view-transition-name, on its page and in every list", () => {
    const failures = listPages().flatMap(({ path: pagePath, file }) => {
      const declared = declaredNames(readDist(file));
      const titled = titledPosts(pagePath);
      return allIds.flatMap(id => {
        const count = declared.filter(name => name === titleName(id)).length;
        const fits = titled.includes(id) ? count === 1 : count <= 1;
        return fits
          ? []
          : [`${pagePath}: ${titleName(id)} is declared ${count} times`];
      });
    });

    expect(failures).toEqual([]);
  });

  // The content tests judge the Markdown through a small scanner. Here it has
  // to count what the real renderer made of the same post.
  it("the content scanner sees the code, images and headings a page renders", () => {
    const failures = posts.flatMap(({ id, body }) => {
      const prose = mainOf(id).querySelector("article .app-prose");
      if (!prose) return [`${id}: no text in the article`];

      const scanned = scanBody(body);
      const counts = [
        ["code blocks", scanned.fences.length, "pre"],
        ["images", scanned.images.length, "img"],
        ["headings", scanned.headings.length, "h1, h2, h3, h4, h5, h6"],
      ] as const;
      return counts.flatMap(([what, found, selector]) => {
        // The renderer gives the footnotes a heading that no post wrote.
        const rendered = prose
          .querySelectorAll(selector)
          .filter(element => !element.closest("[data-footnotes]")).length;
        return found === rendered
          ? []
          : [`${id}: ${found} ${what} scanned, ${rendered} rendered`];
      });
    });

    expect(failures).toEqual([]);
  });

  it("the reading time fits the length of the post", () => {
    // The raw Markdown holds everything the rendered text does, plus its own
    // syntax, so its estimate is a ceiling. Counting every Hangul syllable as
    // a word, as the old estimate did, lands far above it.
    const failures = posts.flatMap(({ id, body }) => {
      const ceiling = readingMinutes(body);
      const floor = Math.ceil(ceiling / 2);
      const shown = shownMinutes(mainOf(id));
      return shown >= floor && shown <= ceiling
        ? []
        : [`${id}: shows ${shown}, expected ${floor} to ${ceiling}`];
    });

    expect(failures).toEqual([]);
  });
});

describe("the table of contents of a post", () => {
  const long = posts.filter(
    ({ body }) => sectionCount(body) >= TOC_MIN_SECTIONS
  );
  const short = posts.filter(
    ({ body }) => sectionCount(body) < TOC_MIN_SECTIONS
  );

  it("is there only for a post with three or more sections", () => {
    const failures = posts.flatMap(({ id, body }) => {
      const found = mainOf(id).querySelectorAll(TOC_NAV).length;
      const expected = sectionCount(body) >= TOC_MIN_SECTIONS ? 2 : 0;
      return found === expected
        ? []
        : [`${id}: ${found} tables for ${sectionCount(body)} sections`];
    });

    expect(long.length).toBeGreaterThan(0);
    expect(short.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  it("comes twice: folded above the text, and in the margin beside it", () => {
    const failures = long.flatMap(({ id }) => {
      const navs = mainOf(id).querySelectorAll(TOC_NAV);
      const folded = navs.filter(nav => {
        const summary = nav.querySelector("details > summary");
        return summary !== null && textOf(summary) === TOC_TITLE;
      });
      const beside = navs.filter(nav => nav.closest("aside"));
      return folded.length === 1 &&
        beside.length === 1 &&
        folded[0] !== beside[0]
        ? []
        : [`${id}: ${folded.length} folded, ${beside.length} beside the text`];
    });

    expect(failures).toEqual([]);
  });

  it("lists every section in order, the main ones numbered and their parts under them", () => {
    const failures = long.flatMap(({ id }) => {
      const main = mainOf(id);
      const navs = main.querySelectorAll(TOC_NAV);
      if (navs.length !== 2) return [`${id}: ${navs.length} tables`];

      const expected = JSON.stringify(expectedToc(sectionsOf(main)));
      return navs
        .map(nav => JSON.stringify(tocEntries(nav)))
        .filter(listed => listed !== expected)
        .map(listed => `${id}: lists ${listed}, not ${expected}`);
    });

    expect(failures).toEqual([]);
  });

  it("keeps out the heading that the renderer puts above the footnotes", () => {
    const withFootnotes = long.filter(({ id }) =>
      mainOf(id).querySelector("[data-footnotes] #footnote-label")
    );
    const failures = withFootnotes.flatMap(({ id }) => {
      const navs = mainOf(id).querySelectorAll(TOC_NAV);
      if (navs.length !== 2) return [`${id}: ${navs.length} tables`];
      return navs.some(nav => nav.querySelector('a[href="#footnote-label"]'))
        ? [`${id}: lists the footnotes`]
        : [];
    });

    expect(withFootnotes.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });
});

describe("what follows the text of a post", () => {
  it("three related posts, as rows without descriptions", () => {
    const failures = posts.flatMap(post => {
      const section = mainOf(post.id).querySelector(RELATED);
      if (!section) return [`${post.id}: no related posts`];

      const problems: string[] = [];
      const heading = section.querySelector("h2#related-title");
      if (!heading || textOf(heading) !== "Related posts") {
        problems.push(`the heading reads "${heading ? textOf(heading) : ""}"`);
      }
      const related = relatedOf(mainOf(post.id));
      const rows = section.querySelectorAll("li").length;
      if (related.length !== RELATED_COUNT || rows !== RELATED_COUNT) {
        problems.push(`${rows} rows link ${related.length} posts`);
      }
      if (related.includes(post.id)) problems.push("lists the post itself");

      const text = textOf(section);
      const described = posts
        .filter(other => related.includes(other.id))
        .filter(other => text.includes(textField(other, "description")));
      if (described.length > 0) problems.push("shows a description");

      return problems.map(problem => `${post.id}: ${problem}`);
    });

    expect(posts.length).toBeGreaterThan(RELATED_COUNT);
    expect(failures).toEqual([]);
  });

  it("the related posts share at least as many tags with the post as any post left out", () => {
    const failures = posts.flatMap(({ id }) => {
      const related = relatedOf(mainOf(id));
      if (related.length !== RELATED_COUNT) {
        return [`${id}: ${related.length} related posts`];
      }
      const leftOut = allIds.filter(
        other => other !== id && !related.includes(other)
      );
      const fewest = Math.min(...related.map(other => sharedTags(id, other)));
      const most = Math.max(...leftOut.map(other => sharedTags(id, other)));
      return fewest >= most
        ? []
        : [
            `${id}: shows a post with ${fewest} tags in common, not one with ${most}`,
          ];
    });
    const ranked = posts.filter(({ id }) =>
      allIds.some(other => other !== id && sharedTags(id, other) > 0)
    );

    expect(ranked.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  it("share links carry the address of the post, and the edit link its file", () => {
    const failures = posts.flatMap(post => {
      const main = mainOf(post.id);
      const address = encodeURIComponent(`${ORIGIN}/posts/${post.id}`);

      const problems: string[] = [];
      const shared = main
        .querySelectorAll(`${SHARE_LIST} a[href]`)
        .map(link => link.getAttribute("href"));
      const expected = SHARE_TARGETS.map(target => `${target}${address}`);
      if (shared.join("\n") !== expected.join("\n")) {
        problems.push(`shares ${shared.join(", ")}`);
      }
      const edits = main
        .querySelectorAll(`a[href^="${EDIT_BASE}"]`)
        .map(link => `${link.getAttribute("href")} ${textOf(link)}`);
      const file = `${EDIT_BASE}src/data/blog/${post.id}.md Edit on GitHub`;
      if (edits.length !== 1 || edits[0] !== file) {
        problems.push(`edit links: ${edits.join(", ")}`);
      }
      return problems.map(problem => `${post.id}: ${problem}`);
    });

    expect(failures).toEqual([]);
  });

  it("the comment settings are unchanged", () => {
    const failures = posts.flatMap(({ id }) => {
      const boxes = mainOf(id).querySelectorAll(`${COMMENTS} .giscus`);
      if (boxes.length !== 1) return [`${id}: ${boxes.length} comment boxes`];

      return Object.entries(GISCUS_SETTINGS)
        .filter(([name, value]) => boxes[0].getAttribute(name) !== value)
        .map(([name]) => `${id}: ${name} is ${boxes[0].getAttribute(name)}`);
    });

    expect(failures).toEqual([]);
  });

  // Giscus puts the id of its box on the address that a reader comes back to
  // after signing in, so the page opens at the comments and loads them.
  it("the box of the comments has an id, for the way back from signing in", () => {
    const failures = posts.flatMap(({ id }) => {
      const box = mainOf(id).querySelector(`${COMMENTS} .giscus`);
      return box?.getAttribute("id") === COMMENTS_BOX_ID
        ? []
        : [`${id}: the box has the id ${box?.getAttribute("id")}`];
    });

    expect(failures).toEqual([]);
  });

  // The theme is the reader's, so it is set when the comments load.
  it("the comments name no theme before they load", () => {
    const failures = posts.flatMap(({ id }) => {
      const box = mainOf(id).querySelector(`${COMMENTS} .giscus`);
      if (!box) return [`${id}: no comment box`];
      return box.hasAttribute("data-theme") || box.querySelector("[data-theme]")
        ? [`${id}: names a theme`]
        : [];
    });

    expect(failures).toEqual([]);
  });
});
