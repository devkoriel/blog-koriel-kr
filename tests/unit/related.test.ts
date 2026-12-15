import { describe, expect, it } from "vitest";
import type { PostLike } from "@/utils/posts";
import { getRelatedPosts } from "@/utils/related";

function tagged(id: string, pubIso: string, tags: string[]): PostLike {
  return {
    id,
    data: { title: id, pubDatetime: new Date(pubIso), tags },
  };
}

const ids = (posts: readonly PostLike[]): string[] =>
  posts.map(post => post.id);

describe("getRelatedPosts", () => {
  it("ranks the posts that share more tags first, then the newer ones", () => {
    const post = tagged("post", "2020-01-01", ["go", "docker", "aws"]);
    const all = [
      post,
      tagged("one-shared-new", "2026-01-01", ["go"]),
      tagged("two-shared-old", "2016-01-01", ["go", "docker", "vim"]),
      tagged("none-shared-newest", "2026-06-01", ["vim"]),
      tagged("three-shared-oldest", "2015-01-01", ["aws", "docker", "go"]),
      tagged("one-shared-old", "2017-01-01", ["aws"]),
    ];

    expect(ids(getRelatedPosts(post, all, 5))).toEqual([
      "three-shared-oldest",
      "two-shared-old",
      "one-shared-new",
      "one-shared-old",
      "none-shared-newest",
    ]);
  });

  it("fills up with the newest posts when nothing shares a tag", () => {
    const post = tagged("post", "2020-01-01", ["others"]);
    const all = [
      tagged("a", "2016-01-01", ["go"]),
      post,
      tagged("b", "2026-01-01", ["vim"]),
      tagged("c", "2018-01-01", ["aws"]),
      tagged("d", "2022-01-01", ["docker"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual(["b", "d", "c"]);
  });

  it("fills the places that shared tags leave with the newest posts", () => {
    const post = tagged("post", "2020-01-01", ["go"]);
    const all = [
      post,
      tagged("old-shared", "2015-01-01", ["go"]),
      tagged("new", "2026-01-01", ["vim"]),
      tagged("newer", "2026-02-01", ["aws"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual([
      "old-shared",
      "newer",
      "new",
    ]);
  });

  it("never includes the post itself", () => {
    const post = tagged("post", "2026-01-01", ["go"]);
    const all = [
      post,
      tagged("a", "2016-01-01", ["go"]),
      // The same post as another object, as a second query returns it.
      tagged("post", "2026-01-01", ["go"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual(["a"]);
  });

  it("counts two spellings of one tag as the same tag", () => {
    const post = tagged("post", "2020-01-01", ["C++", "GitHub Actions"]);
    const all = [
      post,
      tagged("newer-unrelated", "2026-01-01", ["c"]),
      tagged("same-tags", "2016-01-01", ["cpp", "github-actions"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual([
      "same-tags",
      "newer-unrelated",
    ]);
  });

  it("counts a tag once, however often a post lists it", () => {
    const post = tagged("post", "2020-01-01", ["go", "docker"]);
    const all = [
      post,
      tagged("go-thrice", "2016-01-01", ["go", "Go", "GO"]),
      tagged("both", "2015-01-01", ["go", "docker"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual(["both", "go-thrice"]);
  });

  it("orders posts with the same score and date by id", () => {
    const post = tagged("post", "2020-01-01", ["go"]);
    const all = [
      tagged("b", "2021-01-01", ["go"]),
      post,
      tagged("a", "2021-01-01", ["go"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual(["a", "b"]);
  });

  it.each([
    [0, []],
    [1, ["d"]],
    [2, ["d", "c"]],
    [9, ["d", "c", "b", "a"]],
    [-1, []],
  ])("returns at most %i posts when that is the limit", (limit, expected) => {
    const post = tagged("post", "2024-01-01", ["go"]);
    const all = [
      tagged("a", "2020-01-01", ["go"]),
      tagged("b", "2021-01-01", ["go"]),
      post,
      tagged("c", "2022-01-01", ["go"]),
      tagged("d", "2023-01-01", ["go"]),
    ];

    expect(ids(getRelatedPosts(post, all, limit))).toEqual(expected);
  });

  it("returns three posts unless told otherwise", () => {
    const post = tagged("post", "2024-01-01", ["go"]);
    const all = [
      post,
      tagged("a", "2020-01-01", ["go"]),
      tagged("b", "2021-01-01", ["go"]),
      tagged("c", "2022-01-01", ["go"]),
      tagged("d", "2023-01-01", ["go"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual(["d", "c", "b"]);
  });

  // A post dated in the future has a page, and no list holds it yet.
  it("finds related posts for a post that the list does not hold", () => {
    const post = tagged("post", "2030-01-01", ["go"]);
    const all = [
      tagged("a", "2020-01-01", ["vim"]),
      tagged("b", "2021-01-01", ["go"]),
    ];

    expect(ids(getRelatedPosts(post, all))).toEqual(["b", "a"]);
  });

  it("gives no posts when there is no other post", () => {
    const post = tagged("post", "2024-01-01", ["go"]);

    expect(getRelatedPosts(post, [post])).toEqual([]);
    expect(getRelatedPosts(post, [])).toEqual([]);
  });

  it("leaves the input as it was", () => {
    const post = tagged("post", "2024-01-01", ["go"]);
    const all = [
      tagged("old", "2016-01-01", ["vim"]),
      post,
      tagged("new", "2026-01-01", ["go"]),
    ];

    getRelatedPosts(post, all);

    expect(ids(all)).toEqual(["old", "post", "new"]);
  });
});
