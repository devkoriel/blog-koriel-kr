import type { Element, Properties, Root } from "hast";
import rehypeParse from "rehype-parse";
import rehypeStringify from "rehype-stringify";
import { unified } from "unified";
import { SKIP, visit } from "unist-util-visit";

/** The attributes that hold one address, by their names in hast. */
const ADDRESS_PROPERTIES = ["href", "src", "poster"] as const;

/**
 * An address from the root at the start of a candidate of a srcset. The
 * rest of the text stays as written, so a comma inside an absolute address
 * is kept.
 */
const SRCSET_ROOT_ADDRESS = /(^|,)(\s*)(\/(?!\/)[^\s,]*)/g;

/**
 * The controls a post page adds, by element and class. They work only on
 * the page, so a feed leaves them out.
 */
const PAGE_CONTROLS: Readonly<Record<string, string>> = {
  a: "heading-anchor",
  button: "code-copy",
};

/** An address from the root of the site, and not one like `//host/path`. */
function isRootRelative(address: string): boolean {
  return address.startsWith("/") && !address.startsWith("//");
}

function absolute(address: string, origin: string): string {
  return isRootRelative(address) ? new URL(address, origin).href : address;
}

function absoluteSrcset(srcset: string, origin: string): string {
  return srcset.replace(
    SRCSET_ROOT_ADDRESS,
    (_match, comma: string, space: string, address: string) =>
      `${comma}${space}${new URL(address, origin).href}`
  );
}

function isPageControl({ tagName, properties }: Element): boolean {
  const control = PAGE_CONTROLS[tagName];
  const className = properties.className;
  return (
    control !== undefined &&
    Array.isArray(className) &&
    className.includes(control)
  );
}

function withAbsoluteAddresses(
  properties: Properties,
  origin: string
): Properties {
  const addresses = ADDRESS_PROPERTIES.flatMap(name => {
    const value = properties[name];
    return typeof value === "string" ? [[name, absolute(value, origin)]] : [];
  });
  // The parser keeps a srcset as written. A plugin may hand over a list.
  const { srcSet } = properties;
  const srcset = Array.isArray(srcSet) ? srcSet.join(", ") : srcSet;
  return {
    ...properties,
    ...Object.fromEntries(addresses),
    ...(typeof srcset === "string" && {
      srcSet: absoluteSrcset(srcset, origin),
    }),
  };
}

function rehypeFeed({ origin }: { origin: string }) {
  return (tree: Root): void => {
    visit(tree, "element", (node, index, parent) => {
      if (parent && index !== undefined && isPageControl(node)) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
      node.properties = withAbsoluteAddresses(node.properties, origin);
      return undefined;
    });
  };
}

/**
 * The HTML of a post as a feed carries it. A feed reader does not know the
 * site, so every address from its root is made absolute against `origin`.
 * The heading anchors and copy buttons are left out.
 */
export async function feedHtml(html: string, origin: string): Promise<string> {
  const file = await unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeFeed, { origin })
    .use(rehypeStringify)
    .process(html);
  return String(file);
}
