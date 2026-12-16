import { render, type CollectionEntry } from "astro:content";
import { readingMinutesOf } from "@/markdown/remark-reading-time";

/** A post with the minutes it takes to read, as a list row shows it. */
export interface TimedPost {
  post: CollectionEntry<"blog">;
  minutes: number;
}

/**
 * The reading time of a post in minutes, as the Markdown pipeline stored it
 * when it rendered the post.
 */
export async function postReadingMinutes(
  post: CollectionEntry<"blog">
): Promise<number> {
  const { remarkPluginFrontmatter } = await render(post);
  return readingMinutesOf(remarkPluginFrontmatter);
}

/** The given posts, in their order, each with its reading time. */
export function withReadingMinutes(
  posts: readonly CollectionEntry<"blog">[]
): Promise<TimedPost[]> {
  return Promise.all(
    posts.map(async post => ({
      post,
      minutes: await postReadingMinutes(post),
    }))
  );
}
