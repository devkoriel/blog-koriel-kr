import type { Element, ElementContent, Root } from "hast";
import { SKIP, visit } from "unist-util-visit";

interface Captioned {
  /** The image, without its title. */
  image: Element;
  caption: string;
}

const isBlank = (node: ElementContent): boolean =>
  node.type === "text" && node.value.trim() === "";

/** The image that is all a paragraph holds, if it has a title to show. */
function captionedImage(paragraph: Element): Captioned | undefined {
  const content = paragraph.children.filter(child => !isBlank(child));
  if (content.length !== 1) return undefined;

  const [image] = content;
  if (image.type !== "element" || image.tagName !== "img") return undefined;

  const { title, ...properties } = image.properties;
  if (typeof title !== "string" || title.trim() === "") return undefined;
  return { image: { ...image, properties }, caption: title.trim() };
}

function figureOf({ image, caption }: Captioned): Element {
  return {
    type: "element",
    tagName: "figure",
    properties: {},
    children: [
      image,
      {
        type: "element",
        tagName: "figcaption",
        properties: {},
        children: [{ type: "text", value: caption }],
      },
    ],
  };
}

/**
 * Turns a paragraph that holds one image with a title, written as
 * `![alt](src "title")`, into a figure with the title as its caption. The
 * title leaves the image, so the caption is not read out a second time.
 */
export function rehypeFigure() {
  return (tree: Root): void => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "p" || !parent || index === undefined) return;

      const captioned = captionedImage(node);
      if (!captioned) return;

      parent.children[index] = figureOf(captioned);
      return SKIP;
    });
  };
}
