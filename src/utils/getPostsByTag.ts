import type { CollectionEntry } from "astro:content";
import postFilter from "./postFilter";
import { sortByPubDate } from "./posts";
import { slugifyAll } from "./slugify";

const getPostsByTag = (posts: CollectionEntry<"blog">[], tag: string) =>
  sortByPubDate(
    posts.filter(
      post => postFilter(post) && slugifyAll(post.data.tags).includes(tag)
    )
  );

export default getPostsByTag;
