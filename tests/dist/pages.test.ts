import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { TAG_GROUPS } from "@/data/tag-groups";
import { readingMinutes } from "@/utils/reading-time";
import { OTHER_TAGS, tagSlug } from "@/utils/tags";
import { loadPublishedPosts, postTags } from "../content/scan";
import { existsInDist, loadMain, loadPage, postSlugOf, tagChips } from "./site";

const TIME_ZONE = "Asia/Seoul";
/** How many featured posts the home page has room for. */
const FEATURED_SLOTS = 3;
/** How many other posts the home page lists under their years. */
const RECENT_ROWS = 10;
const ROWS_PER_PAGE = 6;
/** How many posts the page for a missing address offers. */
const NOT_FOUND_ROWS = 5;
/** A tag with more posts than one page holds. */
const BUSY_TAG = "development";
const NOT_FOUND_COPY =
  "The page you asked for does not exist. Search the blog or pick a recent post.";
const ABOUT_SOURCE = fileURLToPath(
  new URL("../../src/pages/about.md", import.meta.url)
);
const MONTHS = [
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
const pagesFor = (count: number): number => Math.ceil(count / ROWS_PER_PAGE);
/** The published posts that have the tag with this slug, newest first. */
const taggedWith = (slug: string): typeof posts =>
  posts.filter(post => postTags(post).some(name => tagSlug(name) === slug));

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
// Jamo, compatibility jamo and whole syllables, by their code points.
const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;
/** The lang a short label has to carry on a page that is not in Korean. */
const langOfLabel = (label: string): string | undefined =>
  HANGUL.test(label) ? "ko" : undefined;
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
/** A compact row outside a year group, which has to say the year itself. */
const DATED_COMPACT_ROW: RowRules = { date: seoulDate, description: false };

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
  } else if (tagLink.getAttribute("lang") !== langOfLabel(firstTag)) {
    problems.push(`#${firstTag} is marked as ${tagLink.getAttribute("lang")}`);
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
    const base = `/tags/${BUSY_TAG}`;
    const last = pagesFor(taggedWith(BUSY_TAG).length);
    expect(last).toBeGreaterThan(1);
    expect(existsInDist(pagePathOf(base, last))).toBe(true);
    expect(existsInDist(pagePathOf(base, last + 1))).toBe(false);

    const problems = Array.from({ length: last }, (_, index) =>
      paginationProblems(base, index + 1, last)
    ).flat();
    expect(problems).toEqual([]);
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

describe("tags page groups tags in the defined order", () => {
  const main = loadMain("/tags");
  const sections = main.querySelectorAll("section[aria-labelledby]");
  const chipsBySection = (): {
    section: string;
    path: string;
    count: number;
  }[] =>
    sections.flatMap(section =>
      tagChips(section).map(({ path, count }) => ({
        section: textOf(only(section, "h2")),
        path,
        count,
      }))
    );

  it("the sections come in the order of the design, with Other last", () => {
    expect(main.querySelectorAll("h1").map(textOf)).toEqual(["Tags"]);
    expect(main.querySelectorAll("h2").map(textOf)).toEqual([
      "Infra and DevOps",
      "Languages",
      "Tools",
      "AI",
      "Life and career",
      "Other",
    ]);
    expect(sections.map(section => textOf(only(section, "h2")))).toEqual(
      main.querySelectorAll("h2").map(textOf)
    );
  });

  it("every tag has one chip, in its section, with the number of its posts", () => {
    // A tag that two groups list belongs to the first of them.
    const sectionOf = new Map(
      [...TAG_GROUPS]
        .reverse()
        .flatMap(({ name, slugs }) => slugs.map(slug => [slug, name] as const))
    );
    const slugs = [
      ...new Set(posts.flatMap(post => postTags(post).map(tagSlug))),
    ];
    const byPath = (a: { path: string }, b: { path: string }): number =>
      a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

    expect(slugs.length).toBeGreaterThan(0);
    expect(chipsBySection().sort(byPath)).toEqual(
      slugs
        .map(slug => ({
          section: sectionOf.get(slug) ?? OTHER_TAGS,
          path: `/tags/${slug}`,
          count: taggedWith(slug).length,
        }))
        .sort(byPath)
    );
  });

  it("a chip spells its tag as the posts do and links to the page of that tag", () => {
    const chips = tagChips(main);
    const wrong = chips.filter(
      ({ name, path }) =>
        path !== `/tags/${tagSlug(name)}` || !existsInDist(path)
    );
    expect(wrong).toEqual([]);

    // "c++" has its own page and count, apart from "c".
    expect(chips.find(chip => chip.path === "/tags/cpp")).toEqual({
      name: "c++",
      path: "/tags/cpp",
      count: taggedWith("cpp").length,
    });
    expect(taggedWith("cpp").length).not.toBe(taggedWith("c").length);
  });

  it("a section shows its most used tags first", () => {
    expect(sections.length).toBeGreaterThan(0);

    for (const section of sections) {
      const counts = tagChips(section).map(chip => chip.count);
      expect(counts, textOf(only(section, "h2"))).toEqual(
        [...counts].sort((a, b) => b - a)
      );
    }
  });
});

describe("tag pages show the tag, its count and rows", () => {
  it("the heading names the tag and the page says how many posts have it", () => {
    const chips = tagChips(loadMain("/tags"));
    expect(chips.some(chip => chip.count === 1)).toBe(true);
    expect(chips.some(chip => chip.count > 1)).toBe(true);

    const problems = chips.flatMap(({ name, path, count }) => {
      const last = pagesFor(count);
      return Array.from({ length: last }, (_, index) => {
        const pagePath = pagePathOf(path, index + 1);
        const main = loadMain(pagePath);
        const headings = main.querySelectorAll("h1").map(textOf);
        // The line under the heading opens with the count: "12 posts, ...".
        const lines = only(main, "header").querySelectorAll("p").map(textOf);
        const says =
          count === 1 ? /^1 post\b/ : new RegExp(`^${count} posts\\b`);
        return [
          ...(headings.length === 1 && headings[0] === `#${name}`
            ? []
            : [`h1 reads "${headings.join(" | ")}", not #${name}`]),
          ...(lines.some(line => says.test(line))
            ? []
            : [`no line counts ${count}: "${lines.join(" | ")}"`]),
        ].map(problem => `${pagePath}: ${problem}`);
      }).flat();
    });

    expect(problems).toEqual([]);
  });

  it("the pages of a tag hold its posts six to a page, as the posts list shows them", () => {
    const chips = tagChips(loadMain("/tags"));
    const problems = chips.flatMap(({ path, count }) => {
      const tagged = taggedWith(path.replace("/tags/", ""));
      const last = pagesFor(count);
      const pages = Array.from({ length: last }, (_, index) => {
        const pagePath = pagePathOf(path, index + 1);
        const rows = rowsOf(loadMain(pagePath));
        const expected = tagged
          .slice(index * ROWS_PER_PAGE, (index + 1) * ROWS_PER_PAGE)
          .map(post => post.id);
        return [
          ...(idsOf(rows).join() === expected.join()
            ? []
            : [
                `${pagePath}: lists ${idsOf(rows).join()}, not ${expected.join()}`,
              ]),
          ...rows
            .flatMap(row => rowProblems(row, FULL_ROW))
            .map(problem => `${pagePath}: ${problem}`),
        ];
      }).flat();
      return existsInDist(pagePathOf(path, last + 1))
        ? [...pages, `${path}: a page follows page ${last}`]
        : pages;
    });

    expect(problems).toEqual([]);
    // One tag at least fills a second page.
    expect(pagesFor(taggedWith(BUSY_TAG).length)).toBeGreaterThan(1);
  });
});

describe("archive groups by year then month", () => {
  const main = loadMain("/archives");
  const pad = (value: number): string => String(value).padStart(2, "0");

  interface MonthOfPosts {
    year: number;
    month: number;
    ids: string[];
  }

  /** The posts by Seoul year and month, in the order they come: newest first. */
  const expectedMonths = posts.reduce<MonthOfPosts[]>((months, post) => {
    const year = seoulYear(post.published);
    const month = Number(seoulDate(post.published).slice(5, 7));
    const last = months.at(-1);
    return last && last.year === year && last.month === month
      ? [...months.slice(0, -1), { ...last, ids: [...last.ids, post.id] }]
      : [...months, { year, month, ids: [post.id] }];
  }, []);

  it("years come newest first under h2 headings", () => {
    const years = [...new Set(expectedMonths.map(({ year }) => year))];
    expect(years).toEqual([...years].sort((a, b) => b - a));

    expect(main.querySelectorAll("h1").map(textOf)).toEqual(["Archive"]);
    const headings = main.querySelectorAll("h2");
    expect(headings.map(heading => Number(textOf(heading)))).toEqual(years);
    expect(headings.map(heading => heading.id)).toEqual(
      years.map(year => `year-${year}`)
    );
  });

  it("months come newest first within a year, each with its posts", () => {
    const shown = main
      .querySelectorAll('section[aria-labelledby^="year-"]')
      .flatMap(yearSection => {
        const year = Number(textOf(only(yearSection, "h2")));
        return yearSection
          .querySelectorAll('section[aria-labelledby^="month-"]')
          .map(monthSection => {
            const heading = only(monthSection, "h3");
            return {
              year,
              label: textOf(heading),
              id: heading.id,
              labelledBy: monthSection.getAttribute("aria-labelledby"),
              ids: idsOf(rowsOf(monthSection)),
            };
          });
      });

    expect(shown).toEqual(
      expectedMonths.map(({ year, month, ids }) => ({
        year,
        label: MONTHS[month - 1],
        id: `month-${year}-${pad(month)}`,
        labelledBy: `month-${year}-${pad(month)}`,
        ids,
      }))
    );
  });

  it("every post has one compact row that shows its month and day", () => {
    const rows = rowsOf(main);

    expect(idsOf(rows)).toEqual(posts.map(post => post.id));
    expect(rows.flatMap(row => rowProblems(row, COMPACT_ROW))).toEqual([]);
  });
});

describe("404 offers search and the five newest posts", () => {
  const main = loadMain("/404");

  it("says in plain words that the page is not there", () => {
    expect(main.querySelectorAll("h1").map(textOf)).toEqual(["Page not found"]);
    expect(textOf(main)).toContain(NOT_FOUND_COPY);
  });

  it("links to search with the control that opens it", () => {
    const link = only(main, 'a[href="/search"]');

    expect(link.hasAttribute("data-search-open")).toBe(true);
    expect(textOf(link)).not.toBe("");
  });

  it("lists the five newest posts, each with its full date", () => {
    const rows = rowsOf(main);

    expect(posts.length).toBeGreaterThan(NOT_FOUND_ROWS);
    expect(idsOf(rows)).toEqual(
      posts.slice(0, NOT_FOUND_ROWS).map(post => post.id)
    );
    expect(rows.flatMap(row => rowProblems(row, DATED_COMPACT_ROW))).toEqual(
      []
    );
  });
});

describe("search page holds the search box, with a note for a reader without JavaScript", () => {
  const page = loadPage("/search");
  const main = loadMain("/search");

  it("is titled Search and holds one search box like the dialog's", () => {
    expect(main.querySelectorAll("h1").map(textOf)).toEqual(["Search"]);

    const input = only(main, 'input[type="search"]');
    const list = only(main, 'ul[role="listbox"]');
    expect(input.getAttribute("role")).toBe("combobox");
    expect(input.getAttribute("aria-label")).toBe("Search posts");
    expect(list.id).not.toBe("");
    expect(input.getAttribute("aria-controls")).toBe(list.id);
    expect(textOf(only(main, '[role="status"]'))).toBe("Type to search.");
  });

  it("tells a reader without JavaScript that search needs it, and links the archive", () => {
    // A plain paragraph, which the page hides once its head script has run:
    // a browser driven with scripts off does not always show a noscript.
    const notes = main
      .querySelectorAll("p")
      .filter(note => textOf(note).includes("needs JavaScript"));

    expect(notes).toHaveLength(1);
    expect(notes[0].closest("noscript")).toBeNull();
    expect(notes[0].innerHTML).toContain('href="/archives"');
  });

  it("loads the style sheets of any other page, and nothing of Pagefind's own UI", () => {
    const sheetsOf = (root: HTMLElement): (string | undefined)[] =>
      root
        .querySelectorAll('link[rel="stylesheet"]')
        .map(link => link.getAttribute("href"));

    expect(sheetsOf(page)).toEqual(sheetsOf(loadPage("/")));
    expect(page.toString()).not.toMatch(/pagefind-ui|PagefindUI/);
  });
});

describe("about keeps its content", () => {
  const source = readFileSync(ABOUT_SOURCE, "utf8");
  const main = loadMain("/about");

  it("the headings of the page are the headings of about.md", () => {
    const title = /^title: "(.+)"$/m.exec(source)?.[1];
    const headings = [...source.matchAll(/^## (.+)$/gm)].map(([, heading]) =>
      heading.trim()
    );

    expect(title).toBeDefined();
    expect(headings.length).toBeGreaterThan(0);
    expect(main.querySelectorAll("h1").map(textOf)).toEqual([title]);
    expect(main.querySelectorAll("h2").map(textOf)).toEqual(headings);
  });

  it("every link of about.md is on the page", () => {
    const targets = [...source.matchAll(/\]\(([^)\s]+)\)/g)].map(
      ([, target]) => target
    );
    const hrefs = new Set(
      main.querySelectorAll("a[href]").map(link => link.getAttribute("href"))
    );

    expect(targets.length).toBeGreaterThan(0);
    expect(targets.filter(target => !hrefs.has(target))).toEqual([]);
  });
});

describe("a tag in Hangul is marked as Korean on a page in English", () => {
  it("the name in a chip is marked, and nothing else in a chip is", () => {
    const main = loadMain("/tags");
    const links = main.querySelectorAll('a[href^="/tags/"]');
    const names = tagChips(main).map(chip => chip.name);
    expect(names.some(name => HANGUL.test(name))).toBe(true);
    expect(names.some(name => !HANGUL.test(name))).toBe(true);

    const wrong = links.flatMap((link, index) => {
      const name = names[index];
      const marked = link
        .querySelectorAll("[lang]")
        .map(element => `${element.getAttribute("lang")}: ${textOf(element)}`);
      const expected = HANGUL.test(name) ? [`ko: ${name}`] : [];
      return marked.join() === expected.join()
        ? []
        : [`#${name} marks [${marked.join()}], not [${expected.join()}]`];
    });
    expect(wrong).toEqual([]);
  });

  it("the heading of its pages is marked, and no other tag's heading is", () => {
    const wrong = tagChips(loadMain("/tags")).flatMap(({ name, path, count }) =>
      Array.from({ length: pagesFor(count) }, (_, index) =>
        pagePathOf(path, index + 1)
      )
        .map(pagePath => ({
          pagePath,
          lang: only(loadMain(pagePath), "h1").getAttribute("lang"),
        }))
        .filter(({ lang }) => lang !== langOfLabel(name))
        .map(({ pagePath, lang }) => `${pagePath}: the h1 is marked as ${lang}`)
    );

    expect(wrong).toEqual([]);
  });
});
