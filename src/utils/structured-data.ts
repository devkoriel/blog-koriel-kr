import { SITE } from "@/config";
import { SOCIALS } from "@/constants";
import { absoluteUrl } from "@/utils/url";

/** A JSON-LD document. */
export type JsonLd = Record<string, unknown>;

/** What the structured data of a post says about it. */
export interface PostFacts {
  title: string;
  description: string;
  /** The canonical URL of the post. */
  url: string;
  /** The absolute URL of its social card. */
  image: string;
  lang: string;
  published: Date;
  modified?: Date | null;
  tags: readonly string[];
}

/** The author of the blog, who also publishes it. */
const PERSON = {
  "@type": "Person",
  "@id": `${SITE.profile}#person`,
  name: SITE.author,
  url: SITE.profile,
  jobTitle: "DevOps Engineer",
  // The profiles elsewhere. The mail link names no page.
  sameAs: SOCIALS.map(({ href }) => href).filter(href =>
    href.startsWith("https://")
  ),
};

const BLOG = { "@type": "Blog", name: SITE.title, url: SITE.website };

/** A post as a BlogPosting, with the trail from the home page to it. */
export function postGraph(post: PostFacts): JsonLd {
  const { title, description, url, image, lang, published, modified, tags } =
    post;
  const trail = [
    ["Home", SITE.website],
    ["Posts", absoluteUrl("/posts")],
    [title, url],
  ];
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: title,
        description,
        datePublished: published.toISOString(),
        dateModified: (modified ?? published).toISOString(),
        inLanguage: lang,
        keywords: tags,
        image,
        url,
        mainEntityOfPage: { "@type": "WebPage", "@id": url },
        author: PERSON,
        publisher: PERSON,
        isPartOf: BLOG,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: trail.map(([name, item], index) => ({
          "@type": "ListItem",
          position: index + 1,
          name,
          item,
        })),
      },
    ],
  };
}

/** The site, with the search a results page can offer, and its author. */
export function homeGraph(): JsonLd {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: SITE.title,
        description: SITE.desc,
        url: SITE.website,
        inLanguage: ["en", "ko"],
        publisher: PERSON,
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${absoluteUrl("/search")}?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
      PERSON,
    ],
  };
}

/**
 * JSON-LD as the text of a script element. Every "<" is escaped, so no text
 * in the data can close the element.
 */
export function jsonLdText(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
