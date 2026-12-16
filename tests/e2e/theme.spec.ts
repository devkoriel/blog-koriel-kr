import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";

type Theme = "light" | "dark";

/** The page background of each theme, as the browser reports it. */
const BACKGROUND: Record<Theme, string> = {
  light: "rgb(251, 251, 250)",
  dark: "rgb(12, 14, 19)",
};

const THEME_COLOR: Record<Theme, string> = {
  light: "#fbfbfa",
  dark: "#0c0e13",
};

const toggleOf = (page: Page): Locator =>
  page.getByRole("button", { name: "Dark theme" });

/** The color a browser takes for its own UI: the first tag that applies. */
function themeColorOf(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const tags = [
      ...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'),
    ];
    const used = tags.find(tag => !tag.media || matchMedia(tag.media).matches);
    return used?.content ?? null;
  });
}

async function expectTheme(page: Page, theme: Theme): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    BACKGROUND[theme]
  );
  await expect(toggleOf(page)).toHaveAttribute(
    "aria-pressed",
    String(theme === "dark")
  );
  await expect.poll(() => themeColorOf(page)).toBe(THEME_COLOR[theme]);
}

/** Changes the OS setting and waits until the page has been told. */
async function setOsTheme(page: Page, colorScheme: Theme): Promise<void> {
  await page.emulateMedia({ colorScheme });
  // Listeners for the change run in the next rendering update.
  await page.evaluate(
    () =>
      new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      )
  );
}

test("follows the OS theme when nothing is stored", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expectTheme(page, "dark");

  // A change of the OS setting reaches a page that is already open.
  await setOsTheme(page, "light");
  await expectTheme(page, "light");

  await page.reload();
  await expectTheme(page, "light");
});

test("toggle persists across navigation and reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expectTheme(page, "light");

  await toggleOf(page).click();
  await expectTheme(page, "dark");

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Posts" })
    .click();
  await expect(page).toHaveURL(/\/posts$/);
  await expectTheme(page, "dark");

  await page.reload();
  await expectTheme(page, "dark");

  // The toggle goes both ways.
  await toggleOf(page).click();
  await expectTheme(page, "light");
});

test("explicit choice wins over OS changes", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await toggleOf(page).click();
  await expectTheme(page, "light");

  await setOsTheme(page, "light");
  await setOsTheme(page, "dark");
  await expectTheme(page, "light");

  await page.reload();
  await expectTheme(page, "light");
});

// A browser can refuse storage in two ways, and the site has to live with both.
const BLOCKED_STORAGE: Record<string, () => void> = {
  "its methods throw": () => {
    const refuse = (): never => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    };
    Storage.prototype.getItem = refuse;
    Storage.prototype.setItem = refuse;
  },
  "reading it throws": () => {
    Object.defineProperty(window, "localStorage", {
      get(): never {
        throw new DOMException("Access is denied.", "SecurityError");
      },
    });
  },
};

for (const [how, blockStorage] of Object.entries(BLOCKED_STORAGE)) {
  test(`survives blocked storage when ${how}`, async ({ page }) => {
    await page.addInitScript(blockStorage);
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expectTheme(page, "dark");

    await toggleOf(page).click();
    await expectTheme(page, "light");

    // The pick holds for the rest of the visit, whatever the OS does.
    await setOsTheme(page, "light");
    await setOsTheme(page, "dark");
    await expectTheme(page, "light");

    // Nothing could be stored, so the next load asks the OS again.
    await page.reload();
    await expectTheme(page, "dark");
  });
}

test("a page that comes back from the back-forward cache takes the stored theme", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expectTheme(page, "light");

  // The reader went on to another page and picked dark there.
  const later = await context.newPage();
  await later.emulateMedia({ colorScheme: "light" });
  await later.goto("/posts");
  await toggleOf(later).click();
  await expectTheme(later, "dark");
  await later.close();

  // Going back restores the first page as it was left. Scripts do not run
  // again, so the browser's `pageshow` is all the page hears.
  await page.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true })
    );
  });
  await expectTheme(page, "dark");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("works without JavaScript", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");

    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      BACKGROUND.dark
    );
    // A toggle that cannot work is not shown.
    await expect(page.locator("#theme-toggle")).toBeHidden();

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      BACKGROUND.light
    );

    const search = page
      .getByRole("banner")
      .getByRole("link", { name: /^Search/ });
    await expect(search).toHaveAttribute("href", "/search");
    await search.click();
    await expect(page).toHaveURL(/\/search$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Search");
  });
});
