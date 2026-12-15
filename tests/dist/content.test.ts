import { describe, expect, it } from "vitest";
import { backslashEscapesIn, danglingFragments, proseOf } from "../html";
import { listPages, loadPage } from "./site";

const pages = listPages().map(page => ({
  path: page.path,
  root: loadPage(page.path),
}));

describe("rendered content", () => {
  it("in-page anchors resolve on every page", () => {
    const dangling = pages.flatMap(({ path, root }) =>
      danglingFragments(root).map(href => `${path} ${href}`)
    );

    expect(pages.length).toBeGreaterThan(0);
    expect(dangling).toEqual([]);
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
});
