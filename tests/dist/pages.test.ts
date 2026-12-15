import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { readingMinutes } from "@/utils/reading-time";
import { loadPublishedPosts, postTags } from "../content/scan";
import { existsInDist, loadMain, postSlugOf } from "./site";

const TIME_ZONE = "Asia/Seoul";
/** How many featured posts the home page has room for. */
const FEATURED_SLOTS = 3;
/** How many other posts the home page lists under their years. */
const RECENT_ROWS = 10;
const ROWS_PER_PAGE = 6;

const INTRO =
  "DevOps, Kubernetes, Web3, and infrastructure engineering notes by Jinsoo Heo. Currently building oracle infrastructure at Chronicle.";
/** The links under the intro in their order: the name shown, where it goes. */
const PROFILE_LINKS = [
  ["GitHub", "https://github.com/devkoriel"],
  ["X", "https://x.com/devkoriel"],
  ["LinkedIn", "https://www.linkedin.com/in/devkoriel/"],
  ["Telegram", "https://t.me/whoskoriel"],
  ["Mail", "mailto:"],
  ["RSS", "/rss.xml"],
];

const posts = loadPublishedPosts();
const byId = new Map(posts.map(post => [post.id, post]));
const featured = posts
  .filter(post => post.frontmatter.featured === true)
  .slice(0, FEATURED_SLOTS);
const featuredIds = new Set(featured.map(post => post.id));
const recent = posts
  .filter(post => !featuredIds.has(post.id))
  .slice(0, RECENT_ROWS);
const pageCount = Math.ceil(posts.length / ROWS_PER_PAGE);

interface Row {
  id: string;
  row: HTMLElement;
  link: HTMLElement;
}

interface RowRules {
  /** The date a row shows for a post published at this instant. */
  date: (published: Date) => string;
  /** Whether a row shows the description of its post. */
  description: boolean;
}

const collapse = (text: string): string => text.replace(/\s+/g, " ").trim();
const textOf = (element: HTMLElement): string => collapse(element.text);
const escaped = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `YYYY-MM-DD` in Seoul, by another route than the one the site takes. */
function seoulDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

const seoulYear = (date: Date): number => Number(seoulDate(date).slice(0, 4));
const seoulMonthDay = (date: Date): string => seoulDate(date).slice(5);

const FULL_ROW: RowRules = { date: seoulDate, description: true };
const COMPACT_ROW: RowRules = { date: seoulMonthDay, description: false };

function only(root: HTMLElement, selector: string): HTMLElement {
  const found = root.querySelectorAll(selector);
  expect(found, `${selector} in the page`).toHaveLength(1);
  return found[0];
}

/** Every link to a post inside a list item, with that item: the post's row. */
function rowsOf(root: HTMLElement): Row[] {
  return root.querySelectorAll("a[href]").flatMap(link => {
    const id = postSlugOf(link.getAttribute("href") ?? "");
    const row = link.closest("li");
    return id !== undefined && byId.has(id) && row ? [{ id, row, link }] : [];
  });
}

const idsOf = (rows: readonly Row[]): string[] => rows.map(row => row.id);

/** What is wrong with a row, in words. Nothing when it is as it should be. */
function rowProblems({ id, row, link }: Row, rules: RowRules): string[] {
  const post = byId.get(id);
  if (!post) return [`${id}: not a published post`];

  const problems: string[] = [];
  const lang = String(post.frontmatter.lang ?? "ko");
  const title = collapse(String(post.frontmatter.title));
  const description = collapse(String(post.frontmatter.description));
  const date = rules.date(post.published);
  const [firstTag] = postTags(post);
  const rowText = textOf(row);

  if (textOf(link) !== title) {
    problems.push(`the link reads "${textOf(link)}", not the title`);
  }
  if (
    !link.getAttribute("style")?.includes(`view-transition-name: post-${id}`)
  ) {
    problems.push(`the title link does not carry post-${id}`);
  }
  if (link.closest("[lang]")?.getAttribute("lang") !== lang) {
    problems.push(`the title is not marked as ${lang}`);
  }

  const time = row.querySelector("time");
  if (time?.getAttribute("datetime") !== post.published.toISOString()) {
    problems.push("no <time> with the instant the post was published");
  } else if (textOf(time) !== date) {
    problems.push(`the date reads "${textOf(time)}", expected ${date}`);
  }

  const tagLink = row.querySelector('a[href^="/tags/"]');
  if (!tagLink || textOf(tagLink) !== `#${firstTag}`) {
    problems.push(`no link that reads #${firstTag}`);
  } else if (!existsInDist(tagLink.getAttribute("href") ?? "")) {
    problems.push(`the tag link goes to ${tagLink.getAttribute("href")}`);
  }

  const meta = new RegExp(
    `${escaped(date)} · (\\d+) min · #${escaped(firstTag)}`
  ).exec(rowText);
  if (!meta) {
    problems.push(`no "${date} · N min · #${firstTag}" in "${rowText}"`);
  } else {
    // The raw Markdown holds all the rendered text and its own syntax, so
    // its estimate is a ceiling.
    const ceiling = readingMinutes(post.body);
    const minutes = Number(meta[1]);
    if (minutes < Math.ceil(ceiling / 2) || minutes > ceiling) {
      problems.push(`${minutes} min does not fit a post of ${ceiling} min`);
    }
  }

  const paragraph = row
    .querySelectorAll("p")
    .find(candidate => textOf(candidate) === description);
  if (rules.description && !paragraph) {
    problems.push("the description is missing");
  } else if (!rules.description && rowText.includes(description)) {
    problems.push("the description shows in a compact row");
  } else if (
    paragraph &&
    paragraph.closest("[lang]")?.getAttribute("lang") !== lang
  ) {
    problems.push(`the description is not marked as ${lang}`);
  }

  return problems.map(problem => `${id}: ${problem}`);
}

const pagePathOf = (base: string, page: number): string =>
  page === 1 ? base : `${base}/${page}`;

/** What the pagination of one page of a list has to say and link to. */
function paginationProblems(
  base: string,
  page: number,
  last: number
): string[] {
  const path = pagePathOf(base, page);
  const nav = only(loadMain(path), 'nav[aria-label="Pagination"]');
  const hrefOf = (rel: string): string | undefined =>
    nav.querySelector(`a[rel="${rel}"]`)?.getAttribute("href");
  const labelOf = (rel: string): string | undefined => {
    const link = nav.querySelector(`a[rel="${rel}"]`);
    return link ? textOf(link) : undefined;
  };

  const expected = {
    position: `Page ${page} of ${last}`,
    prev: page > 1 ? pagePathOf(base, page - 1) : undefined,
    next: page < last ? pagePathOf(base, page + 1) : undefined,
  };
  const problems: string[] = [];
  if (!textOf(nav).includes(expected.position)) {
    problems.push(`does not say "${expected.position}": "${textOf(nav)}"`);
  }
  if (hrefOf("prev") !== expected.prev) {
    problems.push(`rel=prev goes to ${hrefOf("prev")}, not ${expected.prev}`);
  }
  if (hrefOf("next") !== expected.next) {
    problems.push(`rel=next goes to ${hrefOf("next")}, not ${expected.next}`);
  }
  if (expected.prev && !labelOf("prev")?.includes("Previous")) {
    problems.push(`rel=prev reads "${labelOf("prev")}"`);
  }
  if (expected.next && !labelOf("next")?.includes("Next")) {
    problems.push(`rel=next reads "${labelOf("next")}"`);
  }
  return problems.map(problem => `${path}: ${problem}`);
}

describe("home shows the intro, featured posts and year groups", () => {
  const main = loadMain("/");

  it("the intro keeps its heading, its sentence and its links", () => {
    expect(main.querySelectorAll("h1").map(textOf)).toEqual([
      "jinsoo's dev notes",
    ]);
    expect(textOf(main)).toContain(INTRO);

    // A mail link counts by its scheme, so no address is spelled out here.
    const links = main.querySelectorAll("a[href]").map(link => {
      const href = link.getAttribute("href") ?? "";
      return [textOf(link), href.startsWith("mailto:") ? "mailto:" : href];
    });
    const profileTargets = new Set(PROFILE_LINKS.map(([, href]) => href));
    expect(links.filter(([, href]) => profileTargets.has(href))).toEqual(
      PROFILE_LINKS
    );
  });

  it("the featured section holds the featured posts, newest first", () => {
    expect(featured.length).toBeGreaterThan(0);

    const heading = only(main, "#featured-title");
    expect(heading.tagName).toBe("H2");
    expect(textOf(heading)).toBe("Featured");

    const rows = rowsOf(
      only(main, 'section[aria-labelledby="featured-title"]')
    );
    expect(idsOf(rows)).toEqual(featured.map(post => post.id));
    expect(rows.flatMap(row => rowProblems(row, FULL_ROW))).toEqual([]);
  });

  it("the newest other posts sit under the year they were published", () => {
    expect(recent).toHaveLength(RECENT_ROWS);

    const headings = main.querySelectorAll('h2[id^="year-"]');
    const years = headings.map(heading => Number(textOf(heading)));
    expect(headings.map(heading => heading.id)).toEqual(
      years.map(year => `year-${year}`)
    );
    // The posts come newest first, so their years do too.
    expect(years).toEqual([
      ...new Set(recent.map(post => seoulYear(post.published))),
    ]);

    const rows = years.flatMap(year =>
      rowsOf(only(main, `section[aria-labelledby="year-${year}"]`)).map(
        row => ({ ...row, year })
      )
    );
    expect(rows.map(({ id, year }) => ({ id, year }))).toEqual(
      recent.map(post => ({ id: post.id, year: seoulYear(post.published) }))
    );
    expect(rows.flatMap(row => rowProblems(row, COMPACT_ROW))).toEqual([]);
  });

  it("a link to all posts follows the lists", () => {
    const links = main
      .querySelectorAll('a[href="/posts"]')
      .filter(link => textOf(link).startsWith("All posts"));

    expect(links).toHaveLength(1);
  });

  it("no post is linked twice", () => {
    expect(idsOf(rowsOf(main))).toEqual(
      [...featured, ...recent].map(post => post.id)
    );
  });
});

describe("posts pages show six rows in publish order", () => {
  it("every page but the last has six rows, and no page follows the last", () => {
    expect(pageCount).toBeGreaterThan(1);

    for (let page = 1; page <= pageCount; page++) {
      const main = loadMain(pagePathOf("/posts", page));
      const expected = posts
        .slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE)
        .map(post => post.id);

      expect(idsOf(rowsOf(main)), `page ${page}`).toEqual(expected);
      expect(main.querySelectorAll("h1").map(textOf)).toEqual(["Posts"]);
    }
    expect(existsInDist(pagePathOf("/posts", pageCount + 1))).toBe(false);
  });

  it("a row shows the title, the description, the date, the minutes and the first tag", () => {
    const problems = Array.from({ length: pageCount }, (_, index) =>
      rowsOf(loadMain(pagePathOf("/posts", index + 1)))
    )
      .flat()
      .flatMap(row => rowProblems(row, FULL_ROW));

    expect(problems).toEqual([]);
  });

  it("pagination names the page and links the pages next to it", () => {
    const problems = Array.from({ length: pageCount }, (_, index) =>
      paginationProblems("/posts", index + 1, pageCount)
    ).flat();

    expect(problems).toEqual([]);
  });

  it("pagination of a tag stays under that tag", () => {
    expect(existsInDist("/tags/development/2")).toBe(true);
    expect(existsInDist("/tags/development/3")).toBe(false);

    expect([
      ...paginationProblems("/tags/development", 1, 2),
      ...paginationProblems("/tags/development", 2, 2),
    ]).toEqual([]);
  });
});

describe("row titles and post titles share a view-transition-name", () => {
  it("the h1 of a post carries the name its rows carry", () => {
    const missing = posts
      .filter(({ id }) => {
        const style = loadMain(`/posts/${id}`)
          .querySelector("h1")
          ?.getAttribute("style");
        return !style?.includes(`view-transition-name: post-${id}`);
      })
      .map(post => post.id);

    expect(missing).toEqual([]);
  });

  it("every row on the home page and the posts pages carries it on its link", () => {
    const paths = [
      "/",
      ...Array.from({ length: pageCount }, (_, index) =>
        pagePathOf("/posts", index + 1)
      ),
    ];
    const missing = paths.flatMap(path =>
      rowsOf(loadMain(path))
        .filter(
          ({ id, link }) =>
            !link
              .getAttribute("style")
              ?.includes(`view-transition-name: post-${id}`)
        )
        .map(({ id }) => `${path}: ${id}`)
    );

    expect(missing).toEqual([]);
  });
});
