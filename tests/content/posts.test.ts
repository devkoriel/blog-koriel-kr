import { describe, expect, it } from "vitest";
import { loadPosts } from "./scan";

// Ghost stamped every post it held with a new modified date on these two
// days. Those dates say nothing about when a post last changed.
const GHOST_BULK_SAVE_DAYS = ["2018-08-22", "2023-03-18"];

describe("post frontmatter", () => {
  it("has no modified date left over from a Ghost bulk save", () => {
    const posts = loadPosts();

    const stamped = posts
      .filter(({ frontmatter }) =>
        GHOST_BULK_SAVE_DAYS.includes(
          String(frontmatter.modDatetime).slice(0, 10)
        )
      )
      .map(post => post.id);

    expect(posts.length).toBeGreaterThan(0);
    expect(stamped).toEqual([]);
  });
});
