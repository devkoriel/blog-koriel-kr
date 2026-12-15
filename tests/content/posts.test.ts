import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TAG_GROUPS } from "@/data/tag-groups";
import { OTHER_TAGS, tagSlug } from "@/utils/tags";
import { SITE_ORIGIN } from "@/utils/url";
import {
  descriptionProblems,
  isRemoteImage,
  publicPathOf,
} from "./frontmatter";
import {
  altProblem,
  bareUrls,
  endsInHangul,
  listMarkdownFiles,
  loadPosts,
  locate,
  postTags,
  scanBody,
} from "./scan";

// Ghost stamped every post it held with a new modified date on these two
// days. Those dates say nothing about when a post last changed.
const GHOST_BULK_SAVE_DAYS = ["2018-08-22", "2023-03-18"];

const PUBLIC_DIR = fileURLToPath(new URL("../../public", import.meta.url));

const posts = loadPosts();

/** Every spelling of a tag in use, under the slug the site gives it. */
function tagNamesBySlug(): Map<string, Set<string>> {
  const names = new Map<string, Set<string>>();
  for (const name of posts.flatMap(postTags)) {
    const slug = tagSlug(name);
    names.set(slug, (names.get(slug) ?? new Set()).add(name));
  }
  return names;
}

describe("post files", () => {
  // A post in a folder would get a slash in its id, and with it in its URL,
  // its social card path and its view-transition name.
  it("posts live directly in src/data/blog", () => {
    const files = listMarkdownFiles();

    expect(files.length).toBeGreaterThan(0);
    expect(files.filter(file => file.includes("/"))).toEqual([]);
  });
});

describe("post frontmatter", () => {
  it("has no modified date left over from a Ghost bulk save", () => {
    const stamped = posts
      .filter(({ frontmatter }) =>
        GHOST_BULK_SAVE_DAYS.includes(
          String(frontmatter.modDatetime).slice(0, 10)
        )
      )
      .map(post => post.id);

    expect(posts.length).toBeGreaterThan(0);
    expect(stamped).toEqual([]);
  });

  // The description stands under the title in lists, search results and
  // link previews, so it has to read as a summary on its own.
  it("descriptions are short plain summaries", () => {
    const poor = posts.flatMap(post =>
      descriptionProblems(String(post.frontmatter.description ?? "")).map(
        problem => `${post.id}: ${problem}`
      )
    );

    expect(poor).toEqual([]);
  });

  // A hotlinked image can change or vanish with the site that hosts it.
  it("ogImage is local when set", () => {
    const remote = posts.flatMap(post => {
      const image = post.frontmatter.ogImage;
      return typeof image === "string" && isRemoteImage(image, SITE_ORIGIN)
        ? [`${post.id}: ${image}`]
        : [];
    });

    expect(remote).toEqual([]);
  });

  it("a local ogImage names a file in public", () => {
    const missing = posts.flatMap(post => {
      const image = post.frontmatter.ogImage;
      const path =
        typeof image === "string"
          ? publicPathOf(image, SITE_ORIGIN)
          : undefined;
      return path === undefined || existsSync(join(PUBLIC_DIR, path))
        ? []
        : [`${post.id}: ${path}`];
    });

    expect(missing).toEqual([]);
  });

  // The home page opens with the featured posts.
  it("at least one post is featured", () => {
    const featured = posts
      .filter(({ frontmatter }) => frontmatter.featured === true)
      .map(post => post.id);

    expect(featured).not.toEqual([]);
  });
});

describe("tags", () => {
  // Two names with one slug share a tag page, as "c" and "c++" once did.
  it("no two tag names share a slug", () => {
    const names = tagNamesBySlug();

    const shared = [...names]
      .filter(([, spellings]) => spellings.size > 1)
      .map(([slug, spellings]) => `${slug}: ${[...spellings].join(", ")}`);

    expect(names.size).toBeGreaterThan(0);
    expect(shared).toEqual([]);
  });

  // The post page would link to the tag twice.
  it("no post lists a tag twice", () => {
    const repeats = posts.flatMap(post => {
      const slugs = postTags(post).map(tagSlug);
      return slugs
        .filter((slug, index) => slugs.indexOf(slug) !== index)
        .map(slug => `${post.id}: ${slug}`);
    });

    expect(repeats).toEqual([]);
  });

  it("tag groups only name tags that exist", () => {
    const inUse = tagNamesBySlug();

    const unused = TAG_GROUPS.flatMap(({ name, slugs }) =>
      slugs.filter(slug => !inUse.has(slug)).map(slug => `${name}: ${slug}`)
    );

    expect(TAG_GROUPS.length).toBeGreaterThan(0);
    expect(unused).toEqual([]);
  });

  it("no tag group lists a slug twice", () => {
    const listed = TAG_GROUPS.flatMap(group => group.slugs);

    const repeated = listed.filter(
      (slug, index) => listed.indexOf(slug) !== index
    );

    expect(repeated).toEqual([]);
  });

  // The tags page would show two sections under one heading.
  it("tag groups have names of their own, and none takes the name of the rest", () => {
    const names = TAG_GROUPS.map(group => group.name);

    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain(OTHER_TAGS);
  });
});

describe("post bodies", () => {
  // Without its closing marker, a fence turns the rest of a post into code.
  it("every code fence closes", () => {
    const open = posts.flatMap(post =>
      scanBody(post.body)
        .fences.filter(fence => !fence.closed)
        .map(fence => locate(post, fence.line))
    );

    expect(open).toEqual([]);
  });

  // The layout gives each page its one h1, the title of the post.
  it("posts have no H1 in the body", () => {
    const h1s = posts.flatMap(post =>
      scanBody(post.body)
        .headings.filter(heading => heading.depth === 1)
        .map(heading => locate(post, heading.line))
    );

    expect(h1s).toEqual([]);
  });

  // A block without a language is not highlighted and shows no label.
  it("every fenced code block names a language", () => {
    const unnamed = posts.flatMap(post =>
      scanBody(post.body)
        .fences.filter(fence => fence.lang === "")
        .map(fence => locate(post, fence.line))
    );

    expect(unnamed).toEqual([]);
  });

  it("every image has a real alt", () => {
    const poor = posts.flatMap(post =>
      scanBody(post.body).images.flatMap(image => {
        const problem = altProblem(image);
        return problem === undefined
          ? []
          : [`${locate(post, image.line)} ${problem}: ${image.src}`];
      })
    );

    expect(poor).toEqual([]);
  });

  // Ghost wrote footnotes as links to ids that the pages never had.
  it("no Ghost footnote links remain", () => {
    const links = posts.flatMap(post =>
      scanBody(post.body).outsideFences.flatMap((text, index) =>
        text.includes("](#fn") ? [locate(post, index + 1)] : []
      )
    );

    expect(links).toEqual([]);
  });

  // A URL with no space before 에서 or 를 takes the particle into the link.
  it("no bare URL swallows a Hangul particle", () => {
    const swallowed = posts.flatMap(post =>
      scanBody(post.body).outsideFences.flatMap((text, index) =>
        bareUrls(text)
          .filter(endsInHangul)
          .map(url => `${locate(post, index + 1)} ${url}`)
      )
    );

    expect(swallowed).toEqual([]);
  });
});
