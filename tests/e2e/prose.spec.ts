import AxeBuilder from "@axe-core/playwright";
import { summarize } from "./axe";
import { expect, test } from "./fixtures";

/** A post whose code has comments, keywords, strings and function names. */
const CODE_POST = "/posts/modern-cpp-lambda-features";
const TABLE_POST = "/posts/gcc-gpp-version-management";

/** What a note in the code puts on its line: classes, and a sign before it. */
const MARKS = [
  { note: "[!code highlight]", classes: ["highlighted"], sign: "none" },
  { note: "[!code ++]", classes: ["diff", "add"], sign: '"+"' },
  { note: "[!code --]", classes: ["diff", "remove"], sign: '"-"' },
];

test.describe("a marked line of code", () => {
  for (const { note, classes, sign } of MARKS) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(`${note} is tinted and keeps its contrast, ${colorScheme}`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme });
        await page.goto(CODE_POST);

        // No post marks a line yet, so every line of this one is marked here.
        const drawn = await page.evaluate(marks => {
          const lines = document.querySelectorAll(".astro-code .line");
          for (const line of lines) line.classList.add(...marks);
          return {
            lines: lines.length,
            ground: getComputedStyle(lines[0]).backgroundColor,
            sign: getComputedStyle(lines[0], "::before").content,
          };
        }, classes);

        expect(drawn.lines).toBeGreaterThan(100);
        expect(drawn.ground).not.toBe("rgba(0, 0, 0, 0)");
        expect(drawn.sign).toBe(sign);

        const { violations, passes } = await new AxeBuilder({ page })
          .include(".code-frame")
          .withRules(["color-contrast"])
          .analyze();
        expect(violations.map(summarize)).toEqual([]);
        // Colors that axe cannot read are not violations, so count what it
        // did measure.
        const measured = passes.flatMap(({ nodes }) => nodes).length;
        expect(measured).toBeGreaterThan(drawn.lines);
      });
    }
  }
});

test("a table wider than the screen scrolls in its box, by keyboard too", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(TABLE_POST);

  const box = page.locator(".table-scroll").first();
  const table = box.locator("table");
  // No table of the site is this wide, so this one is stretched.
  await table.evaluate(element => {
    element.style.minWidth = "900px";
  });

  // A table shown as a block has no rows and columns for a screen reader
  // in Safari before 17.
  expect(
    await table.evaluate(element => getComputedStyle(element).display)
  ).toBe("table");
  expect(
    await page.evaluate(() => {
      const { scrollWidth, clientWidth } = document.documentElement;
      return scrollWidth - clientWidth;
    })
  ).toBe(0);
  expect(
    await box.evaluate(element => element.scrollWidth - element.clientWidth)
  ).toBeGreaterThan(0);

  await box.focus();
  await expect(box).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => box.evaluate(element => element.scrollLeft))
    .toBeGreaterThan(0);
});
