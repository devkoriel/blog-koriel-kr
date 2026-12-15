import { getCollection, type CollectionEntry } from "astro:content";
import postFilter from "./postFilter";
import { sortByPubDate } from "./posts";

/**
 * Every post the site shows, newest first: no drafts and nothing dated in the
 * future. Lists, feeds and post navigation all start from this one list.
 */
export async function getPublishedPosts(): Promise<CollectionEntry<"blog">[]> {
  const posts = await getCollection("blog");
  return sortByPubDate(posts.filter(postFilter));
}
