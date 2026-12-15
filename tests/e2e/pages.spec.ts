import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** One page of every kind the site has. */
const PAGE_TYPES = [
  "/",
  "/posts",
  "/posts/2",
  "/tags",
  "/tags/development",
  "/archives",
  "/about",
  "/search",
  "/no-such-page",
  "/posts/modern-cpp-lambda-features",
  "/posts/where-vim-came-from",
  "/posts/how-i-use-claude-code",
];

const MISSING_PAGE = "/no-such-page";
// Chrome logs the 404 status of the document itself as a console error.
const NOT_FOUND = /status of 404/;

type AxeViolation = Awaited<
  ReturnType<AxeBuilder["analyze"]>
>["violations"][number];

/** A violation in one line, with the first elements it was found on. */
function summarize({ id, help, nodes }: AxeViolation): string {
  const where = nodes
    .slice(0, 5)
    .map(node => `${node.target.join(" ")} (${node.any[0]?.message ?? ""})`);
  return `${id}: ${help}, ${nodes.length} time(s): ${where.join("; ")}`;
}

/** Waits for what a page builds after it has loaded. */
async function settle(page: Page, path: string): Promise<void> {
  if (path === "/search") {
    await expect(page.locator("main input").first()).toBeVisible();
  }
}

test.describe("page types pass axe in both themes", () => {
  for (const path of PAGE_TYPES) {
    test.describe(() => {
      test.use({
        allowConsoleErrors: path === MISSING_PAGE ? [NOT_FOUND] : [],
      });

      test(path, async ({ page }) => {
        for (const colorScheme of ["light", "dark"] as const) {
          await page.emulateMedia({ colorScheme });
          await page.goto(path);
          await expect(page.locator("html")).toHaveAttribute(
            "data-theme",
            colorScheme
          );
          await settle(page, path);

          const { violations } = await new AxeBuilder({ page })
            .withTags(WCAG_TAGS)
            .analyze();

          expect(violations.map(summarize), `${path}, ${colorScheme}`).toEqual(
            []
          );
          await expect(
            page.locator("h1"),
            `${path}, ${colorScheme}`
          ).toHaveCount(1);
        }
      });
    });
  }
});

const TAB_PRESSES = 25;
const RING_WIDTH = 2;

interface FocusStop {
  what: string;
  href: string | null;
  outlineStyle: string;
  outlineWidth: number;
  onScreen: boolean;
}

/** The element that has keyboard focus, and how its focus ring is drawn. */
function focusedElement(page: Page): Promise<FocusStop | null> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return null;

    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    const name =
      element.getAttribute("aria-label") ?? element.textContent ?? "";
    return {
      what: `<${element.tagName.toLowerCase()}> ${name.trim().replace(/\s+/g, " ").slice(0, 40)}`,
      href: element.getAttribute("href"),
      outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
      onScreen:
        box.width > 0 &&
        box.height > 0 &&
        box.bottom > 0 &&
        box.right > 0 &&
        box.top < innerHeight &&
        box.left < innerWidth,
    };
  });
}

test.describe("focus is visible on every control", () => {
  // Without motion, the scroll that follows focus is over before the check.
  test.use({ reducedMotion: "reduce" });

  for (const path of ["/", "/posts/modern-cpp-lambda-features"]) {
    test(path, async ({ page }) => {
      await page.goto(path);

      const stops: FocusStop[] = [];
      for (let press = 0; press < TAB_PRESSES; press++) {
        await page.keyboard.press("Tab");
        const stop = await focusedElement(page);
        expect(stop, `Tab ${press + 1} left the page`).not.toBeNull();
        stops.push(stop!);
      }

      expect(stops[0]).toMatchObject({
        what: "<a> Skip to content",
        href: "#main",
      });
      expect(new Set(stops.map(stop => stop.what)).size).toBeGreaterThan(
        TAB_PRESSES / 2
      );

      const unseen = stops
        .filter(
          stop =>
            stop.outlineStyle === "none" ||
            stop.outlineWidth < RING_WIDTH ||
            !stop.onScreen
        )
        .map(
          ({ what, outlineStyle, outlineWidth, onScreen }) =>
            `${what}: outline ${outlineStyle} ${outlineWidth}px, ${onScreen ? "on" : "off"} screen`
        );
      expect(unseen).toEqual([]);
    });
  }

  test("the skip link takes the keyboard into the page content", async ({
    page,
  }) => {
    await page.goto("/posts/modern-cpp-lambda-features");

    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);

    await page.keyboard.press("Tab");
    const landed = await page.evaluate(() => ({
      inMain: document.activeElement?.closest("main") !== null,
      inHeader: document.activeElement?.closest("header") !== null,
    }));
    expect(landed).toEqual({ inMain: true, inHeader: false });
  });
});
