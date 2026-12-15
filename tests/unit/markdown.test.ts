import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { markdownConfigDefaults, unified } from "@astrojs/markdown-remark";
import { imageSize } from "image-size";
import { parse, type HTMLElement } from "node-html-parser";
import { describe, expect, it, vi } from "vitest";
import { rehypePlugins, remarkPlugins, shikiConfig } from "@/markdown/plugins";
import { readableStyle } from "@/markdown/shiki-readable-colors";
import { elementsIn, tagOf } from "../html";

// The pipeline of the site, put together the way astro.config.ts does it.
const renderer = await unified({
  remarkPlugins,
  rehypePlugins,
}).createRenderer({ ...markdownConfigDefaults, shikiConfig });

const PUBLIC = fileURLToPath(new URL("../../public", import.meta.url));
/** A real image, because the pipeline reads the size of the file. */
const IMAGE = "/images/blog/code-review-chat.webp";
/** A file whose name has a character that a URL may spell as an escape. */
const AT_FILE = "/images/blog/code-review-github@2x@2x.webp";
const AT_ADDRESS = "/images/blog/code-review-github%402x%402x.webp";
const FENCE = "```";

interface Rendered {
  root: HTMLElement;
  frontmatter: Record<string, unknown>;
}

async function render(...lines: string[]): Promise<Rendered> {
  const { code, metadata } = await renderer.render(lines.join("\n"), {
    frontmatter: {},
  });
  return {
    // Code blocks are parsed, not kept as text.
    root: parse(code, { blockTextElements: { script: true, style: true } }),
    frontmatter: metadata.frontmatter,
  };
}

/** The one element under `root` that matches, or an error that says how many do. */
function only(root: HTMLElement, selector: string): HTMLElement {
  const found = root.querySelectorAll(selector);
  if (found.length !== 1) {
    throw new Error(
      `Expected one ${selector}, found ${found.length} in ${root.toString()}`
    );
  }
  return found[0];
}

const textsOf = (root: HTMLElement, selector: string): string[] =>
  root.querySelectorAll(selector).map(element => element.text);

const attributesOf = (
  root: HTMLElement,
  selector: string,
  name: string
): (string | undefined)[] =>
  root.querySelectorAll(selector).map(element => element.getAttribute(name));

/** What a heading wrapper holds: its heading, then the anchor to it. */
function partsOf(wrap: HTMLElement): unknown {
  const [heading, anchor, ...rest] = elementsIn(wrap);
  return {
    heading: [tagOf(heading), heading?.getAttribute("id"), heading?.text],
    anchor: [
      tagOf(anchor),
      anchor?.getAttribute("class"),
      anchor?.getAttribute("href"),
      anchor?.getAttribute("aria-label"),
      anchor?.innerHTML,
    ],
    rest: rest.length,
  };
}

/** Whether a heading sits in the wrapper that pairs it with an anchor. */
const isWrapped = (heading: HTMLElement): boolean =>
  heading.parentNode?.classList.contains("heading-wrap") ?? false;

describe("code blocks", () => {
  it("code blocks get a frame with language, file name and a hidden copy button", async () => {
    const { root } = await render(
      `${FENCE}ts file="a.ts"`,
      "const a = 1;",
      FENCE
    );

    const head = only(only(root, ".code-frame"), ".code-head");
    expect(textsOf(head, ".code-file")).toEqual(["a.ts"]);
    expect(textsOf(head, ".code-lang")).toEqual(["ts"]);
    const button = only(head, "button.code-copy");
    expect(button.text).toBe("Copy");
    expect(button.getAttribute("type")).toBe("button");
    expect(button.hasAttribute("hidden")).toBe(true);

    const styles = attributesOf(
      root,
      ".code-frame pre code span span",
      "style"
    );
    expect(styles.length).toBeGreaterThan(0);
    for (const style of styles) {
      expect(style).toContain("--shiki-light:");
      expect(style).toContain("--shiki-dark:");
      expect(style).not.toMatch(/(^|;)\s*color:/);
    }
  });

  it("a frame holds its head and then the code, which keeps its language", async () => {
    const { root } = await render(`${FENCE}ts`, "const a = 1;", FENCE);

    const frame = only(root, ".code-frame");
    expect(
      elementsIn(frame).map(part => [tagOf(part), part.getAttribute("class")])
    ).toEqual([
      ["div", "code-head"],
      ["pre", expect.stringContaining("astro-code")],
    ]);
    expect(only(frame, "pre").getAttribute("data-language")).toBe("ts");
    expect(only(frame, "pre code").text).toBe("const a = 1;");
    expect(tagOf(frame.parentNode)).not.toBe("pre");
  });

  it("the head is marked as English and stays out of the search index", async () => {
    const { root } = await render(`${FENCE}ts`, "const a = 1;", FENCE);

    const head = only(root, ".code-head");
    expect(head.getAttribute("lang")).toBe("en");
    expect(head.hasAttribute("data-pagefind-ignore")).toBe(true);
  });

  it("a block without a file name has no file label", async () => {
    const { root } = await render(`${FENCE}ts`, "const a = 1;", FENCE);

    expect(root.querySelectorAll(".code-file")).toEqual([]);
    expect(textsOf(root, ".code-lang")).toEqual(["ts"]);
  });

  it.each([
    ["double quotes", `file="src/a b.ts"`, "src/a b.ts"],
    ["single quotes", `file='src/a b.ts'`, "src/a b.ts"],
    ["no quotes", `file=src/a.ts`, "src/a.ts"],
    ["other notes around it", `{1} file="a.ts" wrap`, "a.ts"],
  ])("reads a file name in %s", async (_, meta, file) => {
    const { root } = await render(`${FENCE}ts ${meta}`, "const a = 1;", FENCE);

    expect(textsOf(root, ".code-file")).toEqual([file]);
  });

  it("takes no file name from a note that only ends in file=", async () => {
    const { root } = await render(
      `${FENCE}ts profile="a.ts"`,
      "const a = 1;",
      FENCE
    );

    expect(root.querySelectorAll(".code-file")).toEqual([]);
  });

  it.each([
    ["text", `${FENCE}text`],
    ["plaintext", `${FENCE}plaintext`],
    ["no language", FENCE],
  ])("plain text gets no language label: %s", async (_, opening) => {
    const { root } = await render(opening, "just words", FENCE);

    const head = only(only(root, ".code-frame"), ".code-head");
    expect(head.querySelectorAll(".code-lang")).toEqual([]);
    expect(only(head, "button.code-copy").hasAttribute("hidden")).toBe(true);
  });

  it("every block of a document gets its own frame", async () => {
    const { root } = await render(
      `${FENCE}bash`,
      "ls",
      FENCE,
      "",
      "Between.",
      "",
      `${FENCE}python`,
      "print(1)",
      FENCE
    );

    expect(textsOf(root, ".code-frame .code-lang")).toEqual(["bash", "python"]);
    expect(root.querySelectorAll(".code-frame pre")).toHaveLength(2);
    expect(root.querySelectorAll("pre")).toHaveLength(2);
  });

  it("diff and highlight notes mark their lines and leave the code", async () => {
    const { root } = await render(
      `${FENCE}ts`,
      "const kept = 1;",
      "const added = 2; // [!code ++]",
      "const removed = 3; // [!code --]",
      "const marked = 4; // [!code highlight]",
      FENCE
    );

    const lines = root.querySelectorAll("pre code .line");
    expect(lines.map(line => line.getAttribute("class"))).toEqual([
      "line",
      "line diff add",
      "line diff remove",
      "line highlighted",
    ]);
    expect(only(root, "pre code").text).not.toContain("[!code");
  });
});

describe("code colors", () => {
  /** The light colors of GitHub's theme that are too faint on the frame. */
  const FAINT = ["#6E7781", "#8250DF", "#CF222E"];

  it("a light color that is too faint on the frame gives way to a darker one", () => {
    expect(readableStyle("--shiki-light:#6E7781;--shiki-dark:#8B949E")).toBe(
      "--shiki-light:#59636E;--shiki-dark:#8B949E"
    );
    expect(readableStyle("--shiki-light:#8250DF;--shiki-dark:#D2A8FF")).toBe(
      "--shiki-light:#6639BA;--shiki-dark:#D2A8FF"
    );
    expect(readableStyle("--shiki-light:#CF222E;--shiki-dark:#FF7B72")).toBe(
      "--shiki-light:#A40E26;--shiki-dark:#FF7B72"
    );
  });

  it("finds a faint color whatever its letter case and place in the style", () => {
    expect(
      readableStyle(
        "--shiki-dark:#8B949E;--shiki-light:#6e7781;font-style:italic"
      )
    ).toBe("--shiki-dark:#8B949E;--shiki-light:#59636E;font-style:italic");
  });

  it("leaves the dark color and every other light color as they are", () => {
    for (const style of [
      "--shiki-light:#0550AE;--shiki-dark:#79C0FF",
      // The same value as a faint light color, but for the dark theme.
      "--shiki-light:#1F2328;--shiki-dark:#CF222E",
      "--shiki-light-bg:#CF222E;--shiki-dark-bg:#0D1117",
      "",
    ]) {
      expect(readableStyle(style)).toBe(style);
    }
  });

  it("a comment, a keyword and a function name render in the darker colors", async () => {
    const { root } = await render(
      `${FENCE}ts`,
      "// a note",
      "export function greet() {}",
      FENCE
    );

    const styles = attributesOf(root, "pre span[style]", "style").map(
      style => style?.toUpperCase() ?? ""
    );
    const lightColors = new Set(
      styles.map(style => /--SHIKI-LIGHT:(#[0-9A-F]{6})/.exec(style)?.[1])
    );
    expect(FAINT.filter(color => lightColors.has(color))).toEqual([]);
    expect([...lightColors]).toEqual(
      expect.arrayContaining(["#59636E", "#6639BA", "#A40E26"])
    );
  });
});

describe("headings", () => {
  it("h2 to h4 get an accessible anchor after the heading", async () => {
    const { root } = await render(
      "# One",
      "",
      "## 개요",
      "",
      "### Three",
      "",
      "#### Four",
      "",
      "##### Five"
    );

    const wraps = root.querySelectorAll("div.heading-wrap");
    const wrapped = (tag: string, id: string, text: string): unknown => ({
      heading: [tag, id, text],
      anchor: [
        "a",
        "heading-anchor",
        `#${id}`,
        `Link to this section: ${text}`,
        '<span aria-hidden="true">#</span>',
      ],
      rest: 0,
    });
    expect(wraps.map(partsOf)).toEqual([
      wrapped("h2", "개요", "개요"),
      wrapped("h3", "three", "Three"),
      wrapped("h4", "four", "Four"),
    ]);
    expect(root.querySelectorAll("a.heading-anchor")).toHaveLength(3);
    for (const untouched of ["h1", "h5"]) {
      const heading = only(root, untouched);
      expect(isWrapped(heading)).toBe(false);
      expect(heading.getAttribute("id")).toBeTruthy();
    }
  });

  it("an anchor is named by the whole text of its heading", async () => {
    const { root } = await render("## Using `fork()` in [C](/tags/c)");

    const wrap = only(root, "div.heading-wrap");
    expect(only(wrap, "a.heading-anchor").getAttribute("aria-label")).toBe(
      "Link to this section: Using fork() in C"
    );
    // The heading keeps its own name: the anchor sits beside it, not in it.
    expect(only(wrap, "h2").querySelectorAll("a.heading-anchor")).toEqual([]);
  });

  it("two headings with the same text get two ids and two anchors", async () => {
    const { root } = await render("## Setup", "", "## Setup");

    expect(attributesOf(root, "h2", "id")).toEqual(["setup", "setup-1"]);
    expect(attributesOf(root, "a.heading-anchor", "href")).toEqual([
      "#setup",
      "#setup-1",
    ]);
  });

  it("the hidden heading of the footnotes gets no anchor", async () => {
    const { root } = await render(
      "## Section",
      "",
      "A claim.[^1]",
      "",
      "[^1]: Its source."
    );

    expect(attributesOf(root, "a.heading-anchor", "href")).toEqual([
      "#section",
    ]);
    expect(isWrapped(only(root, "[data-footnotes] h2"))).toBe(false);
  });
});

describe("callouts", () => {
  it("GitHub alerts become callouts", async () => {
    const { root } = await render("> [!WARNING]", "> Mind the gap.");

    const callout = only(root, ".markdown-alert");
    expect(callout.getAttribute("class")).toBe(
      "markdown-alert markdown-alert-warning"
    );
    expect(tagOf(callout)).toBe("aside");
    expect(textsOf(callout, "p:not(.markdown-alert-title)")).toEqual([
      "Mind the gap.",
    ]);
    expect(root.querySelectorAll("blockquote")).toEqual([]);
  });

  it.each(["note", "tip", "important", "warning", "caution"])(
    "a %s callout carries its kind as a class and as a title in English",
    async kind => {
      const { root } = await render(`> [!${kind.toUpperCase()}]`, "> Body.");

      const callout = only(root, `.markdown-alert.markdown-alert-${kind}`);
      const title = only(callout, ".markdown-alert-title");
      expect(title.text).toBe(kind.toUpperCase());
      expect(title.getAttribute("lang")).toBe("en");
    }
  );

  it("a plain quote stays a quote", async () => {
    const { root } = await render("> Just a quote.");

    expect(only(root, "blockquote").text.trim()).toBe("Just a quote.");
    expect(root.querySelectorAll(".markdown-alert")).toEqual([]);
  });
});

describe("images", () => {
  it("an image with a title becomes a figure", async () => {
    const { root } = await render(
      `![Two people talking](${IMAGE} "A chat by the desk")`,
      "",
      `![No caption here](${IMAGE})`
    );

    const figure = only(root, "figure");
    const captioned = only(figure, "img");
    expect(captioned.getAttribute("alt")).toBe("Two people talking");
    expect(captioned.hasAttribute("title")).toBe(false);
    expect(textsOf(figure, "figcaption")).toEqual(["A chat by the desk"]);
    expect(tagOf(figure.parentNode)).not.toBe("p");

    const plain = only(root, "p");
    expect(only(plain, "img").getAttribute("alt")).toBe("No caption here");
    expect(root.querySelectorAll("img")).toHaveLength(2);
  });

  it("a titled image that shares its paragraph with words stays in it", async () => {
    const { root } = await render(`Look: ![A chat](${IMAGE} "A caption")`);

    expect(root.querySelectorAll("figure")).toEqual([]);
    expect(only(root, "p img").getAttribute("title")).toBe("A caption");
  });

  it("a titled image inside a link stays a link", async () => {
    const { root } = await render(
      `[![A chat](${IMAGE} "A caption")](https://example.com/)`
    );

    expect(root.querySelectorAll("figure")).toEqual([]);
    expect(only(root, "p a img").getAttribute("title")).toBe("A caption");
  });

  it("the first image is eager and later ones lazy", async () => {
    const { root } = await render(
      `![First](${IMAGE} "With a caption")`,
      "",
      `![Second](${IMAGE})`,
      "",
      `![Third](${IMAGE})`
    );

    expect(attributesOf(root, "img", "loading")).toEqual([
      "eager",
      "lazy",
      "lazy",
    ]);
    expect(attributesOf(root, "img", "fetchpriority")).toEqual([
      "high",
      undefined,
      undefined,
    ]);
    expect(attributesOf(root, "img", "decoding")).toEqual([
      "async",
      "async",
      "async",
    ]);
  });

  it("an image carries the width and height of its file", async () => {
    const { width, height } = imageSize(readFileSync(`${PUBLIC}${IMAGE}`));
    const { root } = await render(
      `![In a figure](${IMAGE} "A caption")`,
      "",
      `![In a paragraph](${IMAGE})`
    );

    expect(width).toBeGreaterThan(0);
    expect(attributesOf(root, "img", "width")).toEqual([
      String(width),
      String(width),
    ]);
    expect(attributesOf(root, "img", "height")).toEqual([
      String(height),
      String(height),
    ]);
  });

  it("an address that spells a character as an escape finds its file", async () => {
    const { width, height } = imageSize(readFileSync(`${PUBLIC}${AT_FILE}`));
    const { root } = await render(`![A review](${AT_ADDRESS})`);

    const image = only(root, "img");
    expect(width).toBeGreaterThan(0);
    expect(image.getAttribute("width")).toBe(String(width));
    expect(image.getAttribute("height")).toBe(String(height));
    // The page names the image as the post does, escape and all.
    expect(image.getAttribute("src")).toBe(AT_ADDRESS);
  });

  it("an address with a query or a fragment finds its file", async () => {
    const { width } = imageSize(readFileSync(`${PUBLIC}${IMAGE}`));
    const { root } = await render(
      `![One](${IMAGE}?v=2)`,
      "",
      `![Two](${IMAGE}#top)`
    );

    expect(attributesOf(root, "img", "width")).toEqual([
      String(width),
      String(width),
    ]);
    expect(attributesOf(root, "img", "src")).toEqual([
      `${IMAGE}?v=2`,
      `${IMAGE}#top`,
    ]);
  });

  it("an image from another site gets no size", async () => {
    const { root } = await render(
      "![One](https://example.com/one.png)",
      "",
      "![Two](//example.com/two.png)"
    );

    expect(attributesOf(root, "img", "width")).toEqual([undefined, undefined]);
    expect(attributesOf(root, "img", "height")).toEqual([undefined, undefined]);
  });

  it("an image beside its post is left to Astro", async () => {
    const { root } = await render("![A diagram](./diagram.webp)");

    const image = only(root, "img");
    expect(image.getAttribute("src")).toBe("./diagram.webp");
    expect(image.hasAttribute("width")).toBe(false);
  });

  it("an image without a file stops the build and says where the file should be", async () => {
    // Astro logs the error before it passes it on.
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      await expect(
        render("![Gone](/images/blog/no-such-file.webp)")
      ).rejects.toThrow(
        'Cannot read the size of the image "/images/blog/no-such-file.webp" from public/images/blog/no-such-file.webp'
      );
    } finally {
      logged.mockRestore();
    }
  });
});

describe("footnotes", () => {
  it("footnotes render with back links", async () => {
    const { root } = await render("A claim.[^1]", "", "[^1]: Its source.");

    const reference = only(root, "a[data-footnote-ref]");
    const section = only(root, "section[data-footnotes]");
    const note = only(section, "li");
    const back = only(note, "a[data-footnote-backref]");
    expect(reference.getAttribute("href")).toBe(`#${note.getAttribute("id")}`);
    expect(back.getAttribute("href")).toBe(`#${reference.getAttribute("id")}`);
    expect(note.text).toContain("Its source.");
  });

  it("the English labels of the footnotes are marked as English", async () => {
    const { root } = await render("주장.[^1]", "", "[^1]: 출처.");

    const label = only(root, "[data-footnotes] h2");
    expect(label.text).toBe("Footnotes");
    expect(label.getAttribute("lang")).toBe("en");
    const back = only(root, "a[data-footnote-backref]");
    expect(back.getAttribute("aria-label")).toBe("Back to reference 1");
    expect(back.getAttribute("lang")).toBe("en");
  });
});

describe("tables", () => {
  const TABLE = ["| Name | Use |", "| ---- | --- |", "| a    | b   |"];

  it("a table sits in a box of its own that takes the keyboard", async () => {
    const { root } = await render(...TABLE);

    const box = only(root, ".table-scroll");
    expect(tagOf(box)).toBe("div");
    expect(box.getAttribute("tabindex")).toBe("0");
    expect(elementsIn(box).map(tagOf)).toEqual(["table"]);
    expect(textsOf(box, "th")).toEqual(["Name", "Use"]);
    expect(textsOf(box, "td")).toEqual(["a", "b"]);
  });

  it("the box is a group named by the head of its table", async () => {
    const { root } = await render(
      "| `link` | What it **does** |",
      "| ------ | --------------- |",
      "| a      | b               |"
    );

    const box = only(root, ".table-scroll");
    expect(box.getAttribute("role")).toBe("group");
    expect(box.getAttribute("aria-label")).toBe("link, What it does");
  });

  it("a table with no words in its head gets a box without a name", async () => {
    const { root } = await render("|   |   |", "| - | - |", "| a | b |");

    const box = only(root, ".table-scroll");
    expect(box.getAttribute("tabindex")).toBe("0");
    expect(box.hasAttribute("role")).toBe(false);
    expect(box.hasAttribute("aria-label")).toBe(false);
  });

  it("every table of a document gets its own box", async () => {
    const { root } = await render(...TABLE, "", "Between.", "", ...TABLE);

    const boxes = root.querySelectorAll(".table-scroll");
    expect(boxes.map(box => box.querySelectorAll("table").length)).toEqual([
      1, 1,
    ]);
    expect(root.querySelectorAll("table")).toHaveLength(2);
  });
});

describe("links", () => {
  it("external links open in a new tab with rel", async () => {
    const { root } = await render(
      "[Out](https://example.com/page), [in](/posts/a-post) and [here](#top)."
    );

    const [out, inside, here] = root.querySelectorAll("a");
    expect(out.getAttribute("target")).toBe("_blank");
    expect(out.getAttribute("rel")).toBe("nofollow noopener noreferrer");
    for (const link of [inside, here]) {
      expect(link.hasAttribute("target")).toBe(false);
      expect(link.hasAttribute("rel")).toBe(false);
    }
  });
});

describe("reading time", () => {
  it("reading minutes reach the frontmatter", async () => {
    const short = await render("짧은 글.");
    // 1500 syllables at 500 a minute.
    const long = await render("가".repeat(1500));

    expect(short.frontmatter.readingMinutes).toBe(1);
    expect(long.frontmatter.readingMinutes).toBe(3);
  });
});
