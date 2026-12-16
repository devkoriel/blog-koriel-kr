import { describe, expect, it } from "vitest";
import { servedPath } from "../../scripts/list-site-urls.mjs";

describe("servedPath", () => {
  it("maps a built file to the URL it is served at", () => {
    expect(servedPath("index.html")).toBe("/");
    expect(servedPath("posts/where-vim-came-from/index.html")).toBe(
      "/posts/where-vim-came-from"
    );
    expect(servedPath("tags/development/2/index.html")).toBe(
      "/tags/development/2"
    );
    expect(servedPath("rss.xml")).toBe("/rss.xml");
    expect(servedPath("posts/foo/index.png")).toBe("/posts/foo/index.png");
  });

  it("returns null for files that have no stable public URL", () => {
    for (const file of [
      "404.html",
      "_astro/a.css",
      "pagefind/pagefind.js",
      "_headers",
      "_redirects",
    ]) {
      expect(servedPath(file)).toBeNull();
    }
  });
});
