import { withoutTrailingSlash } from "./url";

/** The sections in the header, in the order they are shown. */
export const NAV_ITEMS = [
  { label: "Posts", href: "/posts" },
  { label: "Tags", href: "/tags" },
  { label: "Archive", href: "/archives" },
  { label: "About", href: "/about" },
] as const;

export type NavHref = (typeof NAV_ITEMS)[number]["href"];

/** The section a page belongs to: the page itself or one above it. */
export function currentSection(pathname: string): NavHref | undefined {
  const path = withoutTrailingSlash(pathname);
  return NAV_ITEMS.find(
    ({ href }) => path === href || path.startsWith(`${href}/`)
  )?.href;
}
