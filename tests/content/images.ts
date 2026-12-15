import { publicPathOf } from "./frontmatter";
import { scanBody, type SourcePost } from "./scan";

/** Where the images of posts are served from, as a path from the site's root. */
export const BLOG_IMAGES = "/images/blog/";

// Files in public/ are served as they are, so an image has to be small before
// it is committed. The post column is 720 px wide, and a social card is 1200.
const MAX_BODY_WIDTH = 720;
const MAX_CARD_WIDTH = 1200;

/** How the posts use one file under `public/images/blog`. */
export interface ImageUse {
  /** Whether a post shows it in its body. If none does, it is only a card. */
  inBody: boolean;
}

/** What is known about an image file that the posts use. */
export interface ImageFacts extends ImageUse {
  /** The name of the file, with its extension. */
  file: string;
  /** The format of its bytes, as `image-size` names it. */
  type: string | undefined;
  width: number;
}

/** The path of an image inside `public/images/blog`, if it lives there. */
function blogImage(src: string, origin: string): string | undefined {
  const path = publicPathOf(src, origin);
  return path?.startsWith(BLOG_IMAGES)
    ? path.slice(BLOG_IMAGES.length)
    : undefined;
}

/**
 * The files under `public/images/blog` that the posts use, each by its path
 * inside that folder: shown in a body, or named as `ogImage`.
 */
export function imageUses(
  posts: readonly SourcePost[],
  origin: string
): Map<string, ImageUse> {
  const uses = new Map<string, ImageUse>();

  for (const post of posts) {
    for (const image of scanBody(post.body).images) {
      const file = blogImage(image.src, origin);
      if (file !== undefined) uses.set(file, { inBody: true });
    }

    const { ogImage } = post.frontmatter;
    const card =
      typeof ogImage === "string" ? blogImage(ogImage, origin) : undefined;
    if (card !== undefined && !uses.has(card)) {
      uses.set(card, { inBody: false });
    }
  }

  return uses;
}

/** Why an image should not ship as it is. One that may gives an empty list. */
export function imageProblems({
  file,
  type,
  width,
  inBody,
}: ImageFacts): string[] {
  const limit = inBody ? MAX_BODY_WIDTH : MAX_CARD_WIDTH;
  const problems: string[] = [];

  if (type !== "webp") {
    problems.push(`${type ?? "unknown format"}, not WebP`);
  } else if (!/\.webp$/i.test(file)) {
    problems.push("WebP under another extension");
  }
  if (width > limit) problems.push(`${width} px wide, over ${limit}`);

  return problems;
}
