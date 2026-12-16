import { HTMLElement, TextNode } from "node-html-parser";

/** Elements whose text is code, or is never shown as text. */
const NOT_PROSE = new Set(["pre", "code", "script", "style"]);

// A backslash before ASCII punctuation: what Markdown reads as an escape.
const BACKSLASH_ESCAPE = /\\[!-/:-@[-`{-~]/g;

/** The elements directly inside another, without the text between them. */
export function elementsIn(parent: HTMLElement): HTMLElement[] {
  return parent.childNodes.filter(node => node instanceof HTMLElement);
}

/**
 * The tag of an element in lower case. The root of a parsed page is a node
 * without a tag, so it has none.
 */
export function tagOf(
  element: HTMLElement | null | undefined
): string | undefined {
  return element?.rawTagName?.toLowerCase();
}

/** The pieces of text a reader sees under an element, with code left out. */
export function proseOf(root: HTMLElement): string[] {
  return root.childNodes.flatMap(node => {
    if (node instanceof TextNode) return [node.text];
    if (!(node instanceof HTMLElement)) return [];
    return NOT_PROSE.has(node.rawTagName.toLowerCase()) ? [] : proseOf(node);
  });
}

/** The Markdown escapes, such as `\_`, that a piece of text still shows. */
export function backslashEscapesIn(text: string): string[] {
  return text.match(BACKSLASH_ESCAPE) ?? [];
}

function percentDecoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    // A "%" that encodes nothing: a browser looks for the text as it stands.
    return text;
  }
}

/** Whether a browser finds something to scroll to for a fragment. */
function resolves(fragment: string, targets: ReadonlySet<string>): boolean {
  if (fragment === "" || targets.has(fragment)) return true;
  const decoded = percentDecoded(fragment);
  return targets.has(decoded) || decoded.toLowerCase() === "top";
}

/**
 * The `#fragment` links of a page that lead nowhere on it: no element has the
 * id and no anchor has the name. `#` and `#top` mean the top of the page.
 */
export function danglingFragments(page: HTMLElement): string[] {
  const targets = new Set(
    [
      ...page.querySelectorAll("[id]").map(el => el.getAttribute("id")),
      ...page.querySelectorAll("a[name]").map(el => el.getAttribute("name")),
    ].filter(target => target !== undefined)
  );

  return page
    .querySelectorAll("a[href]")
    .map(anchor => anchor.getAttribute("href") ?? "")
    .filter(href => href.startsWith("#") && !resolves(href.slice(1), targets));
}
