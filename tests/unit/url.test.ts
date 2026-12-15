import { describe, expect, it } from "vitest";
import {
  absoluteUrl,
  pagePath,
  postPath,
  tagPath,
  withoutTrailingSlash,
} from "@/utils/url";

describe("withoutTrailingSlash", () => {
  it.each([
    ["/", "/"],
    ["", "/"],
    ["/posts/", "/posts"],
    ["/posts/foo//", "/posts/foo"],
    ["/posts/foo", "/posts/foo"],
  ])("turns %j into %j", (input, expected) => {
    expect(withoutTrailingSlash(input)).toBe(expected);
  });
});

describe("absoluteUrl", () => {
  it("keeps the slash on the site root", () => {
    expect(absoluteUrl("/")).toBe("https://blog.koriel.kr/");
  });

  it("drops the trailing slash on every other path", () => {
    expect(absoluteUrl("/posts/foo/")).toBe("https://blog.koriel.kr/posts/foo");
  });
});

describe("postPath", () => {
  it("puts a post id under /posts", () => {
    expect(postPath("where-vim-came-from")).toBe("/posts/where-vim-came-from");
  });
});

describe("tagPath", () => {
  it("links the first page of a tag without a page number", () => {
    expect(tagPath("cpp")).toBe("/tags/cpp");
    expect(tagPath("cpp", 1)).toBe("/tags/cpp");
  });

  it("appends the page number from page 2 on", () => {
    expect(tagPath("development", 2)).toBe("/tags/development/2");
  });
});

describe("pagePath", () => {
  it("returns the base path for page 1", () => {
    expect(pagePath("/posts", 1)).toBe("/posts");
  });

  it("appends the page number from page 2 on", () => {
    expect(pagePath("/posts", 3)).toBe("/posts/3");
  });
});
