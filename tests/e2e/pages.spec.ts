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

/** Phone widths. WCAG 1.4.10 asks for no sideways scrolling down to 320px. */
const NARROW_WIDTHS = [320, 360];
const NARROW_HEIGHT = 740;

/** The home page, the lists, and the posts with the longest unbreakable content. */
const OVERFLOW_PATHS = [
  "/",
  "/posts",
  "/tags",
  "/archives",
  "/posts/where-vim-came-from",
  "/posts/json-resume-pdf-automation",
  "/posts/mattermost-slack-alternative",
];

interface Overflow {
  scrollWidth: number;
  clientWidth: number;
  tooWide: string[];
}

/** How wide the page is, and the first elements that reach past its edge. */
function horizontalOverflow(page: Page): Promise<Overflow> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const edge = root.clientWidth;
    // Content inside a box that scrolls or clips does not widen the page.
    const isClipped = (element: Element): boolean => {
      for (
        let parent = element.parentElement;
        parent && parent !== document.body;
        parent = parent.parentElement
      ) {
        if (getComputedStyle(parent).overflowX !== "visible") return true;
      }
      return false;
    };
    const tooWide = [...document.body.querySelectorAll("*")]
      .filter(
        element =>
          element.getBoundingClientRect().right > edge + 0.5 &&
          !isClipped(element)
      )
      .slice(0, 5)
      .map(element => {
        const name = element.tagName.toLowerCase();
        const cls = element.getAttribute("class") ?? "";
        const right = Math.round(element.getBoundingClientRect().right);
        return `<${name} class="${cls.slice(0, 60)}"> ends at ${right}px`;
      });
    return { scrollWidth: root.scrollWidth, clientWidth: edge, tooWide };
  });
}

for (const width of NARROW_WIDTHS) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: NARROW_HEIGHT });

    for (const path of OVERFLOW_PATHS) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);

      const { scrollWidth, clientWidth, tooWide } =
        await horizontalOverflow(page);

      expect(tooWide, `${path} at ${width}px`).toEqual([]);
      expect(scrollWidth, `${path} at ${width}px`).toBeLessThanOrEqual(
        clientWidth
      );
    }
  });
}

/** A sum of layout shifts below this counts as none. */
const SHIFT_BUDGET = 0.01;
/**
 * What a late web font may move on a page that lists posts. A stand-in font
 * takes the room of the web font to within a percent or so, which will not
 * always break a title at the same word, and these pages get a new title
 * with every post. One line that breaks elsewhere in the first screen costs
 * about 0.03. This is the most that Core Web Vitals calls good.
 */
const LATE_FONT_LIST_BUDGET = 0.1;
/** Long enough for the page to be drawn before a web font arrives. */
const FONT_DELAY_MS = 700;

const SHIFT_PATHS = ["/", "/posts", "/posts/modern-cpp-lambda-features"];
/** A post in English: all of its text is set in the web font. */
const ENGLISH_POST =
  "/posts/boosting-bot-protection-with-haproxy-and-stick-tables";
/** The posts do not change, so a late web font may move nothing on them. */
const LATE_FONT_CASES = [
  { path: "/", budget: LATE_FONT_LIST_BUDGET },
  { path: "/posts", budget: LATE_FONT_LIST_BUDGET },
  { path: "/posts/modern-cpp-lambda-features", budget: SHIFT_BUDGET },
  { path: ENGLISH_POST, budget: SHIFT_BUDGET },
];
const SHIFT_VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 1440, height: 900 },
];

interface ShiftRecord {
  value: number;
  moved: string[];
}

interface ShiftWindow {
  __takeLayoutShifts: () => ShiftRecord[];
}

/** Starts recording layout shifts before the page draws its first frame. */
async function recordLayoutShifts(page: Page): Promise<void> {
  await page.addInitScript(() => {
    interface ShiftSource {
      node: Node | null;
      previousRect: DOMRectReadOnly;
      currentRect: DOMRectReadOnly;
    }
    interface ShiftEntry extends PerformanceEntry {
      value: number;
      hadRecentInput: boolean;
      sources: ShiftSource[];
    }

    const shifts: { value: number; moved: string[] }[] = [];
    const describe = ({ node, previousRect, currentRect }: ShiftSource) => {
      const element = node instanceof Element ? node : node?.parentElement;
      const name = element
        ? `${element.tagName.toLowerCase()}.${(element.getAttribute("class") ?? "").split(" ")[0]}`
        : "?";
      const from = `${Math.round(previousRect.x)},${Math.round(previousRect.y)} ${Math.round(previousRect.width)}x${Math.round(previousRect.height)}`;
      const to = `${Math.round(currentRect.x)},${Math.round(currentRect.y)} ${Math.round(currentRect.width)}x${Math.round(currentRect.height)}`;
      return `${name} [${from}] to [${to}]`;
    };
    const keep = (entries: PerformanceEntryList): void => {
      for (const entry of entries as ShiftEntry[]) {
        // A shift right after the reader acted is one they asked for.
        if (entry.hadRecentInput) continue;
        shifts.push({
          value: entry.value,
          moved: entry.sources.map(describe),
        });
      }
    };
    const observer = new PerformanceObserver(list => keep(list.getEntries()));
    observer.observe({ type: "layout-shift", buffered: true });

    (
      window as unknown as { __takeLayoutShifts: () => typeof shifts }
    ).__takeLayoutShifts = () => {
      keep(observer.takeRecords());
      return shifts;
    };
  });
}

/** The shifts so far, once the fonts are in and two more frames are drawn. */
async function layoutShifts(page: Page): Promise<ShiftRecord[]> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );
  });
  return page.evaluate(() =>
    (window as unknown as ShiftWindow).__takeLayoutShifts()
  );
}

const shiftTotal = (shifts: readonly ShiftRecord[]): number =>
  shifts.reduce((sum, shift) => sum + shift.value, 0);

const shiftReport = (shifts: readonly ShiftRecord[]): string =>
  shifts
    .map(shift => `${shift.value.toFixed(4)}: ${shift.moved.join("; ")}`)
    .join("\n");

test.describe("no layout shift during load", () => {
  for (const path of SHIFT_PATHS) {
    for (const viewport of SHIFT_VIEWPORTS) {
      test(`${path} at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await recordLayoutShifts(page);

        await page.goto(path);
        const shifts = await layoutShifts(page);

        expect(shiftTotal(shifts), shiftReport(shifts)).toBeLessThan(
          SHIFT_BUDGET
        );
      });
    }
  }
});

test.describe("when the web fonts arrive late", () => {
  for (const { path, budget } of LATE_FONT_CASES) {
    for (const viewport of SHIFT_VIEWPORTS) {
      test(`${path} at ${viewport.width}px shifts less than ${budget}`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport);
        await recordLayoutShifts(page);
        await page.route(/\.woff2$/, async route => {
          await new Promise(resolve => setTimeout(resolve, FONT_DELAY_MS));
          await route.continue();
        });

        await page.goto(path);
        const shifts = await layoutShifts(page);

        // The page was drawn in the fallback fonts first, and the web fonts
        // replaced them: otherwise this test has measured nothing.
        const timing = await page.evaluate(() => ({
          firstPaint:
            performance.getEntriesByName("first-contentful-paint")[0]
              ?.startTime ?? Infinity,
          firstFont: Math.min(
            ...performance
              .getEntriesByType("resource")
              .filter(entry => entry.name.endsWith(".woff2"))
              .map(entry => (entry as PerformanceResourceTiming).responseEnd)
          ),
          sansInUse: document.fonts.check('1em "Geist Variable"'),
          monoInUse: document.fonts.check('1em "Geist Mono Variable"'),
        }));
        expect(timing.firstPaint).toBeLessThan(timing.firstFont);
        expect(timing).toMatchObject({ sansInUse: true, monoInUse: true });

        expect(shiftTotal(shifts), shiftReport(shifts)).toBeLessThan(budget);
      });
    }
  }
});
