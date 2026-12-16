import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { imageSize } from "image-size";
import { describe, expect, it } from "vitest";
import { TAG_GROUPS } from "@/data/tag-groups";
import { OTHER_TAGS, tagSlug } from "@/utils/tags";
import { SITE_ORIGIN } from "@/utils/url";
import {
  descriptionProblems,
  isRemoteImage,
  publicPathOf,
} from "./frontmatter";
import { BLOG_IMAGES, imageProblems, imageUses } from "./images";
import {
  altProblem,
  bareUrls,
  emptySections,
  endsInHangul,
  listMarkdownFiles,
  loadPosts,
  locate,
  postTags,
  scanBody,
  type SourcePost,
} from "./scan";

// Ghost stamped every post it held with a new modified date on these two
// days. Those dates say nothing about when a post last changed.
const GHOST_BULK_SAVE_DAYS = ["2018-08-22", "2023-03-18"];

const PUBLIC_DIR = fileURLToPath(new URL("../../public", import.meta.url));
const BLOG_IMAGE_DIR = join(PUBLIC_DIR, BLOG_IMAGES);

// Headings that stand over nothing, each for a reason of its own, quoted as
// the post writes them.
const KNOWN_EMPTY_SECTIONS: ReadonlyMap<string, readonly string[]> = new Map([
  // A title over the sections that follow it at the same depth.
  [
    "building-an-inclusive-code-review-culture",
    ["## Plaid의 코드 리뷰 가이드라인"],
  ],
  // The video did not survive the Ghost export.
  ["yonsei-yscec-notice-fetch-tool", ["## Video"]],
]);

// Code that Ghost showed from a gist. The export dropped the embeds, so the
// posts hold the code itself: under which heading (the nth with that text),
// and what only that file holds together.
const RESTORED_CODE = [
  {
    id: "fibonacci-sequence-with-fork",
    heading: "## 피보나치 출력 예제",
    nth: 1,
    holds: ["fork();", "Child forked."],
  },
  {
    id: "udp-tcp-communication-example",
    heading: "### 1. server.c",
    nth: 1,
    holds: ["SOCK_DGRAM", "bind("],
  },
  {
    id: "udp-tcp-communication-example",
    heading: "### 2. client.c",
    nth: 1,
    holds: ["SOCK_DGRAM", "sendto("],
  },
  {
    id: "udp-tcp-communication-example",
    heading: "### 1. server.c",
    nth: 2,
    holds: ["SOCK_STREAM", "listen("],
  },
  {
    id: "udp-tcp-communication-example",
    heading: "### 2. client.c",
    nth: 2,
    holds: ["SOCK_STREAM", "connect("],
  },
];

const posts = loadPosts();

interface Section {
  /** The heading as the post writes it. */
  heading: string;
  line: number;
  /** The lines up to the next heading of any depth. */
  text: string;
  hasCode: boolean;
}

function sectionsOf(post: SourcePost): Section[] {
  const lines = post.body.split(/\r?\n/);
  const { headings, fences } = scanBody(post.body);
  return headings.map(({ line }, index) => {
    const end = headings.at(index + 1)?.line ?? lines.length + 1;
    return {
      heading: lines[line - 1].trim(),
      line,
      text: lines.slice(line, end - 1).join("\n"),
      hasCode: fences.some(fence => fence.line > line && fence.line < end),
    };
  });
}

/** The files under public/images/blog, each by its path inside that folder. */
function listBlogImages(): string[] {
  return readdirSync(BLOG_IMAGE_DIR, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && !entry.name.startsWith("."))
    .map(entry =>
      relative(BLOG_IMAGE_DIR, join(entry.parentPath, entry.name))
        .split(sep)
        .join("/")
    )
    .sort();
}

/** The format and width of an image file. */
function measure(file: string): { type?: string; width: number } {
  try {
    return imageSize(readFileSync(join(BLOG_IMAGE_DIR, file)));
  } catch {
    // Not an image at all. Without a type, the format check reports it.
    return { width: 0 };
  }
}

/** The headings of a post that stand over nothing, as the post writes them. */
function emptyHeadings(post: SourcePost): { text: string; line: number }[] {
  const lines = post.body.split(/\r?\n/);
  return emptySections(scanBody(post.body)).map(({ line }) => ({
    text: lines[line - 1].trim(),
    line,
  }));
}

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

  // A heading with nothing under it marks an embed that the Ghost export
  // dropped: a gist or a video.
  it("every section has something under its heading", () => {
    const empty = posts.flatMap(post => {
      const known = KNOWN_EMPTY_SECTIONS.get(post.id) ?? [];
      return emptyHeadings(post)
        .filter(heading => !known.includes(heading.text))
        .map(heading => `${locate(post, heading.line)} ${heading.text}`);
    });

    expect(empty).toEqual([]);
  });

  it("the known empty sections are still empty", () => {
    const filled = [...KNOWN_EMPTY_SECTIONS].flatMap(([id, headings]) => {
      const post = posts.find(candidate => candidate.id === id);
      const empty = post ? emptyHeadings(post).map(({ text }) => text) : [];
      return headings
        .filter(heading => !empty.includes(heading))
        .map(heading => `${id}: ${heading}`);
    });

    expect(filled).toEqual([]);
  });

  it("the code that Ghost showed from a gist sits under its heading", () => {
    const missing = RESTORED_CODE.flatMap(({ id, heading, nth, holds }) => {
      const post = posts.find(candidate => candidate.id === id);
      const section = post
        ? sectionsOf(post).filter(found => found.heading === heading)[nth - 1]
        : undefined;
      const shown =
        section?.hasCode === true &&
        holds.every(part => section.text.includes(part));
      return shown
        ? []
        : [`${id}: ${heading} (${nth}) lacks ${holds.join(" and ")}`];
    });

    expect(missing).toEqual([]);
  });
});

describe("images", () => {
  const files = listBlogImages();
  const uses = imageUses(posts, SITE_ORIGIN);

  // A file that no post uses still ships with every deploy.
  it("every image file is referenced by a post", () => {
    expect(files.filter(file => !uses.has(file))).toEqual([]);
  });

  it("every image a post uses is in public/images/blog", () => {
    expect([...uses.keys()].filter(file => !files.includes(file))).toEqual([]);
  });

  // public/ is served as it is, so nothing resizes or converts these files.
  it("images are WebP and small enough", () => {
    const problems = files.flatMap(file => {
      const use = uses.get(file);
      if (!use) return [];
      const { type, width } = measure(file);
      return imageProblems({ file, type, width, ...use }).map(
        problem => `${file}: ${problem}`
      );
    });

    expect(problems).toEqual([]);
  });
});
