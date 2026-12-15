// A relative import, because astro.config.ts loads this file before the
// "@/" alias exists.
import { SITE } from "../config";

/** The production origin, without a trailing slash. */
export const SITE_ORIGIN = new URL(SITE.website).origin;

/** `path` without trailing slashes. The root stays "/". */
export function withoutTrailingSlash(path: string): string {
  const trimmed = path.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** The canonical absolute URL of a path on this site. */
export function absoluteUrl(path: string): string {
  return `${SITE_ORIGIN}${withoutTrailingSlash(path)}`;
}

export function postPath(id: string): string {
  return `/posts/${id}`;
}

/** A list page. Page 1 is the base path, later pages are `<base>/<n>`. */
export function pagePath(basePath: string, page: number): string {
  return page > 1 ? `${basePath}/${page}` : basePath;
}

export function tagPath(slug: string, page = 1): string {
  return pagePath(`/tags/${slug}`, page);
}
