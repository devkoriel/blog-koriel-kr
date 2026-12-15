import type AxeBuilder from "@axe-core/playwright";

export const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
];

type AxeResults = Awaited<ReturnType<AxeBuilder["analyze"]>>;
/** What axe found wrong, or could not decide, with one rule. */
export type AxeFinding = AxeResults["violations"][number];

/** A finding in one line, with the first elements it was found on. */
export function summarize({ id, help, nodes }: AxeFinding): string {
  const where = nodes
    .slice(0, 5)
    .map(node => `${node.target.join(" ")} (${node.any[0]?.message ?? ""})`);
  return `${id}: ${help}, ${nodes.length} time(s): ${where.join("; ")}`;
}
