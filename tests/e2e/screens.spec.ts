import path from "node:path";
import type { Page } from "@playwright/test";
import { test } from "./fixtures";

/** The pages a visual review looks at, by the name used in the file. */
const SHOTS: Record<string, string> = {
  home: "/",
  post: "/posts/modern-cpp-lambda-features",
  tags: "/tags",
  archives: "/archives",
  search: "/search?q=vim",
  about: "/about",
  "404": "/no-such-page",
};

const WIDTHS = [360, 768, 1024, 1440];
const THEMES = ["light", "dark"] as const;
const VIEWPORT_HEIGHT = 900;

// Chrome logs the 404 status of the document itself as a console error.
const NOT_FOUND = /status of 404/;

/** Loads what a full-page shot would otherwise catch half done. */
async function settle(page: Page, name: string): Promise<void> {
  if (name === "search") {
    await page.locator('main a[href^="/posts/"]').first().waitFor();
  }
  await page.evaluate(async () => {
    // Images below the fold wait for a scroll that a screenshot never makes.
    for (const image of document.images) image.loading = "eager";
    await Promise.all(
      [...document.images].map(image => image.decode().catch(() => undefined))
    );
    await document.fonts.ready;
  });
}

// There are no assertions here. The files are for a person to look at.
for (const [name, url] of Object.entries(SHOTS)) {
  test.describe(name, () => {
    test.use({ allowConsoleErrors: name === "404" ? [NOT_FOUND] : [] });

    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        test(`${name} ${theme} ${width}`, async ({ page }, testInfo) => {
          await page.setViewportSize({ width, height: VIEWPORT_HEIGHT });
          await page.emulateMedia({
            colorScheme: theme,
            reducedMotion: "reduce",
          });
          await page.goto(url);
          await settle(page, name);

          await page.screenshot({
            path: path.join(
              testInfo.project.outputDir,
              "screens",
              `${name}-${theme}-${width}.png`
            ),
            fullPage: true,
          });
        });
      }
    }
  });
}
