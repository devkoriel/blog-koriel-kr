import {
  rehypeHeadingIds,
  type RehypePlugins,
  type RemarkPlugins,
  type ShikiConfig,
} from "@astrojs/markdown-remark";
import {
  transformerNotationDiff,
  transformerNotationHighlight,
  transformerNotationWordHighlight,
} from "@shikijs/transformers";
import type { Element } from "hast";
import { toString } from "hast-util-to-string";
import rehypeAutolinkHeadings, {
  type Options as AutolinkOptions,
} from "rehype-autolink-headings";
import rehypeExternalLinks from "rehype-external-links";
import { remarkAlert } from "remark-github-blockquote-alert";
// Relative imports, because astro.config.ts loads this file before the "@/"
// alias exists.
import {
  FOOTNOTES_HEADING_ID,
  rehypeEnglishLabels,
} from "./rehype-english-labels";
import { rehypeFigure } from "./rehype-figure";
import { rehypeImageSize } from "./rehype-image-size";
import { rehypeLazyImages } from "./rehype-lazy-images";
import { rehypeTableScroll } from "./rehype-table-scroll";
import { remarkReadingTime } from "./remark-reading-time";
import { transformerCodeFrame } from "./shiki-code-frame";
import { transformerReadableColors } from "./shiki-readable-colors";

export const remarkPlugins: RemarkPlugins = [
  remarkReadingTime,
  // "> [!NOTE]" and the four other kinds of GitHub alert become callouts.
  [remarkAlert, { tagName: "aside" }],
];

const LINKED_HEADINGS = new Set(["h2", "h3", "h4"]);

// The link sits beside its heading, in a wrapper around the two, so the
// name of the heading stays its own text.
const autolinkOptions: AutolinkOptions = {
  behavior: "after",
  test: ({ tagName, properties }: Element) =>
    LINKED_HEADINGS.has(tagName) && properties.id !== FOOTNOTES_HEADING_ID,
  group: {
    type: "element",
    tagName: "div",
    properties: { className: ["heading-wrap"] },
    children: [],
  },
  properties: heading => ({
    className: ["heading-anchor"],
    ariaLabel: `Link to this section: ${toString(heading)}`,
  }),
  content: {
    type: "element",
    tagName: "span",
    properties: { ariaHidden: "true" },
    children: [{ type: "text", value: "#" }],
  },
};

export const rehypePlugins: RehypePlugins = [
  // Astro adds ids after every plugin here has run, which is too late for
  // the links to them.
  rehypeHeadingIds,
  [rehypeAutolinkHeadings, autolinkOptions],
  rehypeFigure,
  rehypeTableScroll,
  [
    rehypeExternalLinks,
    { target: "_blank", rel: ["nofollow", "noopener", "noreferrer"] },
  ],
  [rehypeImageSize, { dir: "public" }],
  rehypeLazyImages,
  rehypeEnglishLabels,
];

// Both themes are written into every token as CSS variables, and the
// stylesheet picks one by the theme of the page.
export const shikiConfig: ShikiConfig = {
  themes: { light: "github-light-default", dark: "github-dark-default" },
  defaultColor: false,
  transformers: [
    transformerCodeFrame(),
    transformerReadableColors(),
    transformerNotationHighlight(),
    transformerNotationWordHighlight(),
    transformerNotationDiff({ matchAlgorithm: "v3" }),
  ],
};
