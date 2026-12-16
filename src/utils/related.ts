import { compareText } from "./compare";
import type { PostLike } from "./posts";
import { tagSlug } from "./tags";

/** How many related posts a page shows unless it asks for another number. */
const RELATED_LIMIT = 3;

/** The tags of a post as slugs, each once. */
function slugsOf(post: PostLike): Set<string> {
  return new Set(post.data.tags.map(tagSlug));
}

/**
 * The posts closest to `post`: the ones that share the most tags with it
 * first, then the newest, then by id. Posts that share no tag fill the places
 * that are left, so a page gets `limit` posts whenever that many others exist.
 */
export function getRelatedPosts<T extends PostLike>(
  post: T,
  all: readonly T[],
  limit = RELATED_LIMIT
): T[] {
  const own = slugsOf(post);
  const sharedWith = (other: T): number =>
    [...slugsOf(other)].filter(slug => own.has(slug)).length;

  return all
    .filter(other => other.id !== post.id)
    .map(other => ({ other, shared: sharedWith(other) }))
    .sort(
      (a, b) =>
        b.shared - a.shared ||
        b.other.data.pubDatetime.getTime() -
          a.other.data.pubDatetime.getTime() ||
        compareText(a.other.id, b.other.id)
    )
    .slice(0, Math.max(0, limit))
    .map(({ other }) => other);
}
