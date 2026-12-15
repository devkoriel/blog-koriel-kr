import { describe, expect, it } from "vitest";
import type { PostLike } from "@/utils/posts";
import {
  getPostsByTag,
  getUniqueTags,
  groupTags,
  tagSlug,
  type TagInfo,
} from "@/utils/tags";

function p(id: string, pubIso: string, tags: string[]): PostLike {
  return { id, data: { title: id, pubDatetime: new Date(pubIso), tags } };
}

function tag(slug: string, count = 1, name = slug): TagInfo {
  return { slug, name, count };
}

const ids = (posts: PostLike[]): string[] => posts.map(post => post.id);
const slugs = (tags: TagInfo[]): string[] => tags.map(item => item.slug);

describe("tagSlug", () => {
  it.each([
    ["c++", "cpp"],
    ["c++11", "cpp11"],
    ["c", "c"],
    ["remote-work", "remote-work"],
    ["Web Development", "web-development"],
    ["개발-방법", "개발-방법"],
    ["노트 정리", "노트-정리"],
    ["ci/cd", "ci-cd"],
    ["k8s", "k8s"],
    ["a  &  b", "a-b"],
    [" .vimrc! ", "vimrc"],
  ])("%s becomes %s", (name, slug) => {
    expect(tagSlug(name)).toBe(slug);
  });

  it("gives one slug to both Unicode forms of a Korean tag", () => {
    // macOS file names hold Hangul as separate jamo. The two look the same.
    const composed = "생각".normalize("NFC");
    const decomposed = "생각".normalize("NFD");

    expect(decomposed).not.toBe(composed);
    expect(tagSlug(decomposed)).toBe(composed);
  });

  it.each(["", "   ", "!!!", "--"])(
    "rejects %j, which leaves nothing to make a URL from",
    name => {
      expect(() => tagSlug(name)).toThrow(/letters or digits/);
    }
  );
});

describe("getUniqueTags", () => {
  it("counts the posts of each tag and lists the tags by slug", () => {
    const posts = [
      p("one", "2024-01-03", ["go", "c++"]),
      p("two", "2024-01-02", ["c++", "c"]),
      p("three", "2024-01-01", ["c++"]),
    ];

    expect(getUniqueTags(posts)).toEqual([
      { slug: "c", name: "c", count: 1 },
      { slug: "cpp", name: "c++", count: 3 },
      { slug: "go", name: "go", count: 1 },
    ]);
  });

  it("counts a post once when it lists a tag twice", () => {
    const posts = [p("one", "2024-01-01", ["go", "go", "Go"])];

    expect(getUniqueTags(posts)).toEqual([
      { slug: "go", name: "go", count: 1 },
    ]);
  });

  it("joins two spellings of one slug under the first spelling it meets", () => {
    const posts = [
      p("newer", "2024-01-02", ["Web Development"]),
      p("older", "2024-01-01", ["web-development"]),
    ];

    expect(getUniqueTags(posts)).toEqual([
      { slug: "web-development", name: "Web Development", count: 2 },
    ]);
  });

  it("returns nothing for no posts", () => {
    expect(getUniqueTags([])).toEqual([]);
  });
});

describe("getPostsByTag", () => {
  const posts = [
    p("old-cpp", "2016-01-01", ["c++"]),
    p("c-only", "2020-01-01", ["c"]),
    p("new-cpp", "2024-01-01", ["c++", "c++11"]),
  ];

  it("returns the posts of a slug, newest first", () => {
    expect(ids(getPostsByTag(posts, "cpp"))).toEqual(["new-cpp", "old-cpp"]);
  });

  it("keeps C apart from C++", () => {
    expect(ids(getPostsByTag(posts, "c"))).toEqual(["c-only"]);
  });

  it("returns nothing for a slug no post has", () => {
    expect(getPostsByTag(posts, "rust")).toEqual([]);
  });

  it("leaves the given array as it was", () => {
    getPostsByTag(posts, "cpp");

    expect(ids(posts)).toEqual(["old-cpp", "c-only", "new-cpp"]);
  });
});

describe("groupTags", () => {
  const groups = [
    { name: "Languages", slugs: ["go", "c", "cpp"] },
    { name: "Empty", slugs: ["rust"] },
    { name: "Tools", slugs: ["vim", "go"] },
  ];

  it("follows the order of the groups and ends with the unlisted tags", () => {
    const grouped = groupTags(
      [tag("history"), tag("vim"), tag("cpp"), tag("pintos")],
      groups
    );

    expect(grouped.map(group => group.name)).toEqual([
      "Languages",
      "Tools",
      "Other",
    ]);
    expect(slugs(grouped[2].tags)).toEqual(["history", "pintos"]);
  });

  it("drops a group none of whose tags is in use", () => {
    const grouped = groupTags([tag("vim")], groups);

    expect(grouped).toEqual([{ name: "Tools", tags: [tag("vim")] }]);
  });

  it("has no Other group when every tag is listed", () => {
    const grouped = groupTags([tag("c")], groups);

    expect(grouped.map(group => group.name)).toEqual(["Languages"]);
  });

  it("orders a group by count, then by name", () => {
    const grouped = groupTags(
      [tag("go", 1), tag("cpp", 3, "c++"), tag("c", 1)],
      groups
    );

    expect(slugs(grouped[0].tags)).toEqual(["cpp", "c", "go"]);
  });

  it("puts a tag that two groups list into the first of them", () => {
    const grouped = groupTags([tag("go")], groups);

    expect(grouped).toEqual([{ name: "Languages", tags: [tag("go")] }]);
  });

  it("uses the site's own groups when none are given", () => {
    const grouped = groupTags([tag("no-such-tag"), tag("devops")]);

    expect(grouped.map(group => group.name)).toEqual([
      "Infra and DevOps",
      "Other",
    ]);
  });

  it("breaks a tie of count and name by slug", () => {
    const grouped = groupTags(
      [tag("b", 2, "Same"), tag("a", 2, "Same"), tag("c", 2, "Same")],
      []
    );

    expect(slugs(grouped[0].tags)).toEqual(["a", "b", "c"]);
  });

  it("leaves the given tags as they were", () => {
    const given = [tag("vim", 1), tag("go", 5)];

    groupTags(given, groups);

    expect(slugs(given)).toEqual(["vim", "go"]);
  });

  it("returns nothing for no tags", () => {
    expect(groupTags([], groups)).toEqual([]);
  });
});
