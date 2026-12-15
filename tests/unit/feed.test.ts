import { parse, type HTMLElement } from "node-html-parser";
import { describe, expect, it } from "vitest";
import { feedHtml } from "@/utils/feed";

const ORIGIN = "https://blog.koriel.kr";

/** The feed's HTML for `html`, parsed. A `pre` is parsed, not kept as text. */
async function feedTree(html: string): Promise<HTMLElement> {
  return parse(await feedHtml(html, ORIGIN), {
    blockTextElements: { script: true, style: true },
  });
}

/** The value of one attribute of the first element that matches. */
async function attributeOf(
  html: string,
  selector: string,
  name: string
): Promise<string | undefined> {
  const root = await feedTree(html);
  return root.querySelector(selector)?.getAttribute(name);
}

describe("feedHtml", () => {
  it("makes root-relative URLs absolute", async () => {
    const html = [
      '<p><a href="/posts/where-vim-came-from">Vim</a></p>',
      '<img src="/images/blog/a.webp" srcset="/images/blog/a.webp 1x, /images/blog/a-2x.webp 2x" alt="A">',
      '<video src="/media/b.mp4" poster="/images/blog/b.webp"></video>',
    ].join("");

    const srcset = await attributeOf(html, "img", "srcset");

    expect(await attributeOf(html, "a", "href")).toBe(
      `${ORIGIN}/posts/where-vim-came-from`
    );
    expect(await attributeOf(html, "img", "src")).toBe(
      `${ORIGIN}/images/blog/a.webp`
    );
    expect(srcset?.split(",").map(candidate => candidate.trim())).toEqual([
      `${ORIGIN}/images/blog/a.webp 1x`,
      `${ORIGIN}/images/blog/a-2x.webp 2x`,
    ]);
    expect(await attributeOf(html, "video", "src")).toBe(
      `${ORIGIN}/media/b.mp4`
    );
    expect(await attributeOf(html, "video", "poster")).toBe(
      `${ORIGIN}/images/blog/b.webp`
    );
  });

  it("leaves anchors and absolute URLs alone", async () => {
    const links = [
      "#user-content-fn-1",
      "https://example.com/a?b=1",
      "//cdn.example.com/c.png",
      "mailto:dev@example.com",
    ];
    // A comma inside an address does not split it.
    const srcset =
      "https://res.cloudinary.com/demo/image/upload/w_400,h_300/a.jpg 1x";
    const html = [
      ...links.map(href => `<a href="${href}">x</a>`),
      `<img srcset="${srcset}" alt="A">`,
    ].join("");

    const root = await feedTree(html);

    expect(root.querySelectorAll("a").map(a => a.getAttribute("href"))).toEqual(
      links
    );
    expect(root.querySelector("img")?.getAttribute("srcset")).toBe(srcset);
  });

  it("drops heading anchors and copy buttons", async () => {
    // As the post pages render them.
    const html = [
      '<h2 id="intro">Intro<a class="heading-anchor" aria-label="Link to this section: Intro" href="#intro"><span aria-hidden="true">#</span></a></h2>',
      '<div class="code-frame"><div class="code-head" lang="en"><span class="code-lang">cpp</span>',
      '<button type="button" class="code-copy" hidden>Copy</button></div>',
      "<pre><code>int x;</code></pre></div>",
    ].join("");

    const root = await feedTree(html);

    expect(root.querySelectorAll("a, button")).toEqual([]);
    expect(root.querySelector("h2")?.text).toBe("Intro");
    expect(root.querySelector(".code-lang")?.text).toBe("cpp");
    expect(root.querySelector("pre")?.text).toBe("int x;");
  });
});
