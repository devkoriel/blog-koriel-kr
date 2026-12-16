import { compareText } from "./compare";
import { datePartsIn } from "./dates";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** How many featured posts a page shows unless it asks for another number. */
const FEATURED_LIMIT = 3;

/** The part of a blog entry that ordering and grouping read. */
export interface PostLike {
  id: string;
  data: {
    title: string;
    pubDatetime: Date;
    modDatetime?: Date | null;
    tags: string[];
    featured?: boolean;
  };
}

export interface YearGroup<T> {
  year: number;
  posts: T[];
}

export interface MonthGroup<T> {
  /** 1 to 12. */
  month: number;
  posts: T[];
}

/**
 * Posts by publish date, newest first. The modified date plays no part, so
 * editing an old post does not move it. Posts published at the same instant
 * are ordered by id.
 */
export function sortByPubDate<T extends PostLike>(posts: readonly T[]): T[] {
  return [...posts].sort(
    (a, b) =>
      b.data.pubDatetime.getTime() - a.data.pubDatetime.getTime() ||
      compareText(a.id, b.id)
  );
}

/**
 * The posts marked as featured, newest first, `limit` of them at most. A
 * list that leaves the featured posts out should leave out what this returns,
 * so a featured post past the limit still shows somewhere.
 */
export function getFeaturedPosts<T extends PostLike>(
  posts: readonly T[],
  limit = FEATURED_LIMIT
): T[] {
  return sortByPubDate(posts.filter(post => post.data.featured === true)).slice(
    0,
    Math.max(0, limit)
  );
}

/** The posts on either side of one post in a list. */
export interface AdjacentPosts<T> {
  /** The next post back in time. */
  older?: T;
  /** The next post forward in time. */
  newer?: T;
}

/**
 * The neighbours of the post with this id in a list that runs newest first.
 * A post that the list does not hold has none.
 */
export function getAdjacentPosts<T extends PostLike>(
  sorted: readonly T[],
  id: string
): AdjacentPosts<T> {
  const index = sorted.findIndex(post => post.id === id);
  if (index < 0) return {};

  const older = sorted[index + 1];
  const newer = sorted[index - 1];
  return { ...(older && { older }), ...(newer && { newer }) };
}

/**
 * True when a post changed at least a day after it was published. A fix made
 * within hours of publishing is not worth an "updated" label.
 */
export function isUpdated(pub: Date, mod?: Date | null): boolean {
  return mod != null && mod.getTime() - pub.getTime() >= DAY_IN_MS;
}

/** Groups by key, largest key first. Items keep their order inside a group. */
function groupByNumber<T>(
  items: readonly T[],
  keyOf: (item: T) => number
): [number, T[]][] {
  const groups = new Map<number, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups].sort(([a], [b]) => b - a);
}

/**
 * Posts by the year they were published in `timeZone`, newest year first.
 * Posts keep their input order inside a year.
 */
export function groupByYear<T extends PostLike>(
  posts: readonly T[],
  timeZone: string
): YearGroup<T>[] {
  return groupByNumber(
    posts,
    post => datePartsIn(post.data.pubDatetime, timeZone).year
  ).map(([year, group]) => ({ year, posts: group }));
}

/**
 * Posts by the month they were published in `timeZone`, latest month first.
 * Meant for the posts of one year: the year is not part of the key.
 */
export function groupByMonth<T extends PostLike>(
  posts: readonly T[],
  timeZone: string
): MonthGroup<T>[] {
  return groupByNumber(
    posts,
    post => datePartsIn(post.data.pubDatetime, timeZone).month
  ).map(([month, group]) => ({ month, posts: group }));
}
