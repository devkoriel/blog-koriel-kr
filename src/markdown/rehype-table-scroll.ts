import type { Element, Root } from "hast";
import { toString } from "hast-util-to-string";
import { SKIP, visit } from "unist-util-visit";

/** The words in the head of a table, which name the box around it. */
function headOf(table: Element): string {
  const cells: string[] = [];
  visit(table, "element", node => {
    if (node.tagName === "th") cells.push(toString(node).trim());
  });
  return cells.filter(cell => cell !== "").join(", ");
}

/**
 * Puts every table in a box that scrolls sideways, so a table wider than
 * the column moves inside the box and not the page. The table itself stays
 * a table: one that is displayed as a block loses its rows and columns for
 * screen readers in Safari before 17. The box takes the keyboard, because a
 * scroller is not reachable without a pointer in every browser.
 */
export function rehypeTableScroll() {
  return (tree: Root): void => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "table" || !parent || index === undefined) return;

      const name = headOf(node);
      parent.children[index] = {
        type: "element",
        tagName: "div",
        properties: {
          className: ["table-scroll"],
          tabIndex: 0,
          ...(name && { role: "group", ariaLabel: name }),
        },
        children: [node],
      };
      return SKIP;
    });
  };
}
