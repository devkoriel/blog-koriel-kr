import type { HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../color";
import { loadPublishedPosts, percentDecoded, scanBody } from "../content/scan";
import {
  backslashEscapesIn,
  danglingFragments,
  elementsIn,
  proseOf,
  tagOf,
} from "../html";
import { readColorToken } from "../tokens";
import { listPages, loadPage } from "./site";

const pages = listPages().map(page => ({
  path: page.path,
  root: loadPage(page.path),
}));
const rootOf = new Map(pages.map(({ path, root }) => [path, root]));

/** Each post: what its Markdown holds, and the page built from it. */
const posts = loadPublishedPosts().map(({ id, body }) => {
  const root = rootOf.get(`/posts/${id}`);
  if (!root) throw new Error(`No page was built for the post ${id}.`);
  return { id, scanned: scanBody(body), root };
});

// The two sites that posts still link over http. The first has no https.
// The second turns automated checks away, so its https stays unconfirmed.
const HTTP_ONLY_HOSTS = new Set(["www.ceri.memphis.edu", "www.groklaw.net"]);

const SHELL_LANGUAGES = new Set(["bash", "sh", "shell", "shellscript", "zsh"]);
// The single and double quotes that an editor curls.
const TYPOGRAPHIC_QUOTE = /[\u2018\u2019\u201C\u201D]/;

const CAPTIONED_POST = "visiting-us-army-cid-korea";
const LINKED_HEADINGS = new Set(["h2", "h3", "h4"]);
// The words that the pipeline writes itself, in English, into any post.
const PIPELINE_LABELS =
  ".code-head, #footnote-label, a[data-footnote-backref], .markdown-alert-title";
// A color that a rule of the page cannot change by theme.
const OWN_COLOR = /(?:^|;)\s*(?:background(?:-color)?|color)\s*:/;
// The color that a token of code has in each theme.
const THEME_COLORS =
  /--shiki-light:(#[0-9a-f]{6}).*--shiki-dark:(#[0-9a-f]{6})/i;
/** The least contrast that WCAG AA asks of text this small. */
const AA_TEXT_CONTRAST = 4.5;

const oneSpace = (text: string): string => text.replace(/\s+/g, " ").trim();

/** What is wrong with the frame around a code block, if anything. */
function frameProblem(pre: HTMLElement): string | undefined {
  const frame = pre.parentNode;
  if (!frame?.classList.contains("code-frame")) return "has no frame";

  const [head, code, ...rest] = elementsIn(frame);
  if (!head.classList.contains("code-head") || code !== pre || rest.length) {
    return "is not alone under the head of its frame";
  }
  const buttons = head.querySelectorAll("button.code-copy");
  return buttons.length === 1 && buttons[0].hasAttribute("hidden")
    ? undefined
    : "has no hidden copy button";
}

/** Whether a wrapper holds a heading and, after it, a link to that heading. */
function holdsLinkedHeading(wrap: HTMLElement): boolean {
  const [heading, anchor, ...rest] = elementsIn(wrap);
  const id = heading?.getAttribute("id");
  return (
    rest.length === 0 &&
    LINKED_HEADINGS.has(tagOf(heading) ?? "") &&
    Boolean(id) &&
    tagOf(anchor) === "a" &&
    anchor.classList.contains("heading-anchor") &&
    percentDecoded(anchor.getAttribute("href") ?? "") === `#${id}` &&
    oneSpace(anchor.getAttribute("aria-label") ?? "") ===
      `Link to this section: ${oneSpace(heading.text)}`
  );
}

describe("what the Markdown pipeline renders", () => {
  it("every code block sits in a frame, under a head with a hidden copy button", () => {
    const blocks = pages.flatMap(({ path, root }) =>
      root.querySelectorAll("pre").map(pre => ({ path, pre }))
    );
    const problems = blocks.flatMap(({ path, pre }) => {
      const problem = frameProblem(pre);
      return problem
        ? [`${path}: a block ${problem}: ${pre.text.slice(0, 40)}`]
        : [];
    });

    expect(blocks.length).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  it("code carries the colors of both themes and none of its own", () => {
    const styles = pages.flatMap(({ path, root }) =>
      root
        .querySelectorAll("pre[data-language], pre[data-language] span[style]")
        .map(element => ({ path, style: element.getAttribute("style") ?? "" }))
    );
    const wrong = styles
      .filter(
        ({ style }) =>
          !style.includes("--shiki-light:") ||
          !style.includes("--shiki-dark:") ||
          OWN_COLOR.test(style)
      )
      .map(({ path, style }) => `${path}: ${style}`);

    expect(styles.length).toBeGreaterThan(0);
    expect([...new Set(wrong)]).toEqual([]);
  });

  it("every color of the code holds 4.5:1 on its frame, in both themes", () => {
    const frame = readColorToken("surface");
    // Each pair of colors in use, with the first page that uses it.
    const firstUse = new Map<string, string>();
    for (const { path, root } of pages) {
      const colored = root.querySelectorAll(
        "pre[data-language], pre[data-language] span[style]"
      );
      for (const element of colored) {
        const [, light, dark] =
          THEME_COLORS.exec(element.getAttribute("style") ?? "") ?? [];
        const pair = `${light} ${dark}`;
        if (light && dark && !firstUse.has(pair)) firstUse.set(pair, path);
      }
    }

    const faint = [...firstUse].flatMap(([pair, path]) => {
      const [light, dark] = pair.split(" ");
      return [
        { theme: "light", color: light, ground: frame.light },
        { theme: "dark", color: dark, ground: frame.dark },
      ]
        .map(use => ({ ...use, ratio: contrastRatio(use.color, use.ground) }))
        .filter(({ ratio }) => ratio < AA_TEXT_CONTRAST)
        .map(
          ({ theme, color, ratio }) =>
            `${color} is ${ratio.toFixed(2)}:1 on the ${theme} frame, first on ${path}`
        );
    });

    expect(firstUse.size).toBeGreaterThan(4);
    expect(faint).toEqual([]);
  });

  it("every table sits alone in a box that takes the keyboard", () => {
    const tables = pages.flatMap(({ path, root }) =>
      root.querySelectorAll("table").map(table => ({ path, table }))
    );
    const loose = tables
      .filter(({ table }) => {
        const box = table.parentNode;
        return !(
          box?.classList.contains("table-scroll") &&
          box.getAttribute("tabindex") === "0" &&
          elementsIn(box).length === 1
        );
      })
      .map(({ path }) => path);

    expect(tables.length).toBeGreaterThan(0);
    expect(loose).toEqual([]);
  });

  it("every h2, h3 and h4 that a post writes has a link to itself beside it", () => {
    const failures = posts.flatMap(({ id, scanned, root }) => {
      const written = scanned.headings.filter(({ depth }) =>
        LINKED_HEADINGS.has(`h${depth}`)
      ).length;
      const wraps = root.querySelectorAll(".heading-wrap");
      return [
        ...(wraps.length === written
          ? []
          : [`${id}: ${written} headings written, ${wraps.length} linked`]),
        ...wraps
          .filter(wrap => !holdsLinkedHeading(wrap))
          .map(wrap => `${id}: ${wrap.toString().slice(0, 160)}`),
      ];
    });
    const linked = posts.flatMap(({ root }) =>
      root.querySelectorAll(".heading-wrap")
    );

    expect(linked.length).toBeGreaterThan(0);
    expect(failures).toEqual([]);
  });

  it("the labels that the pipeline writes are marked as English", () => {
    const labels = pages.flatMap(({ path, root }) =>
      root.querySelectorAll(PIPELINE_LABELS).map(label => ({ path, label }))
    );
    const unmarked = labels
      .filter(({ label }) => label.getAttribute("lang") !== "en")
      .map(({ path, label }) => `${path}: ${label.toString().slice(0, 120)}`);

    expect(labels.some(({ label }) => label.id === "footnote-label")).toBe(
      true
    );
    expect(labels.some(({ label }) => tagOf(label) === "a")).toBe(true);
    expect([...new Set(unmarked)]).toEqual([]);
  });

  it("the CID post shows ten captioned figures", () => {
    const post = posts.find(({ id }) => id === CAPTIONED_POST);
    if (!post) throw new Error(`The post ${CAPTIONED_POST} is not published.`);

    const titles = post.scanned.images.map(image => image.title);
    const figures = post.root.querySelectorAll("figure");
    const captions = post.root
      .querySelectorAll("figure > figcaption")
      .map(caption => caption.text);

    expect(captions).toHaveLength(10);
    expect(captions[0]).toBe("방문객 게이트");
    expect(captions).toEqual(titles);
    expect(figures.map(figure => elementsIn(figure).map(tagOf))).toEqual(
      titles.map(() => ["img", "figcaption"])
    );
    expect(post.root.querySelectorAll("figure img[title]")).toEqual([]);
  });
});

describe("rendered content", () => {
  it("in-page anchors resolve on every page", () => {
    const dangling = pages.flatMap(({ path, root }) =>
      danglingFragments(root).map(href => `${path} ${href}`)
    );

    expect(pages.length).toBeGreaterThan(0);
    expect(dangling).toEqual([]);
  });

  it("links use https, except to the sites known not to offer it", () => {
    const insecure = pages.flatMap(({ path, root }) =>
      root
        .querySelectorAll("a[href]")
        .map(anchor => anchor.getAttribute("href") ?? "")
        .filter(
          href =>
            /^http:/i.test(href) && !HTTP_ONLY_HOSTS.has(new URL(href).host)
        )
        .map(href => `${path} ${href}`)
    );

    expect(insecure).toEqual([]);
  });

  // Ghost escaped Markdown that it then exported as plain text, so a reader
  // would see "1\." or "\_" where the post means "1." or "_".
  it("no backslash escapes show in rendered text", () => {
    const shown = pages.flatMap(({ path, root }) =>
      proseOf(root).flatMap(text =>
        backslashEscapesIn(text).map(
          escape => `${path} ${escape} in ${JSON.stringify(text.trim())}`
        )
      )
    );

    expect(shown).toEqual([]);
  });

  // A curled quote breaks the command for whoever pastes it.
  it("no shell command carries a typographic quote", () => {
    const curled = pages.flatMap(({ path, root }) =>
      root
        .querySelectorAll("pre[data-language]")
        .filter(pre =>
          SHELL_LANGUAGES.has(pre.getAttribute("data-language") ?? "")
        )
        .flatMap(pre => pre.text.split("\n"))
        .filter(
          line =>
            !line.trimStart().startsWith("#") && TYPOGRAPHIC_QUOTE.test(line)
        )
        .map(line => `${path} ${line.trim()}`)
    );

    expect(curled).toEqual([]);
  });
});
