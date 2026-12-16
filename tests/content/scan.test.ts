import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  altProblem,
  bareUrls,
  BLOG_DIR,
  emptySections,
  endsInHangul,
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

describe("emptySections", () => {
  /** The lines of the headings that stand over nothing. */
  const empty = (...lines: string[]): number[] =>
    emptySections(scanBody(md(...lines))).map(heading => heading.line);

  it("lists a heading that the next heading of its depth follows", () => {
    expect(empty("## One", "", "## Two", "", "text")).toEqual([1]);
  });

  it("lists a heading that a shallower heading follows", () => {
    expect(empty("## One", "", "### Part", "", "## Two", "", "text")).toEqual([
      3,
    ]);
  });

  it("lists a heading at the end of the post", () => {
    expect(empty("## One", "", "text", "", "## Video", "")).toEqual([5]);
  });

  it("takes a deeper heading for content", () => {
    expect(empty("## One", "", "### Part", "", "text")).toEqual([]);
  });

  it.each([
    "text",
    "- item",
    "> quote",
    "![alt](/images/blog/a.webp)",
    '<video src="/a.mp4"></video>',
  ])("takes %s for content", line => {
    expect(empty("## One", "", line, "", "## Two", "", "text")).toEqual([]);
  });

  it("takes a code block for content", () => {
    expect(
      empty("## One", "", "```c", "int x;", "```", "", "## Two", "", "text")
    ).toEqual([]);
  });

  it("does not take a code block of the next section for content", () => {
    expect(empty("## One", "", "## Two", "", "```c", "int x;", "```")).toEqual([
      1,
    ]);
  });

  it.each(["---", "***", "_ _ _", "<!-- 이미지 유실 -->", "   "])(
    "does not take %j for content",
    line => {
      expect(empty("## One", "", line, "", "## Two", "", "text")).toEqual([1]);
    }
  );

  it("gives an empty list for a post without headings", () => {
    expect(empty("text", "", "more text")).toEqual([]);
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

describe("bareUrls", () => {
  it("takes a bare URL with everything up to the next space", () => {
    expect(bareUrls("가이드는 https://a.example/x에서 받는다")).toEqual([
      "https://a.example/x에서",
    ]);
  });

  it("sees a URL that begins with www", () => {
    expect(bareUrls("www.example.com에 간다")).toEqual(["www.example.com에"]);
  });

  it("finds every URL on a line", () => {
    expect(bareUrls("http://a.example 그리고 https://b.example/c.")).toEqual([
      "http://a.example",
      "https://b.example/c.",
    ]);
  });

  // Ghost wrote a swallowed particle into both the text and the target.
  it("takes a URL that is the text of a link", () => {
    const line =
      "[https://a.example에서](https://a.example%EC%97%90%EC%84%9C) 본다";

    expect(bareUrls(line)).toEqual(["https://a.example에서"]);
  });

  it("keeps the text of a link apart from what follows the link", () => {
    expect(bareUrls("[https://a.example](https://a.example)을 본다")).toEqual([
      "https://a.example",
    ]);
  });

  it.each([
    ["in a code span", "`https://a.example에서` 본다"],
    ["in a code span of two backticks", "``a ` https://a.example에서`` 본다"],
    ["in angle brackets", "<https://a.example>에서 본다"],
    ["that is the target of a link", "[글](https://a.example)에서 본다"],
    ["that is the source of an image", "![그림](https://a.example/a.webp)을"],
    ["in an HTML tag", '<a href="https://a.example">글</a>을 본다'],
  ])("leaves out a URL %s", (_case, line) => {
    expect(bareUrls(line)).toEqual([]);
  });
});

describe("altProblem", () => {
  const chat = (alt: string) => ({
    alt,
    src: "/images/blog/code-review-chat.webp",
  });

  it("accepts an alt that describes the image", () => {
    expect(altProblem(chat("코드 리뷰 중에 나눈 대화"))).toBeUndefined();
  });

  it.each(["", "   ", "---"])("calls the alt %j empty", alt => {
    expect(altProblem(chat(alt))).toBe("empty");
  });

  it("knows the file name whatever its case and punctuation", () => {
    expect(altProblem(chat("Code_Review-chat"))).toBe("file name");
  });

  it("knows the file name with its extension", () => {
    expect(altProblem(chat("code-review-chat.webp"))).toBe("file name");
  });

  // "TeslaMate web interface" says what teslamate-web-interface.webp shows.
  it("accepts several words that match the file name", () => {
    expect(altProblem(chat("Code review chat"))).toBeUndefined();
  });

  it("reads a file name that the URL percent-encodes", () => {
    const image = {
      alt: "code-review-github@2x@2x",
      src: "/images/blog/code-review-github%402x%402x.webp",
    };

    expect(altProblem(image)).toBe("file name");
  });

  it("reads a file name that only looks percent-encoded", () => {
    expect(altProblem({ alt: "100%", src: "/images/100%.webp" })).toBe(
      "file name"
    );
  });

  it.each([
    ["a query", "https://example.com/a/photo.jpg?v=1.2"],
    ["a fragment", "https://example.com/a/photo.jpg#part/two"],
  ])("leaves %s out of the file name", (_part, src) => {
    expect(altProblem({ alt: "photo", src })).toBe("file name");
  });

  it("accepts one word that is not the file name", () => {
    expect(altProblem(chat("Diagram"))).toBeUndefined();
  });
});

describe("endsInHangul", () => {
  it.each([
    "https://a.example에서",
    "https://a.example/x에",
    "www.a.example를",
    "https://a.example에서.",
    "https://a.example에서)",
  ])("is true for %s", url => {
    expect(endsInHangul(url)).toBe(true);
  });

  it.each([
    "https://a.example",
    "https://a.example/x.",
    "https://a.example/한글/list",
    // A placeholder host, not a particle: the port still follows it.
    "http://NAS_IP_주소:4000",
  ])("is false for %s", url => {
    expect(endsInHangul(url)).toBe(false);
  });
});
