import type { Element, Root } from "hast";
import { visit } from "unist-util-visit";

/** The id that the renderer gives the hidden heading above the footnotes. */
export const FOOTNOTES_HEADING_ID = "footnote-label";

const CALLOUT_TITLE_CLASS = "markdown-alert-title";

function classesOf({ properties }: Element): string[] {
  // The types promise a list, but a plugin may hand over the attribute as it
  // is written in HTML.
  const className: unknown = properties.className;
  if (Array.isArray(className)) return className.map(String);
  return typeof className === "string" ? className.split(/\s+/) : [];
}

/**
 * Whether the words of an element come from the pipeline and not from the
 * post: the heading above the footnotes, the name of a link back from a
 * footnote, and the title of a callout.
 */
function isPipelineLabel(element: Element): boolean {
  const { properties } = element;
  return (
    properties.id === FOOTNOTES_HEADING_ID ||
    properties.dataFootnoteBackref !== undefined ||
    classesOf(element).includes(CALLOUT_TITLE_CLASS)
  );
}

/**
 * Marks the labels that the pipeline writes as English. They are English in
 * a post in any language, and a screen reader picks its voice by language.
 */
export function rehypeEnglishLabels() {
  return (tree: Root): void => {
    visit(tree, "element", node => {
      if (isPipelineLabel(node)) node.properties.lang = "en";
    });
  };
}
