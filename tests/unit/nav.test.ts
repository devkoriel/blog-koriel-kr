import { describe, expect, it } from "vitest";
import { currentSection, NAV_ITEMS } from "@/utils/nav";

describe("NAV_ITEMS", () => {
  it("lists the sections in the order the header shows them", () => {
    expect(NAV_ITEMS.map(({ label, href }) => [label, href])).toEqual([
      ["Posts", "/posts"],
      ["Tags", "/tags"],
      ["Archive", "/archives"],
      ["About", "/about"],
    ]);
  });
});

describe("currentSection", () => {
  it.each([
    ["/posts", "/posts"],
    ["/posts/", "/posts"],
    ["/posts/2", "/posts"],
    ["/posts/where-vim-came-from", "/posts"],
    ["/tags", "/tags"],
    ["/tags/development", "/tags"],
    ["/tags/development/2/", "/tags"],
    ["/archives", "/archives"],
    ["/about", "/about"],
  ])("puts %s under %s", (pathname, section) => {
    expect(currentSection(pathname)).toBe(section);
  });

  it.each(["/", "/search", "/404", "/no-such-page"])(
    "puts %s under no section",
    pathname => {
      expect(currentSection(pathname)).toBeUndefined();
    }
  );

  it("matches whole path segments, not prefixes of a name", () => {
    expect(currentSection("/postscript")).toBeUndefined();
    expect(currentSection("/about-this-site")).toBeUndefined();
    expect(currentSection("/tagsoup/2")).toBeUndefined();
  });
});
