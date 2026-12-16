import rss from "@astrojs/rss";
import { SITE } from "@/config";
import { getPublishedPosts } from "@/utils/collection";
import { feedHtml } from "@/utils/feed";
import { absoluteUrl, postPath, SITE_ORIGIN } from "@/utils/url";

const NAMESPACES = {
  atom: "http://www.w3.org/2005/Atom",
  dc: "http://purl.org/dc/elements/1.1/",
};

/** The language of most posts, and the address the feed is served at. */
const CHANNEL_DATA = [
  "<language>ko</language>",
  `<atom:link href="${absoluteUrl("/rss.xml")}" rel="self" type="application/rss+xml"/>`,
].join("");

/**
 * The guid an item has had since the feed began: the post's address with the
 * slash it used to end in. Feed readers tell items apart by it, so a new one
 * would show every post as unread again. The site no longer serves that
 * address, so the guid is not a permalink. It replaces the guid that
 * @astrojs/rss makes from the link, because custom data is applied after it.
 */
function guidOf(id: string): string {
  return `<guid isPermaLink="false">${absoluteUrl(postPath(id))}/</guid>`;
}

export async function GET() {
  const posts = await getPublishedPosts();
  const items = await Promise.all(
    posts.map(async ({ id, data, rendered }) => {
      if (!rendered?.html) {
        throw new Error(`The post ${id} has no rendered HTML for the feed.`);
      }
      return {
        link: absoluteUrl(postPath(id)),
        title: data.title,
        description: data.description,
        pubDate: data.pubDatetime,
        categories: data.tags,
        content: await feedHtml(rendered.html, SITE_ORIGIN),
        customData: `${guidOf(id)}<dc:creator>${SITE.author}</dc:creator>`,
      };
    })
  );

  return rss({
    title: SITE.title,
    description: SITE.desc,
    site: SITE.website,
    trailingSlash: false,
    xmlns: NAMESPACES,
    customData: CHANNEL_DATA,
    items,
  });
}
