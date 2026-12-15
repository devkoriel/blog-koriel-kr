import type { ShikiConfig } from "@astrojs/markdown-remark";
import type { Element, ElementContent, Properties } from "hast";

type ShikiTransformer = NonNullable<ShikiConfig["transformers"]>[number];

/** Languages whose name tells a reader nothing about the block. */
const PLAIN_TEXT = new Set(["plain", "plaintext", "text", "txt"]);

// file="a b.ts", file='a b.ts' or file=a.ts, as a word of its own.
const FILE_NOTE = /(?:^|\s)file=(?:"([^"]*)"|'([^']*)'|(\S+))/;

/** The file name in the note that follows the language of a fence, if any. */
export function fileNameOf(note: string): string | undefined {
  const match = FILE_NOTE.exec(note);
  return (match?.[1] ?? match?.[2] ?? match?.[3]) || undefined;
}

function element(
  tagName: string,
  properties: Properties,
  children: ElementContent[]
): Element {
  return { type: "element", tagName, properties, children };
}

function label(className: string, value: string): Element {
  return element("span", { className: [className] }, [{ type: "text", value }]);
}

/**
 * Puts a highlighted block in a frame with a head row above the code: the
 * file name, when the fence gives one as file="…", then the language, then a
 * copy button. The button is hidden until a script shows it. The head keeps a
 * fixed height in the stylesheet, so nothing moves when it does.
 */
export function transformerCodeFrame(): ShikiTransformer {
  return {
    name: "code-frame",
    root(root) {
      const pre = root.children.find(
        (node): node is Element =>
          node.type === "element" && node.tagName === "pre"
      );
      if (!pre) return;

      const { lang, meta } = this.options;
      const note: unknown = meta?.__raw;
      const file = typeof note === "string" ? fileNameOf(note) : undefined;

      const head = element(
        "div",
        // The labels are English on a page in any language, and they are not
        // the words of the post.
        { className: ["code-head"], lang: "en", dataPagefindIgnore: true },
        [
          ...(file === undefined ? [] : [label("code-file", file)]),
          ...(PLAIN_TEXT.has(lang) ? [] : [label("code-lang", lang)]),
          element(
            "button",
            { type: "button", className: ["code-copy"], hidden: true },
            [{ type: "text", value: "Copy" }]
          ),
        ]
      );

      return {
        ...root,
        children: [element("div", { className: ["code-frame"] }, [head, pre])],
      };
    },
  };
}
