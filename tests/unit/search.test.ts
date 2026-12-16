import { describe, expect, it } from "vitest";
import { matchStatus } from "@/scripts/search/messages";
import { excerptParts, normalizeResultUrl } from "@/scripts/search/normalize";

describe("normalizeResultUrl", () => {
  // Pagefind names a page by its folder. The site answers that address
  // with a redirect to the one without the slash.
  it("drops the slash that ends the address of a post", () => {
    expect(normalizeResultUrl("/posts/foo/")).toBe("/posts/foo");
  });

  it("keeps the section that a result points to", () => {
    expect(normalizeResultUrl("/posts/foo/#intro")).toBe("/posts/foo#intro");
  });

  it("drops index.html, and the .html of a file", () => {
    expect(normalizeResultUrl("/posts/foo/index.html")).toBe("/posts/foo");
    expect(normalizeResultUrl("/posts/foo.html")).toBe("/posts/foo");
  });

  it("leaves the home page at its slash", () => {
    expect(normalizeResultUrl("/")).toBe("/");
    expect(normalizeResultUrl("/index.html")).toBe("/");
  });

  it("keeps a query and a fragment after the path it cleans", () => {
    expect(normalizeResultUrl("/posts/foo/?ref=search#intro")).toBe(
      "/posts/foo?ref=search#intro"
    );
  });
});

describe("excerptParts", () => {
  it("splits the marked words from the rest", () => {
    expect(excerptParts("where <mark>vim</mark> came from")).toEqual([
      { text: "where ", marked: false },
      { text: "vim", marked: true },
      { text: " came from", marked: false },
    ]);
  });

  it("handles marks at the ends and marks side by side", () => {
    expect(excerptParts("<mark>vim</mark> and <mark>vi</mark>")).toEqual([
      { text: "vim", marked: true },
      { text: " and ", marked: false },
      { text: "vi", marked: true },
    ]);
  });

  // Pagefind writes < and > as entities and leaves everything else as the
  // post has it, & included.
  it("turns the brackets Pagefind escapes back into text", () => {
    expect(excerptParts("std::vector&lt;int&gt; v")).toEqual([
      { text: "std::vector<int> v", marked: false },
    ]);
  });

  it("keeps markup in the text as text, and an ampersand as it is", () => {
    expect(
      excerptParts("[&] &lt;img src=x onerror=alert(1)&gt; <mark>a</mark>")
    ).toEqual([
      { text: "[&] <img src=x onerror=alert(1)> ", marked: false },
      { text: "a", marked: true },
    ]);
  });

  it("gives nothing for an empty excerpt", () => {
    expect(excerptParts("")).toEqual([]);
  });
});

describe("matchStatus", () => {
  it("says when nothing matches", () => {
    expect(matchStatus(0, 0)).toBe("No posts match.");
  });

  it("counts one post in the singular", () => {
    expect(matchStatus(1, 1)).toBe("1 post matches.");
  });

  it("counts more posts in the plural", () => {
    expect(matchStatus(5, 5)).toBe("5 posts match.");
  });

  it("says how many are shown when more match than fit", () => {
    expect(matchStatus(23, 8)).toBe("23 posts match. Showing the first 8.");
  });
});
