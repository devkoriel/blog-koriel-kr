import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BLOG_DIR,
  loadPosts,
  locate,
  postTags,
  scanBody,
  type SourcePost,
} from "./scan";

const md = (...lines: string[]): string => lines.join("\n");

function post(frontmatter: Record<string, unknown>): SourcePost {
  return { id: "a-post", frontmatter, body: "text", bodyLine: 9 };
}

describe("scanBody", () => {
  it("lists headings with their depth and line", () => {
    const { headings } = scanBody(
      md("# One", "", "text", "   ### Three", "#hashtag", "#", "####### 7")
    );

    expect(headings).toEqual([
      { depth: 1, line: 1 },
      { depth: 3, line: 4 },
      { depth: 1, line: 6 },
    ]);
  });

  it("sees a heading that starts a list item or a block quote", () => {
    const { headings } = scanBody(
      md(
        "- ### In a bullet",
        "1. ## Numbered",
        "> # Quoted",
        ">## Tight",
        "> - #### Both",
        "- plain # not one",
        "-# not a list"
      )
    );

    expect(headings).toEqual([
      { depth: 3, line: 1 },
      { depth: 2, line: 2 },
      { depth: 1, line: 3 },
      { depth: 2, line: 4 },
      { depth: 4, line: 5 },
    ]);
  });

  it("does not take a comment inside a fence for a heading", () => {
    const { headings } = scanBody(md("```bash", "# install", "```", "## Real"));

    expect(headings).toEqual([{ depth: 2, line: 4 }]);
  });

  it("lists fences with the language they name and the line they open on", () => {
    const { fences } = scanBody(
      md("text", "```ts", "const a = 1;", "```", "", "~~~", "plain", "~~~")
    );

    expect(fences).toEqual([
      { lang: "ts", line: 2, closed: true },
      { lang: "", line: 6, closed: true },
    ]);
  });

  it("takes the language from the first word after the marker", () => {
    const { fences } = scanBody(md('``` js title="a.js" {1,3}', "x", "```"));

    expect(fences).toEqual([{ lang: "js", line: 1, closed: true }]);
  });

  it("closes a fence only with its own marker, at least as long", () => {
    const { fences, headings } = scanBody(
      md("````md", "```js", "# not a heading", "```", "~~~~", "````", "# After")
    );

    expect(fences).toEqual([{ lang: "md", line: 1, closed: true }]);
    expect(headings).toEqual([{ depth: 1, line: 7 }]);
  });

  it("does not close a fence on a marker that text follows", () => {
    const { fences, outsideFences } = scanBody(
      md("```", "``` not the end", "```", "after")
    );

    expect(fences).toEqual([{ lang: "", line: 1, closed: true }]);
    expect(outsideFences).toEqual(["", "", "", "after"]);
  });

  it("sees a fence inside a list item or a block quote", () => {
    const { fences, headings } = scanBody(
      md(
        "1. Step",
        "",
        "    ```bash",
        "    # comment",
        "    ```",
        "",
        "> ```",
        "> # quoted",
        "> ```"
      )
    );

    expect(fences).toEqual([
      { lang: "bash", line: 3, closed: true },
      { lang: "", line: 7, closed: true },
    ]);
    expect(headings).toEqual([]);
  });

  it("does not take inline code at the start of a line for a fence", () => {
    const { fences } = scanBody(md("```inline``` and more text", "", "next"));

    expect(fences).toEqual([]);
  });

  it("says when a fence never closes", () => {
    const { fences, outsideFences } = scanBody(
      md("before", "```js", "let a;", "# trailing")
    );

    expect(fences).toEqual([{ lang: "js", line: 2, closed: false }]);
    expect(outsideFences).toEqual(["before", "", "", ""]);
  });

  it("lists images with their alt, source and title", () => {
    const { images } = scanBody(
      md(
        "![A cat](/images/blog/cat.webp)",
        "",
        'Text ![](/a.webp) and ![Two words](</b c.webp> "A title") end',
        "![alt \\] bracket](/c_(1).webp 'single')"
      )
    );

    expect(images).toEqual([
      { alt: "A cat", src: "/images/blog/cat.webp", line: 1 },
      { alt: "", src: "/a.webp", line: 3 },
      { alt: "Two words", src: "/b c.webp", title: "A title", line: 3 },
      { alt: "alt ] bracket", src: "/c_(1).webp", title: "single", line: 4 },
    ]);
  });

  it("finds an image inside a link, and takes no link for an image", () => {
    const { images } = scanBody("[text](/page) and [![badge](/b.svg)](/link)");

    expect(images).toEqual([{ alt: "badge", src: "/b.svg", line: 1 }]);
  });

  it("ignores an image inside a fence", () => {
    const { images } = scanBody(md("```md", "![alt](/a.webp)", "```"));

    expect(images).toEqual([]);
  });

  it("returns the lines outside fences on their own line numbers", () => {
    const { outsideFences } = scanBody(md("one", "```", "two", "```", "three"));

    expect(outsideFences).toEqual(["one", "", "", "", "three"]);
  });

  it("reads Windows line endings", () => {
    const { headings, fences } = scanBody(
      "# A\r\n```js\r\nx\r\n```\r\n## B\r\n"
    );

    expect(headings).toEqual([
      { depth: 1, line: 1 },
      { depth: 2, line: 5 },
    ]);
    expect(fences).toEqual([{ lang: "js", line: 2, closed: true }]);
  });
});

describe("loadPosts", () => {
  it("knows the line of the file on which each body starts", () => {
    const posts = loadPosts();

    const wrong = posts.filter(({ id, body, bodyLine }) => {
      const lines = readFileSync(path.join(BLOG_DIR, `${id}.md`), "utf8").split(
        "\n"
      );
      const closesFrontmatter = lines[bodyLine - 2] === "---";
      return !closesFrontmatter || lines[bodyLine - 1] !== body.split("\n")[0];
    });

    expect(posts.length).toBeGreaterThan(0);
    expect(wrong.map(({ id }) => id)).toEqual([]);
  });
});

describe("locate", () => {
  it("names a line of the body the way an editor does", () => {
    expect(locate(post({}), 1)).toBe("a-post.md:9");
    expect(locate(post({}), 4)).toBe("a-post.md:12");
  });
});

describe("postTags", () => {
  it("returns the tags as written", () => {
    expect(postTags(post({ tags: ["c++", "개발-방법"] }))).toEqual([
      "c++",
      "개발-방법",
    ]);
  });

  it("falls back to the tag the site gives a post without tags", () => {
    expect(postTags(post({}))).toEqual(["others"]);
  });

  it.each([
    ["a tag that is a number", { tags: ["go", 2024] }],
    ["tags that are not a list", { tags: "go" }],
  ])("rejects %s", (_case, frontmatter) => {
    expect(() => postTags(post(frontmatter))).toThrow(/a-post/);
  });
});
