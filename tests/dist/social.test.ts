import { describe, expect, it } from "vitest";
import { loadPublishedPosts } from "../content/scan";
import { PNG_SIGNATURE, pngHeader } from "../png";
import {
  existsInDist,
  listDistFiles,
  listPages,
  loadPage,
  ORIGIN,
  readDist,
  readDistBytes,
} from "./site";

/** The card of every page that is not a post. */
const SITE_CARD = "/og.png";
/** The size of every card. */
const CARD_SIZE = { width: 1200, height: 630 };
/** The files in dist that are served as text. */
const TEXT_FILE = /\.(html|svg|js|css|xml|txt|json|webmanifest)$/;
/**
 * Cloudflare reads these and never serves them. The address of the old
 * card is a redirect source there, so that cached cards keep resolving.
 */
const CLOUDFLARE_FILES = new Set(["_redirects", "_headers"]);
/** The theme the site was built from, and the name the site had before. */
const OLD_NAMES = /astropaper|koriel['’]s blog/i;

const posts = loadPublishedPosts();
const postPaths = new Set(posts.map(post => `/posts/${post.id}`));
/** The posts that name no card of their own get one made at build time. */
const postsWithMadeCards = posts.filter(post => !post.frontmatter.ogImage);

function ogImage(pagePath: string): string | undefined {
  return loadPage(pagePath)
    .querySelector('meta[property="og:image"]')
    ?.getAttribute("content");
}

describe("social cards", () => {
  it("non-post pages use /og.png", () => {
    const wrong = listPages()
      .filter(page => !postPaths.has(page.path))
      .map(page => ({ page: page.path, image: ogImage(page.path) }))
      .filter(({ image }) => image !== `${ORIGIN}${SITE_CARD}`);
    expect(wrong).toEqual([]);
  });

  it("posts without ogImage point at a generated card that exists", () => {
    expect(postsWithMadeCards.length).toBeGreaterThan(0);
    const wrong = postsWithMadeCards
      .map(post => {
        const card = `/posts/${post.id}/index.png`;
        const image = ogImage(`/posts/${post.id}`);
        return { post: post.id, image, built: existsInDist(card), card };
      })
      .filter(
        ({ image, built, card }) => image !== `${ORIGIN}${card}` || !built
      );
    expect(wrong).toEqual([]);
  });

  it("every card is a 1200x630 PNG", () => {
    const cards = [
      SITE_CARD,
      ...postsWithMadeCards.map(post => `/posts/${post.id}/index.png`),
    ];
    for (const card of cards) {
      expect(pngHeader(readDistBytes(card.slice(1))), card).toEqual({
        signature: PNG_SIGNATURE,
        ...CARD_SIZE,
      });
    }
  });
});

describe("branding", () => {
  it("no AstroPaper or old site name ships", () => {
    const served = listDistFiles().filter(file => !CLOUDFLARE_FILES.has(file));
    const named = served.filter(file => OLD_NAMES.test(file));
    const mentioning = served
      .filter(file => TEXT_FILE.test(file))
      .filter(file => OLD_NAMES.test(readDist(file)));
    expect({ named, mentioning }).toEqual({ named: [], mentioning: [] });
  });
});
