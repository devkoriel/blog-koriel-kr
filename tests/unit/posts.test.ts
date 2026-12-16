import { describe, expect, it } from "vitest";
import {
  getAdjacentPosts,
  getFeaturedPosts,
  groupByMonth,
  groupByYear,
  isUpdated,
  sortByPubDate,
  type PostLike,
} from "@/utils/posts";

const SEOUL = "Asia/Seoul";

const d = (iso: string): Date => new Date(iso);

function p(id: string, pubIso: string, modIso?: string): PostLike {
  return {
    id,
    data: {
      title: id,
      pubDatetime: d(pubIso),
      modDatetime: modIso ? d(modIso) : undefined,
      tags: [],
    },
  };
}

const ids = (posts: readonly PostLike[]): string[] =>
  posts.map(post => post.id);

/** A post with the `featured` flag set as given. */
function flagged(id: string, pubIso: string, featured: boolean): PostLike {
  const post = p(id, pubIso);
  return { ...post, data: { ...post.data, featured } };
}

describe("sortByPubDate", () => {
  it("puts the newest post first", () => {
    const posts = [
      p("a", "2018-01-01"),
      p("b", "2026-01-01"),
      p("c", "2016-01-01"),
    ];

    expect(ids(sortByPubDate(posts))).toEqual(["b", "a", "c"]);
  });

  it("orders posts published at the same instant by id", () => {
    const posts = [p("b", "2020-01-01"), p("a", "2020-01-01")];

    expect(ids(sortByPubDate(posts))).toEqual(["a", "b"]);
  });

  it("ignores the modified date", () => {
    const posts = [
      p("old-but-edited", "2016-01-01", "2026-06-01"),
      p("newer", "2025-01-01"),
    ];

    expect(ids(sortByPubDate(posts))).toEqual(["newer", "old-but-edited"]);
  });

  it("returns a new array and leaves the input as it was", () => {
    const posts = [p("a", "2018-01-01"), p("b", "2026-01-01")];

    const sorted = sortByPubDate(posts);

    expect(sorted).not.toBe(posts);
    expect(ids(posts)).toEqual(["a", "b"]);
  });
});

describe("isUpdated", () => {
  it.each([
    ["two weeks later", "2024-10-09T04:38:09Z", "2024-10-23T13:51:25Z", true],
    ["an hour later", "2023-03-09T16:45:41Z", "2023-03-09T17:48:27Z", false],
    [
      "exactly a day later",
      "2020-01-01T00:00:00Z",
      "2020-01-02T00:00:00Z",
      true,
    ],
    [
      "a second short of a day",
      "2020-01-01T00:00:00Z",
      "2020-01-01T23:59:59Z",
      false,
    ],
    [
      "before publishing",
      "2020-01-03T00:00:00Z",
      "2020-01-01T00:00:00Z",
      false,
    ],
  ])("a change %s gives %s", (_case, pub, mod, expected) => {
    expect(isUpdated(d(pub), d(mod))).toBe(expected);
  });

  it("is false for a post that was never modified", () => {
    expect(isUpdated(d("2020-01-01T00:00:00Z"), null)).toBe(false);
    expect(isUpdated(d("2020-01-01T00:00:00Z"))).toBe(false);
  });
});

describe("groupByYear", () => {
  it("takes the year from the time zone, not from UTC", () => {
    // 01:00 on New Year's Day in Seoul.
    const posts = [p("x", "2018-12-31T16:00:00Z")];

    expect(groupByYear(posts, SEOUL)[0].year).toBe(2019);
    expect(groupByYear(posts, "UTC")[0].year).toBe(2018);
  });

  it("lists years newest first and keeps the input order inside a year", () => {
    const posts = [
      p("a", "2018-03-01"),
      p("b", "2026-01-01"),
      p("c", "2018-01-01"),
      p("d", "2018-06-01"),
    ];

    const groups = groupByYear(posts, SEOUL);

    expect(groups.map(group => [group.year, ids(group.posts)])).toEqual([
      [2026, ["b"]],
      [2018, ["a", "c", "d"]],
    ]);
  });

  it("gives no groups for no posts", () => {
    expect(groupByYear([], SEOUL)).toEqual([]);
  });
});

describe("groupByMonth", () => {
  it("takes the month from the time zone, not from UTC", () => {
    // 05:42 on 1 October in Seoul.
    const posts = [p("x", "2016-09-30T20:42:00Z")];

    expect(groupByMonth(posts, SEOUL)[0].month).toBe(10);
    expect(groupByMonth(posts, "UTC")[0].month).toBe(9);
  });

  it("lists months newest first and keeps the input order inside a month", () => {
    const posts = [
      p("a", "2026-02-10"),
      p("b", "2026-11-05"),
      p("c", "2026-02-20"),
    ];

    const groups = groupByMonth(posts, SEOUL);

    expect(groups.map(group => [group.month, ids(group.posts)])).toEqual([
      [11, ["b"]],
      [2, ["a", "c"]],
    ]);
  });
});

describe("getAdjacentPosts", () => {
  // Newest first, as every list of the site is.
  const sorted = [
    p("newest", "2026-01-01"),
    p("middle", "2022-01-01"),
    p("oldest", "2016-01-01"),
  ];

  it("gives a post the one before it as newer and the one after it as older", () => {
    const { older, newer } = getAdjacentPosts(sorted, "middle");

    expect(older?.id).toBe("oldest");
    expect(newer?.id).toBe("newest");
  });

  it("gives the newest post only an older one", () => {
    expect(getAdjacentPosts(sorted, "newest")).toEqual({ older: sorted[1] });
  });

  it("gives the oldest post only a newer one", () => {
    expect(getAdjacentPosts(sorted, "oldest")).toEqual({ newer: sorted[1] });
  });

  it("gives the only post of a list no neighbours", () => {
    expect(getAdjacentPosts([sorted[0]], "newest")).toEqual({});
  });

  // A post dated in the future has a page, and no list holds it yet.
  it("gives a post that the list does not hold no neighbours", () => {
    expect(getAdjacentPosts(sorted, "not-listed")).toEqual({});
    expect(getAdjacentPosts([], "not-listed")).toEqual({});
  });
});

describe("getFeaturedPosts", () => {
  it("returns only the featured posts, newest first", () => {
    const posts = [
      p("plain-new", "2026-03-01"),
      flagged("old", "2016-01-01", true),
      flagged("new", "2026-01-01", true),
      p("plain-old", "2015-01-01"),
    ];

    expect(ids(getFeaturedPosts(posts))).toEqual(["new", "old"]);
  });

  it("does not count a post whose flag is false", () => {
    const posts = [
      flagged("off", "2026-01-01", false),
      flagged("on", "2020-01-01", true),
    ];

    expect(ids(getFeaturedPosts(posts))).toEqual(["on"]);
  });

  it("returns the three newest by default", () => {
    const posts = [
      flagged("a", "2020-01-01", true),
      flagged("b", "2021-01-01", true),
      flagged("c", "2022-01-01", true),
      flagged("d", "2023-01-01", true),
    ];

    expect(ids(getFeaturedPosts(posts))).toEqual(["d", "c", "b"]);
  });

  it.each([
    [0, []],
    [1, ["d"]],
    [2, ["d", "c"]],
    [9, ["d", "c", "b", "a"]],
  ])("returns at most %i when that is the limit", (limit, expected) => {
    const posts = [
      flagged("a", "2020-01-01", true),
      flagged("b", "2021-01-01", true),
      flagged("c", "2022-01-01", true),
      flagged("d", "2023-01-01", true),
    ];

    expect(ids(getFeaturedPosts(posts, limit))).toEqual(expected);
  });

  it("gives no posts when none is featured", () => {
    expect(getFeaturedPosts([p("a", "2020-01-01")])).toEqual([]);
    expect(getFeaturedPosts([])).toEqual([]);
  });

  it("leaves the input as it was", () => {
    const posts = [
      flagged("old", "2016-01-01", true),
      flagged("new", "2026-01-01", true),
    ];

    getFeaturedPosts(posts);

    expect(ids(posts)).toEqual(["old", "new"]);
  });
});
