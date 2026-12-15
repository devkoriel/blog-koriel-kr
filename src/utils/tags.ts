import { TAG_GROUPS, type TagGroup } from "../data/tag-groups";
import { compareText } from "./compare";
import { sortByPubDate, type PostLike } from "./posts";

/** A tag as the site shows it. */
export interface TagInfo {
  /** The tag in a URL: `/tags/<slug>`. */
  slug: string;
  /** The tag as the posts spell it. */
  name: string;
  /** How many posts have it. */
  count: number;
}

/** A section of the tags page with the tags that fall into it. */
export interface GroupedTags {
  name: string;
  tags: TagInfo[];
}

/** The section for the tags that no group in `TAG_GROUPS` lists. */
export const OTHER_TAGS = "Other";

/** A Map in which the first entry given for a key stays, not the last. */
function firstWins<K, V>(entries: readonly (readonly [K, V])[]): Map<K, V> {
  return new Map([...entries].reverse());
}

/**
 * The slug of a tag: lower case, every `+` spelled `p`, and each run of
 * anything but letters and digits turned into one hyphen. So "c++" is `cpp`
 * and cannot share a page with "c".
 */
export function tagSlug(name: string): string {
  const slug = name
    // One slug for both Unicode forms of the same Hangul.
    .normalize("NFC")
    .toLowerCase()
    .replaceAll("+", "p")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

  if (slug === "") {
    throw new Error(
      `The tag ${JSON.stringify(name)} has no letters or digits to make a URL from.`
    );
  }
  return slug;
}

/**
 * Every tag of the given posts with the number of posts that have it, ordered
 * by slug. Two spellings with one slug are one tag, under the spelling of the
 * first post that has it.
 */
export function getUniqueTags(posts: readonly PostLike[]): TagInfo[] {
  const tags = new Map<string, TagInfo>();

  for (const post of posts) {
    // A post counts once for a tag, however often it lists it.
    const names = firstWins(
      post.data.tags.map(name => [tagSlug(name), name] as const)
    );
    for (const [slug, name] of names) {
      const known = tags.get(slug);
      tags.set(slug, {
        slug,
        name: known?.name ?? name,
        count: (known?.count ?? 0) + 1,
      });
    }
  }

  return [...tags.values()].sort((a, b) => compareText(a.slug, b.slug));
}

/** The posts that have the tag with this slug, newest first. */
export function getPostsByTag<T extends PostLike>(
  posts: readonly T[],
  slug: string
): T[] {
  return sortByPubDate(
    posts.filter(post => post.data.tags.some(name => tagSlug(name) === slug))
  );
}

/** The tags of one section: the most used first, then by name. */
function sortForGroup(tags: readonly TagInfo[]): TagInfo[] {
  return [...tags].sort(
    (a, b) =>
      b.count - a.count ||
      compareText(a.name, b.name) ||
      compareText(a.slug, b.slug)
  );
}

/**
 * Tags sorted into the sections of the tags page. The sections come in the
 * order of `groups`, then one for the tags that no group lists. A section
 * with no tags is left out, and a tag that two groups list goes to the first.
 */
export function groupTags(
  tags: readonly TagInfo[],
  groups: readonly TagGroup[] = TAG_GROUPS
): GroupedTags[] {
  const groupOf = firstWins(
    groups.flatMap(({ slugs }, index) =>
      slugs.map(slug => [slug, index] as const)
    )
  );
  const tagsOf = (index: number | undefined): TagInfo[] =>
    sortForGroup(tags.filter(tag => groupOf.get(tag.slug) === index));

  return [
    ...groups.map(({ name }, index) => ({ name, tags: tagsOf(index) })),
    { name: OTHER_TAGS, tags: tagsOf(undefined) },
  ].filter(group => group.tags.length > 0);
}
