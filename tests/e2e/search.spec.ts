import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { summarize, WCAG_TAGS } from "./axe";
import { expect, test } from "./fixtures";
import {
  layoutShifts,
  recordLayoutShifts,
  SHIFT_BUDGET,
  shiftReport,
  shiftTotal,
} from "./layout-shifts";

/** A query with a few results, the first of them this post. */
const QUERY = "vim";
const FIRST_RESULT = "/posts/where-vim-came-from";
/** Another query, whose first result is this post. */
const OTHER_QUERY = "lambda";
const OTHER_FIRST_RESULT = "/posts/modern-cpp-lambda-features";
/** A query with more results than the list shows. */
const BROAD_QUERY = "a";
/**
 * A query that matches no post. Pagefind matches a Latin word that no post
 * has by its first letters, so it has to be Hangul.
 */
const NO_MATCH = "빔";
/** How many results the list shows at most. */
const MAX_RESULTS = 8;

const TYPE_TO_SEARCH = "Type to search.";
const SEARCHING = "Searching.";
const NO_POSTS = "No posts match.";
const UNAVAILABLE = "Search is unavailable right now.";
const NEEDS_JAVASCRIPT = "Search runs in your browser and needs JavaScript.";

const MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
// Chrome logs the 404 status of the document itself as a console error.
const NOT_FOUND = /status of 404/;
const PAGEFIND_SCRIPT = "**/pagefind/pagefind.js";
/** The worker in which Pagefind searches when the browser lets it start. */
const PAGEFIND_WORKER = "**/pagefind/pagefind-worker.js";
/** The files that hold what a result shows: its title, address and excerpt. */
const PAGEFIND_FRAGMENT = "**/pagefind/fragment/*.pf_fragment";

const dialogOf = (page: Page): Locator => page.locator("#search-dialog");
const boxOf = (scope: Locator): Locator =>
  scope.getByRole("combobox", { name: "Search posts" });
const optionsOf = (scope: Locator): Locator => scope.getByRole("option");
const statusOf = (scope: Locator): Locator => scope.getByRole("status");
const headerSearch = (page: Page): Locator =>
  page.getByRole("banner").getByRole("link", { name: /^Search/ });
const endsWith = (path: string): RegExp =>
  new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

/** Opens the dialog from the header and searches for `query`. */
async function searchFor(page: Page, query: string): Promise<Locator> {
  await headerSearch(page).click();
  const dialog = dialogOf(page);
  await boxOf(dialog).fill(query);
  return dialog;
}

test.describe("the search dialog", () => {
  test("Ctrl+K and slash open the dialog, Esc closes and restores focus", async ({
    page,
  }) => {
    await page.goto("/posts");
    const dialog = dialogOf(page);
    const start = page.getByRole("banner").getByRole("link", { name: "Tags" });

    for (const shortcut of ["Control+k", "Meta+k", "/"]) {
      await start.focus();
      await page.keyboard.press(shortcut);
      await expect(dialog, shortcut).toBeVisible();
      await expect(boxOf(dialog), shortcut).toBeFocused();

      await page.keyboard.press("Escape");
      await expect(dialog, shortcut).toBeHidden();
      await expect(start, shortcut).toBeFocused();
    }
  });

  test("a slash typed into a field is a character, not a shortcut", async ({
    page,
  }) => {
    await page.goto("/");
    await page.keyboard.press("/");
    const dialog = dialogOf(page);
    await expect(boxOf(dialog)).toBeFocused();
    await page.keyboard.type("a/b");
    await expect(boxOf(dialog)).toHaveValue("a/b");
    await expect(dialog).toBeVisible();

    await page.goto("/search");
    const box = boxOf(page.getByRole("main"));
    await box.focus();
    await page.keyboard.type("/");
    await expect(box).toHaveValue("/");
    await expect(dialogOf(page)).toBeHidden();
  });

  test("the Close button and a click outside close the dialog", async ({
    page,
  }) => {
    await page.goto("/");
    const trigger = headerSearch(page);
    const dialog = dialogOf(page);

    await trigger.click();
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await expect(dialog).toBeVisible();
    // The corner of the window is outside the box of the dialog.
    await page.mouse.click(4, 4);
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("gives the focus to its trigger also when the click did not", async ({
    page,
  }) => {
    // Safari does not focus a link it clicks, so the browser alone would
    // give the focus back to the page instead of the trigger.
    await page.goto("/");
    const trigger = headerSearch(page);
    const dialog = dialogOf(page);

    await trigger.dispatchEvent("click");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test.describe("on the page for a missing address", () => {
    test.use({ allowConsoleErrors: [NOT_FOUND] });

    test("each trigger opens the dialog and gets the focus back", async ({
      page,
    }) => {
      await page.goto("/no-such-page");
      const dialog = dialogOf(page);
      const triggers = page.locator("[data-search-open]");
      await expect(triggers).toHaveCount(2);

      for (const trigger of await triggers.all()) {
        await trigger.click();
        await expect(dialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
      }
    });
  });

  test("typing vim lists where-vim-came-from with a slashless link", async ({
    page,
  }) => {
    await page.goto("/");
    const dialog = await searchFor(page, QUERY);
    const first = optionsOf(dialog).first();

    await expect(first).toHaveAttribute("href", FIRST_RESULT);
    // The words of a Korean post are marked as Korean, its tag as English.
    await expect(first).toHaveAttribute("lang", "ko");
    await expect(first.locator('[lang="en"]')).toHaveText("vim");
    await expect(first.locator("mark").first()).toHaveText(/vim/i);
    await expect(boxOf(dialog)).toHaveAttribute("aria-expanded", "true");

    const hrefs = await optionsOf(dialog).evaluateAll(links =>
      links.map(link => link.getAttribute("href"))
    );
    expect(hrefs.length).toBeGreaterThan(1);
    expect(hrefs.length).toBeLessThanOrEqual(MAX_RESULTS);
    for (const href of hrefs) expect(href).toMatch(/^\/posts\/[a-z0-9-]+$/);
    await expect(statusOf(dialog)).toHaveText(`${hrefs.length} posts match.`);
  });

  test("shows at most eight results, and says how many matched", async ({
    page,
  }) => {
    await page.goto("/");
    const dialog = await searchFor(page, BROAD_QUERY);
    const status = statusOf(dialog);

    await expect(status).toHaveText(
      new RegExp(`^\\d+ posts match\\. Showing the first ${MAX_RESULTS}\\.$`)
    );
    await expect(optionsOf(dialog)).toHaveCount(MAX_RESULTS);
    const total = Number(/^\d+/.exec((await status.textContent()) ?? "")?.[0]);
    expect(total).toBeGreaterThan(MAX_RESULTS);
  });

  test("says when no post matches, and when the box is empty", async ({
    page,
  }) => {
    await page.goto("/");
    const dialog = await searchFor(page, NO_MATCH);

    await expect(statusOf(dialog)).toHaveText(NO_POSTS);
    await expect(optionsOf(dialog)).toHaveCount(0);
    await expect(boxOf(dialog)).toHaveAttribute("aria-expanded", "false");

    await boxOf(dialog).fill("");
    await expect(statusOf(dialog)).toHaveText(TYPE_TO_SEARCH);
  });

  test("arrow keys and Enter open a result", async ({ page }) => {
    await page.goto("/");
    const dialog = await searchFor(page, QUERY);
    const box = boxOf(dialog);
    const options = optionsOf(dialog);
    const selected = dialog.locator('[role="option"][aria-selected="true"]');
    await expect(options.nth(2)).toBeVisible();
    const last = (await options.count()) - 1;
    await expect(selected).toHaveCount(0);

    const expectChosen = async (index: number): Promise<void> => {
      const option = options.nth(index);
      await expect(option).toHaveAttribute("aria-selected", "true");
      await expect(selected).toHaveCount(1);
      await expect(box).toHaveAttribute(
        "aria-activedescendant",
        (await option.getAttribute("id")) ?? "no id"
      );
    };

    await box.press("ArrowDown");
    await expectChosen(0);
    await box.press("ArrowDown");
    await expectChosen(1);
    await box.press("ArrowUp");
    await expectChosen(0);
    // The arrows wrap around at both ends.
    await box.press("ArrowUp");
    await expectChosen(last);
    await box.press("ArrowDown");
    await expectChosen(0);
    await box.press("ArrowDown");
    await expectChosen(1);

    const href = await options.nth(1).getAttribute("href");
    expect(href).toMatch(/^\/posts\//);
    await box.press("Enter");
    await expect(page).toHaveURL(endsWith(String(href)));
  });

  test("Enter with no result chosen opens the first one", async ({ page }) => {
    await page.goto("/");
    const dialog = await searchFor(page, QUERY);

    await expect(optionsOf(dialog).first()).toHaveAttribute(
      "href",
      FIRST_RESULT
    );
    await boxOf(dialog).press("Enter");
    await expect(page).toHaveURL(endsWith(FIRST_RESULT));
  });

  test("ignores keys during IME composition", async ({ page }) => {
    await page.goto("/");
    const dialog = await searchFor(page, QUERY);
    const box = boxOf(dialog);
    const options = optionsOf(dialog);
    await expect(options.nth(1)).toBeVisible();
    await box.press("ArrowDown");
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");

    let navigated = false;
    page.on("framenavigated", frame => {
      if (frame === page.mainFrame()) navigated = true;
    });
    // Chrome and Firefox flag a key that ends a composition; Safari ends
    // the composition first and sends the key with the code 229.
    for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
      for (const key of ["ArrowDown", "ArrowUp", "Enter", "Escape"]) {
        await box.dispatchEvent("keydown", { key, ...composing });
      }
    }
    await expect(options.nth(0)).toHaveAttribute("aria-selected", "true");
    // An Esc that cancels the composition leaves the dialog open.
    await expect(dialog).toBeVisible();

    // The same key outside a composition still moves the choice.
    await box.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    expect(navigated).toBe(false);
    await expect(page).toHaveURL(endsWith("/"));
  });

  test.describe("when the index fails to load", () => {
    test.use({ allowConsoleErrors: [/\/pagefind\/pagefind\.js\)$/] });

    test("shows an error when the index fails", async ({ page }) => {
      await page.route(PAGEFIND_SCRIPT, route =>
        route.fulfill({ status: 404, body: "" })
      );
      await page.goto("/");
      const trigger = headerSearch(page);
      await trigger.click();
      const dialog = dialogOf(page);

      await expect(statusOf(dialog)).toHaveText(UNAVAILABLE);
      await boxOf(dialog).fill(QUERY);
      await expect(statusOf(dialog)).toHaveText(UNAVAILABLE);
      await expect(optionsOf(dialog)).toHaveCount(0);
      await boxOf(dialog).fill("");
      await expect(statusOf(dialog)).toHaveText(UNAVAILABLE);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(trigger).toBeFocused();
    });
  });

  // A phone can lose a request on a train while the index is fine.
  test.describe("when a result fails to load", () => {
    // Chrome logs each request that the test makes fail.
    test.use({
      allowConsoleErrors: [/net::ERR_FAILED \(.*\/pagefind\/fragment\/.*\)$/],
    });

    test("says so, and the next search tries again", async ({ page }) => {
      let failing = true;
      await page.route(PAGEFIND_FRAGMENT, route =>
        failing ? route.abort("failed") : route.continue()
      );
      await page.goto("/");
      const dialog = await searchFor(page, QUERY);

      await expect(statusOf(dialog)).toHaveText(UNAVAILABLE);
      await expect(optionsOf(dialog)).toHaveCount(0);

      failing = false;
      await boxOf(dialog).fill(OTHER_QUERY);
      await expect(optionsOf(dialog).first()).toHaveAttribute(
        "href",
        OTHER_FIRST_RESULT
      );
    });
  });

  test.describe("when the search worker cannot start", () => {
    // Chrome names the worker file in the console error for its 404.
    test.use({ allowConsoleErrors: [/\/pagefind\/pagefind-worker\.js\)$/] });

    // Pagefind then searches on the page, as it also does when its worker
    // is slow to start. Only there does the page's policy have to allow
    // WebAssembly: a worker has the policy of its own response.
    test("searches on the page instead", async ({ page }) => {
      let blocked = false;
      await page.route(PAGEFIND_WORKER, route => {
        blocked = true;
        return route.fulfill({ status: 404, body: "" });
      });
      await page.goto("/");
      const dialog = await searchFor(page, QUERY);

      await expect(optionsOf(dialog).first()).toHaveAttribute(
        "href",
        FIRST_RESULT
      );
      expect(blocked, "the page asked for the worker").toBe(true);
    });
  });

  test("says it is searching while the index loads, and still closes", async ({
    page,
  }) => {
    let release = (): void => undefined;
    const held = new Promise<void>(resolve => {
      release = resolve;
    });
    await page.route(PAGEFIND_SCRIPT, async route => {
      await held;
      await route.continue();
    });
    await page.goto("/");
    const trigger = headerSearch(page);
    const dialog = await searchFor(page, QUERY);

    await expect(statusOf(dialog)).toHaveText(SEARCHING);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    release();
    await trigger.click();
    await expect(optionsOf(dialog).first()).toHaveAttribute(
      "href",
      FIRST_RESULT
    );
  });

  test("the open dialog passes axe in both themes", async ({ page }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/");
      const dialog = await searchFor(page, QUERY);
      await expect(optionsOf(dialog).first()).toBeVisible();
      await boxOf(dialog).press("ArrowDown");

      const { violations } = await new AxeBuilder({ page })
        .include("#search-dialog")
        .withTags(WCAG_TAGS)
        .analyze();
      expect(violations.map(summarize), colorScheme).toEqual([]);
    }
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 360, height: 740 } });

    test("the dialog and its results fit the screen", async ({ page }) => {
      await page.goto("/");
      const dialog = await searchFor(page, QUERY);
      await expect(optionsOf(dialog).nth(1)).toBeVisible();
      await expect(dialog.getByRole("button", { name: "Close" })).toBeVisible();

      const box = await dialog.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(360);
      const wide = await dialog.evaluate(element =>
        [element, ...element.querySelectorAll('[role="option"]')]
          .filter(node => node.scrollWidth > node.clientWidth)
          .map(node => node.id || node.tagName)
      );
      expect(wide).toEqual([]);
    });
  });
});

test.describe("the search page", () => {
  test("search page reads and updates ?q=", async ({ page }) => {
    await page.goto(`/search?q=${QUERY}`);
    const main = page.getByRole("main");
    const box = boxOf(main);

    await expect(box).toHaveValue(QUERY);
    await expect(optionsOf(main).first()).toHaveAttribute("href", FIRST_RESULT);
    // With a script the box works, so the note for readers without one hides.
    await expect(main.getByText(NEEDS_JAVASCRIPT)).toBeHidden();

    await box.fill(OTHER_QUERY);
    await expect(page).toHaveURL(endsWith(`/search?q=${OTHER_QUERY}`));
    await expect(optionsOf(main).first()).toHaveAttribute(
      "href",
      OTHER_FIRST_RESULT
    );

    await box.fill("modern c++");
    await expect(page).toHaveURL(endsWith("/search?q=modern+c%2B%2B"));
    await page.reload();
    await expect(boxOf(page.getByRole("main"))).toHaveValue("modern c++");

    await boxOf(page.getByRole("main")).fill("");
    await expect(page).toHaveURL(endsWith("/search"));
    await expect(statusOf(main)).toHaveText(TYPE_TO_SEARCH);
    await expect(optionsOf(main)).toHaveCount(0);
  });

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 360, height: 740 } });

    test("results that arrive after the page has loaded move nothing on it", async ({
      page,
    }) => {
      await recordLayoutShifts(page);
      await page.goto(`/search?q=${BROAD_QUERY}`);
      await expect(optionsOf(page.getByRole("main"))).toHaveCount(MAX_RESULTS);

      const shifts = await layoutShifts(page);
      expect(shiftTotal(shifts), shiftReport(shifts)).toBeLessThan(
        SHIFT_BUDGET
      );
    });
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("works without JavaScript", async ({ page }) => {
    await page.goto("/");
    const trigger = headerSearch(page);
    // A shortcut that cannot work is not offered.
    await expect(trigger.locator("kbd")).toBeHidden();

    await trigger.click();
    await expect(page).toHaveURL(endsWith("/search"));
    const main = page.getByRole("main");
    await expect(main.getByText(NEEDS_JAVASCRIPT)).toBeVisible();
    await expect(main.getByRole("link", { name: "archive" })).toHaveAttribute(
      "href",
      "/archives"
    );
    await expect(main.locator('input[type="search"]')).toBeHidden();
  });
});

for (const [platform, userAgent, hint] of [
  ["a Mac", MAC, "⌘K"],
  ["Windows", WINDOWS, "Ctrl K"],
] as const) {
  test.describe(`on ${platform}`, () => {
    test.use({ userAgent, allowConsoleErrors: [NOT_FOUND] });

    test(`every shortcut hint reads ${hint}`, async ({ page }) => {
      await page.goto("/no-such-page");
      const hints = page.locator("[data-search-kbd]");
      await expect(hints).toHaveCount(2);

      for (const kbd of await hints.all()) {
        await expect(kbd).toBeVisible();
        await expect(kbd).toHaveText(hint);
      }
    });
  });
}
