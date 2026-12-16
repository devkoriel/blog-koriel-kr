import { readFileSync } from "node:fs";
import path from "node:path";
import type { Root } from "hast";
import { imageSize } from "image-size";
import { visit } from "unist-util-visit";

interface Options {
  /** The folder whose files the site serves from its root. */
  dir: string;
}

/** An address that starts at the root of this site, not at another host. */
const FROM_ROOT = /^\/(?!\/)/;

/** The file that an address from the root names: no query, no escapes. */
function fileOf(src: string, dir: string): string {
  const pathname = src.replace(/[?#].*$/, "");
  return path.join(dir, decodeURIComponent(pathname));
}

/**
 * Gives every image that the site serves from its root the width and the
 * height of its file, so the page keeps the room before the image is in.
 * The address may spell characters as escapes: "%40" finds the file with
 * "@" in its name. A file that is not there, or is not an image, stops the
 * build. An image of another site gets no size, and neither does one beside
 * its post, which Astro sizes itself.
 */
export function rehypeImageSize({ dir }: Options) {
  return (tree: Root): void => {
    visit(tree, "element", node => {
      const { src } = node.properties;
      if (node.tagName !== "img" || typeof src !== "string") return;
      if (!FROM_ROOT.test(src)) return;

      const file = fileOf(src, dir);
      try {
        const { width, height } = imageSize(readFileSync(file));
        node.properties.width = width;
        node.properties.height = height;
      } catch (cause) {
        const reason = cause instanceof Error ? cause.message : String(cause);
        throw new Error(
          `Cannot read the size of the image "${src}" from ${file}: ${reason}`,
          { cause }
        );
      }
    });
  };
}
