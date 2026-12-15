import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Frame, Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

/** A long post with code: four sections, thirteen parts, a block in most. */
const CODE_POST = "modern-cpp-lambda-features";
/** A post whose shell blocks show a prompt, and one what a command printed. */
const SHELL_POST = "gcc-gpp-version-management";
/** A short post: its first screen shows most of it. */
const SHORT_POST = "pthread-undefined-reference-error";

const WIDE = { width: 1440, height: 900 };
const NARROW = { width: 1024, height: 900 };
/** The least width at which the table of contents moves into the margin. */
const MARGIN_FROM = 1280;

const FOLDED_TOC = 'nav[aria-label="On this page"]:has(details)';
const MARGIN_TOC = 'aside > nav[aria-label="On this page"]';
const CURRENT = 'a[aria-current="true"]';

const GISCUS = "https://giscus.app";
const GISCUS_CLIENT = `${GISCUS}/client.js`;
const GISCUS_WIDGET = /^https:\/\/giscus\.app\/en\/widget/;

const pathOf = (slug: string): string => `/posts/${slug}`;

/** The code of the first fenced block in the Markdown of a post, as written. */
function firstFenceOf(slug: string): string {
  const file = fileURLToPath(
    new URL(`../../src/data/blog/${slug}.md`, import.meta.url)
  );
  const lines = readFileSync(file, "utf8").split("\n");
  const open = lines.findIndex(line => line.startsWith("```"));
  const close = lines.findIndex(
    (line, index) => index > open && line.startsWith("```")
  );
  if (open < 0 || close < 0) throw new Error(`${slug} has no fenced code.`);
  // A copy leaves out the spaces that end a line and the empty lines that
  // end a block.
  return lines
    .slice(open + 1, close)
    .join("\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n+$/, "");
}

const clipboardOf = (page: Page): Promise<string> =>
  page.evaluate(() => navigator.clipboard.readText());

/** Lets the page draw what its scripts did after it loaded. */
async function twoFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
}

/** Puts the top of an element at the top of the window. */
async function scrollToTop(target: Locator): Promise<void> {
  await target.evaluate(element => element.scrollIntoView());
}

test.describe("the copy button of a code block", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("copies the code as the post wrote it, and says so", async ({
    page,
  }) => {
    await page.goto(pathOf(CODE_POST));
    const button = page.locator(".code-frame").first().locator(".code-copy");
    const status = page.locator("#copy-status");

    await expect(button).toHaveText("Copy");
    await expect(status).toHaveText("");
    await button.click();

    await expect(button).toHaveText("Copied");
    await expect(status).toHaveText("Code copied");
    expect(await clipboardOf(page)).toBe(firstFenceOf(CODE_POST));
  });

  test("goes back to its label two seconds after a copy", async ({ page }) => {
    await page.goto(pathOf(CODE_POST));
    const button = page.locator(".code-frame").first().locator(".code-copy");

    await button.click();
    await expect(button).toHaveText("Copied");

    await expect(button).toHaveText("Copy", { timeout: 4000 });
    await expect(page.locator("#copy-status")).toHaveText("");
  });

  test("copies the commands of a shell block, without the prompt and what they printed", async ({
    page,
  }) => {
    await page.goto(pathOf(SHELL_POST));
    const frame = page
      .locator(".code-frame")
      .filter({ hasText: "update-alternatives --config gcc" });
    // The block shows a prompt, the command, and eight lines of output.
    await expect(frame.locator("pre code")).toContainText("Press <enter>");

    await frame.locator(".code-copy").click();

    await expect(page.locator("#copy-status")).toHaveText("Code copied");
    expect(await clipboardOf(page)).toBe(
      "sudo update-alternatives --config gcc"
    );
  });

  test("says so when the clipboard refuses", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () =>
        Promise.reject(new DOMException("Denied.", "NotAllowedError"));
    });
    await page.goto(pathOf(CODE_POST));
    const button = page.locator(".code-frame").first().locator(".code-copy");

    await button.click();

    await expect(button).toHaveText("Copy failed");
    await expect(page.locator("#copy-status")).toHaveText("Copy failed");
  });

  test("keeps its place and size whatever it says", async ({ page }) => {
    // The first copy goes through, and the clipboard refuses the second.
    await page.addInitScript(() => {
      const write = navigator.clipboard.writeText.bind(navigator.clipboard);
      let copies = 0;
      navigator.clipboard.writeText = text =>
        ++copies === 1
          ? write(text)
          : Promise.reject(new DOMException("Denied.", "NotAllowedError"));
    });
    await page.goto(pathOf(CODE_POST));
    await page.evaluate(() => document.fonts.ready);
    const button = page.locator(".code-frame").first().locator(".code-copy");
    const boxOf = (): Promise<DOMRect> =>
      button.evaluate(element => element.getBoundingClientRect().toJSON());

    await expect(button).toHaveText("Copy");
    // A click scrolls the button into view first. That is no shift.
    await button.scrollIntoViewIfNeeded();
    const before = await boxOf();

    await button.click();
    await expect(button).toHaveText("Copied");
    expect(await boxOf()).toEqual(before);

    await button.click();
    await expect(button).toHaveText("Copy failed");
    expect(await boxOf()).toEqual(before);
  });

  test("every code block of a post has one that shows", async ({ page }) => {
    await page.goto(pathOf(CODE_POST));

    const frames = await page.locator(".code-frame").count();
    expect(frames).toBeGreaterThan(10);
    await expect(page.locator(".code-copy:visible")).toHaveCount(frames);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("copy buttons stay hidden", async ({ page }) => {
    await page.goto(pathOf(CODE_POST));

    expect(await page.locator(".code-copy").count()).toBeGreaterThan(10);
    await expect(page.locator(".code-copy:visible")).toHaveCount(0);
  });

  test("the page says where the comments are", async ({ page }) => {
    await page.goto(pathOf(CODE_POST));

    const link = page
      .locator("#comments")
      .getByRole("link", { name: "GitHub Discussions" });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute(
      "href",
      "https://github.com/devkoriel/blog-koriel-kr/discussions"
    );
  });
});

test.describe("the table of contents", () => {
  // Without motion, a jump to a section is over before the next check.
  test.use({ reducedMotion: "reduce" });

  test("tracks the section in view", async ({ page }) => {
    await page.setViewportSize(WIDE);
    await page.goto(pathOf(CODE_POST));
    const current = page.locator(MARGIN_TOC).locator(CURRENT);

    // The reader has not reached a section yet.
    await twoFrames(page);
    await expect(current).toHaveCount(0);

    const third = page.locator(".app-prose h2").nth(2);
    await scrollToTop(third);
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute(
      "href",
      `#${await third.getAttribute("id")}`
    );

    // A part of a section takes the mark from the section.
    const part = page.locator(".app-prose h3").filter({ hasText: "3-2." });
    await scrollToTop(part);
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute(
      "href",
      `#${await part.getAttribute("id")}`
    );

    await page.evaluate(() => scrollTo(0, 0));
    await expect(current).toHaveCount(0);
  });

  test("follows a jump that carries a heading past the upper part of the window", async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await page.goto(pathOf(CODE_POST));
    const current = page.locator(MARGIN_TOC).locator(CURRENT);
    await twoFrames(page);
    await expect(current).toHaveCount(0);

    // One jump, as the Page Down key or a drag of the scroll bar makes, to
    // where a heading has just gone out past the top and the next one is
    // still below the upper part. No heading stops in the upper part.
    const id = await page.evaluate(() => {
      const headings = [
        ...document.querySelectorAll<HTMLElement>(".app-prose :is(h2, h3)"),
      ];
      const upperPart = innerHeight * 0.3;
      const heading = headings.find((candidate, index) => {
        const next = headings[index + 1];
        return (
          index > 0 &&
          next !== undefined &&
          next.getBoundingClientRect().top -
            candidate.getBoundingClientRect().bottom >
            upperPart + 80
        );
      });
      if (!heading) return "";

      scrollTo(0, scrollY + heading.getBoundingClientRect().bottom + 20);
      return heading.id;
    });

    expect(id).not.toBe("");
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("href", `#${id}`);
  });

  test("marks the section in the folded list too", async ({ page }) => {
    await page.setViewportSize(NARROW);
    await page.goto(pathOf(CODE_POST));
    const folded = page.locator(FOLDED_TOC);

    const third = page.locator(".app-prose h2").nth(2);
    await scrollToTop(third);

    await expect(folded.locator(CURRENT)).toHaveCount(1);
    await expect(folded.locator(CURRENT)).toHaveAttribute(
      "href",
      `#${await third.getAttribute("id")}`
    );
  });

  test("a link in it goes to its section and takes the mark", async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await page.goto(pathOf(CODE_POST));
    const toc = page.locator(MARGIN_TOC);
    const last = page.locator(".app-prose h2").last();
    const id = (await last.getAttribute("id")) ?? "";

    const link = toc.locator(`a[href="#${id}"]`);
    await link.click();

    expect(decodeURIComponent(new URL(page.url()).hash)).toBe(`#${id}`);
    await expect
      .poll(() => last.evaluate(heading => heading.getBoundingClientRect().top))
      .toBeLessThan(40);
    await expect(link).toHaveAttribute("aria-current", "true");
    await expect(toc.locator(CURRENT)).toHaveCount(1);
  });

  test("sits in the margin on a wide screen, and the text stays centered", async ({
    page,
  }) => {
    for (const width of [MARGIN_FROM, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(pathOf(CODE_POST));

      await expect(page.locator(MARGIN_TOC)).toBeVisible();
      await expect(page.locator(FOLDED_TOC)).toBeHidden();

      const box = await page.evaluate(selector => {
        const text = document
          .querySelector(".app-prose")!
          .getBoundingClientRect();
        const toc = document.querySelector(selector)!.getBoundingClientRect();
        const root = document.documentElement;
        return {
          offCenter: (text.left + text.right) / 2 - root.clientWidth / 2,
          gap: toc.left - text.right,
          tocWidth: toc.width,
          pastTheEdge: toc.right - root.clientWidth,
          overflow: root.scrollWidth - root.clientWidth,
        };
      }, MARGIN_TOC);

      expect(Math.abs(box.offCenter), `${width}px`).toBeLessThanOrEqual(0.5);
      expect(box.gap, `${width}px`).toBeGreaterThanOrEqual(24);
      expect(box.tocWidth, `${width}px`).toBeGreaterThanOrEqual(180);
      expect(box.pastTheEdge, `${width}px`).toBeLessThanOrEqual(0);
      expect(box.overflow, `${width}px`).toBeLessThanOrEqual(0);
    }
  });

  test("stays in view beside the text while the page scrolls", async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await page.goto(pathOf(CODE_POST));
    const toc = page.locator(MARGIN_TOC);

    await scrollToTop(page.locator(".app-prose h2").nth(2));

    await expect(toc).toBeInViewport({ ratio: 1 });
    const top = await toc.evaluate(nav => nav.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(48);
  });

  test("keeps the current section in sight in a list too long for the window", async ({
    page,
  }) => {
    // Seventeen entries do not fit beside the text in a window this low.
    await page.setViewportSize({ width: 1440, height: 420 });
    await page.goto(pathOf(CODE_POST));
    const toc = page.locator(MARGIN_TOC);
    const current = toc.locator(CURRENT);
    const last = page.locator(".app-prose h2").last();

    expect(
      await toc.evaluate(nav => nav.scrollHeight - nav.clientHeight)
    ).toBeGreaterThan(100);
    await scrollToTop(last);
    await expect(current).toHaveAttribute(
      "href",
      `#${await last.getAttribute("id")}`
    );

    await expect
      .poll(() =>
        current.evaluate(link => {
          const box = link.closest("nav")!.getBoundingClientRect();
          const { top, bottom } = link.getBoundingClientRect();
          return top >= box.top - 0.5 && bottom <= box.bottom + 0.5;
        })
      )
      .toBe(true);
    // The list moved and the page did not.
    expect(
      await last.evaluate(heading => heading.getBoundingClientRect().top)
    ).toBeLessThan(40);
  });

  test("is folded above the text on a narrower screen, and opens", async ({
    page,
  }) => {
    for (const width of [360, 1024, MARGIN_FROM - 1]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(pathOf(CODE_POST));
      const folded = page.locator(FOLDED_TOC);

      await expect(folded, `${width}px`).toBeVisible();
      await expect(page.locator(MARGIN_TOC), `${width}px`).toBeHidden();

      const links = folded.getByRole("link");
      await expect(links.first(), `${width}px`).toBeHidden();

      const order = await page.evaluate(selector => {
        const bottomOf = (query: string): number =>
          document.querySelector(query)!.getBoundingClientRect().bottom;
        const topOf = (query: string): number =>
          document.querySelector(query)!.getBoundingClientRect().top;
        return {
          underTheHeader: topOf(selector) - bottomOf("article header"),
          aboveTheText: topOf(".app-prose") - bottomOf(selector),
        };
      }, FOLDED_TOC);
      expect(order.underTheHeader, `${width}px`).toBeGreaterThanOrEqual(0);
      expect(order.aboveTheText, `${width}px`).toBeGreaterThan(0);

      await folded.locator("summary").click();
      await expect(links.first(), `${width}px`).toBeVisible();
      expect(await links.count(), `${width}px`).toBe(17);
    }
  });
});

test.describe("the reading progress bar", () => {
  /** The share of the window's width that the bar covers. */
  const shareOf = (bar: Locator): Promise<number> =>
    bar.evaluate(
      element =>
        element.getBoundingClientRect().width /
        document.documentElement.clientWidth
    );

  test("is empty at the top, and full once the end of the article is on the screen", async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await page.goto(pathOf(CODE_POST));
    const bar = page.locator(".reading-progress");

    await expect(bar).toHaveAttribute("aria-hidden", "true");
    await expect(bar).toHaveCSS("height", "2px");
    await expect(bar).toHaveCSS("position", "fixed");

    // Nothing is read until the article starts to go up past the top.
    await twoFrames(page);
    expect(await shareOf(bar)).toBe(0);

    // Halfway from the top of the article at the top of the window to its
    // end at the bottom of the window.
    await page.evaluate(() => {
      const article = document.querySelector("article")!;
      const { top, height } = article.getBoundingClientRect();
      scrollTo(0, scrollY + top + (height - innerHeight) / 2);
    });
    await expect.poll(() => shareOf(bar)).toBeCloseTo(0.5, 2);

    // The last line of the article is on the screen.
    await page.evaluate(() => {
      const article = document.querySelector("article")!;
      scrollTo(
        0,
        scrollY + article.getBoundingClientRect().bottom - innerHeight
      );
    });
    await expect.poll(() => shareOf(bar)).toBeCloseTo(1, 2);

    // What follows the article does not move the bar.
    await page.evaluate(() =>
      scrollTo(0, document.documentElement.scrollHeight)
    );
    await twoFrames(page);
    expect(await shareOf(bar)).toBeCloseTo(1, 2);
  });

  test("is empty at the top of a short post", async ({ page }) => {
    await page.setViewportSize(WIDE);
    await page.goto(pathOf(SHORT_POST));
    await twoFrames(page);

    // Taller than the window, but most of it shows on the first screen.
    const shown = await page.evaluate(() => {
      const { top, height } = document
        .querySelector("article")!
        .getBoundingClientRect();
      return (innerHeight - top) / height;
    });
    expect(shown).toBeGreaterThan(0.5);
    expect(shown).toBeLessThan(1);
    expect(await shareOf(page.locator(".reading-progress"))).toBe(0);
  });
});

test("heading anchors are named and reachable by keyboard", async ({
  page,
}) => {
  await page.goto(pathOf(CODE_POST));
  const heading = page.locator(".app-prose h2").first();
  const id = (await heading.getAttribute("id")) ?? "";
  const anchor = page.getByRole("link", {
    name: `Link to this section: ${await heading.textContent()}`,
    exact: true,
  });
  await expect(anchor).toHaveCount(1);
  await expect(anchor).toHaveAttribute("href", `#${id}`);

  // A mouse sees the anchor on hover only. The keyboard always gets it.
  await expect(anchor).toHaveCSS("opacity", "0");
  const MOST_TABS = 60;
  for (let press = 0; press < MOST_TABS; press++) {
    await page.keyboard.press("Tab");
    if (await anchor.evaluate(link => link === document.activeElement)) break;
  }
  await expect(anchor).toBeFocused();
  await expect(anchor).toHaveCSS("opacity", "1");
  await expect(anchor).toHaveCSS("outline-style", "solid");
  await expect(anchor).toBeInViewport();

  await page.keyboard.press("Enter");
  expect(decodeURIComponent(new URL(page.url()).hash)).toBe(`#${id}`);
});

test.describe("comments", () => {
  /** A stand-in for the script of Giscus: it puts its frame in the box. */
  const FAKE_CLIENT = `(() => {
    const frame = document.createElement("iframe");
    frame.className = "giscus-frame";
    frame.title = "Comments";
    frame.src =
      "${GISCUS}/en/widget?theme=" + document.currentScript.dataset.theme;
    document.querySelector(".giscus").replaceChildren(frame);
  })();`;
  /** A stand-in for the frame: it says it is there and keeps what it hears. */
  const FAKE_WIDGET = `<!doctype html>
    <title>Comments</title>
    <script>
      window.heard = [];
      addEventListener("message", ({ origin, data }) => {
        window.heard.push({ origin, data });
      });
      parent.postMessage({ giscus: { resizeHeight: 240 } }, "*");
    </script>`;

  interface Heard {
    origin: string;
    data: unknown;
  }

  const heardBy = (frame: Frame): Promise<Heard[]> =>
    frame.evaluate(() => (window as unknown as { heard: Heard[] }).heard);

  const themeMessage = (page: Page, theme: "light" | "dark"): Heard => ({
    origin: new URL(page.url()).origin,
    data: { giscus: { setConfig: { theme } } },
  });

  test("load near the end of the post, with the settings and the theme of the page", async ({
    page,
  }) => {
    const asked: string[] = [];
    page.on("request", request => {
      if (request.url().startsWith(GISCUS)) asked.push(request.url());
    });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(pathOf(CODE_POST));
    const script = page.locator(`#comments script[src="${GISCUS_CLIENT}"]`);

    // The comments are far below the first screen of a long post.
    await twoFrames(page);
    expect(await script.count()).toBe(0);
    expect(asked).toEqual([]);

    await page.getByRole("button", { name: "Dark theme" }).click();
    await page.locator("#comments").scrollIntoViewIfNeeded();

    await expect(script).toHaveCount(1);
    await expect(script).toHaveAttribute("data-theme", "dark");
    await expect(script).toHaveAttribute(
      "data-repo",
      "devkoriel/blog-koriel-kr"
    );
    await expect(script).toHaveAttribute("data-repo-id", "R_kgDORVH_1w");
    await expect(script).toHaveAttribute("data-category", "General");
    await expect(script).toHaveAttribute(
      "data-category-id",
      "DIC_kwDORVH_184C247J"
    );
    await expect(script).toHaveAttribute("data-mapping", "pathname");
    await expect(script).toHaveAttribute("data-lang", "en");
    await expect(script).toHaveAttribute("crossorigin", "anonymous");
    expect(asked).toEqual([GISCUS_CLIENT]);
  });

  test("load at once for a reader who comes back from signing in", async ({
    page,
  }) => {
    const asked: string[] = [];
    page.on("request", request => {
      if (request.url().startsWith(GISCUS)) asked.push(request.url());
    });

    // Giscus sends a reader back to the box of the comments, by its id.
    const box = "discussion";
    await page.goto(`${pathOf(CODE_POST)}?giscus=a-session#${box}`);

    await expect(page.locator(`#comments #${box}.giscus`)).toBeInViewport();
    await expect(
      page.locator(`#comments script[src="${GISCUS_CLIENT}"]`)
    ).toHaveCount(1);
    expect(asked).toEqual([GISCUS_CLIENT]);
  });

  test("keep room for themselves before they load", async ({ page }) => {
    await page.goto(pathOf(CODE_POST));

    const height = await page
      .locator("#comments .giscus")
      .evaluate(box => box.getBoundingClientRect().height);
    // 20rem.
    expect(height).toBeGreaterThanOrEqual(320);
  });

  test("take a theme that the reader picks, once their frame has said it is ready", async ({
    page,
  }) => {
    let letTheWidgetLoad = (): void => {};
    const held = new Promise<void>(resolve => {
      letTheWidgetLoad = resolve;
    });
    await page.route(GISCUS_CLIENT, route =>
      route.fulfill({ contentType: "text/javascript", body: FAKE_CLIENT })
    );
    await page.route(GISCUS_WIDGET, async route => {
      await held;
      await route.fulfill({ contentType: "text/html", body: FAKE_WIDGET });
    });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(pathOf(CODE_POST));
    const toggle = page.getByRole("button", { name: "Dark theme" });

    await page.locator("#comments").scrollIntoViewIfNeeded();
    const frameElement = page.locator("#comments iframe.giscus-frame");
    await expect(frameElement).toHaveAttribute("src", /theme=light$/);

    // The frame is still loading. A message now would go to the wrong
    // document, and the browser would log an error for it.
    await toggle.click();
    await twoFrames(page);

    letTheWidgetLoad();
    await expect
      .poll(() => page.frames().some(frame => GISCUS_WIDGET.test(frame.url())))
      .toBe(true);
    const widget = page
      .frames()
      .find(frame => GISCUS_WIDGET.test(frame.url()))!;
    await expect
      .poll(() => heardBy(widget))
      .toEqual([themeMessage(page, "dark")]);

    await toggle.click();
    await expect
      .poll(() => heardBy(widget))
      .toEqual([themeMessage(page, "dark"), themeMessage(page, "light")]);
  });

  test("are told nothing when the theme has not changed", async ({ page }) => {
    await page.route(GISCUS_CLIENT, route =>
      route.fulfill({ contentType: "text/javascript", body: FAKE_CLIENT })
    );
    await page.route(GISCUS_WIDGET, route =>
      route.fulfill({ contentType: "text/html", body: FAKE_WIDGET })
    );
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(pathOf(CODE_POST));

    await page.locator("#comments").scrollIntoViewIfNeeded();
    await expect
      .poll(() => page.frames().some(frame => GISCUS_WIDGET.test(frame.url())))
      .toBe(true);
    const widget = page
      .frames()
      .find(frame => GISCUS_WIDGET.test(frame.url()))!;
    expect(widget.url()).toMatch(/theme=dark$/);

    await twoFrames(page);
    expect(await heardBy(widget)).toEqual([]);
  });
});
