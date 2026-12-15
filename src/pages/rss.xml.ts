import rss from "@astrojs/rss";
import { getPublishedPosts } from "@/utils/collection";
import { absoluteUrl, postPath } from "@/utils/url";
import { SITE } from "@/config";

export async function GET() {
  const sortedPosts = await getPublishedPosts();
  return rss({
    title: SITE.title,
    description: SITE.desc,
    site: SITE.website,
    trailingSlash: false,
    xmlns: {
      atom: "http://www.w3.org/2005/Atom",
    },
    items: sortedPosts.map(({ data, id }) => ({
      link: absoluteUrl(postPath(id)),
      title: data.title,
      description: data.description,
      pubDate: data.pubDatetime,
      author: `${SITE.author}`,
      categories: data.tags,
    })),
  });
}
