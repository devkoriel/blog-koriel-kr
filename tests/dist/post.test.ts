import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { readingMinutes } from "@/utils/reading-time";
import { loadPublishedPosts, scanBody } from "../content/scan";
import {
  linkedPostSlugs,
  listPages,
  loadMain,
  postSlugOf,
  readDist,
} from "./site";

const TIME_ZONE = "Asia/Seoul";
const DAY_IN_MS = 24 * 60 * 60 * 1000;

const posts = loadPublishedPosts();
const allIds = posts.map(post => post.id);
const knownIds = new Set(allIds);
const mains = new Map(
  posts.map(post => [post.id, loadMain(`/posts/${post.id}`)])
);

/** The posts that changed a day or more after they were published. */
const updatedPosts = posts.flatMap(({ id, published, modified }) =>
  modified !== undefined &&
  modified.getTime() - published.getTime() >= DAY_IN_MS
    ? [{ id, modified }]
    : []
);

function mainOf(id: string): HTMLElement {
  const main = mains.get(id);
  if (!main) throw new Error(`No page was loaded for ${id}.`);
  return main;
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

/** The post that the "Previous" or "Next" link outside the article opens. */
function adjacentPost(
  main: HTMLElement,
  label: "Previous" | "Next"
): string | undefined {
  const link = main
    .querySelectorAll("a[href]")
    .filter(anchor => !anchor.closest("article"))
    .find(anchor => anchor.text.trim().startsWith(label));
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

/** The minutes in the "N min read" label, or NaN when there is none. */
function shownMinutes(main: HTMLElement): number {
  const label = main
    .querySelectorAll("span")
    .map(span => span.text.trim())
    .find(text => /^\d+ min read$/.test(text));
  return label === undefined ? Number.NaN : Number.parseInt(label, 10);
}

describe("post pages in the built site", () => {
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

  it("an update reads as the word and its date in Seoul", () => {
    const labels = updatedPosts.map(({ id, modified }) => {
      const label = timeFor(mainOf(id), modified)?.parentNode?.text;
      return `${id}: ${label?.replace(/\s+/g, " ").trim()}`;
    });

    expect(labels).toEqual(
      updatedPosts.map(
        ({ id, modified }) => `${id}: updated ${seoulDate(modified)}`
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
      const article = mainOf(id).querySelector("article");
      if (!article) return [`${id}: no <article>`];

      const scanned = scanBody(body);
      const counts = [
        ["code blocks", scanned.fences.length, "pre"],
        ["images", scanned.images.length, "img"],
        ["headings", scanned.headings.length, "h1, h2, h3, h4, h5, h6"],
      ] as const;
      return counts.flatMap(([what, found, selector]) => {
        // The renderer gives the footnotes a heading that no post wrote.
        const rendered = article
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
