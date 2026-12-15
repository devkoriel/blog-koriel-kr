import { describe, expect, it } from "vitest";
import { buildToc, type TocHeading } from "@/utils/toc";

const h = (depth: number, slug: string): TocHeading => ({
  depth,
  slug,
  text: `Heading ${slug}`,
});

/** A table as nested slugs: `["a", ["a-1", "a-2"]]` is a section with two parts. */
function shapeOf(headings: readonly TocHeading[]): [string, string[]][] {
  return buildToc(headings).map(section => [
    section.slug,
    section.children.map(child => child.slug),
  ]);
}

describe("buildToc", () => {
  it("lists the h2 headings, each with the h3 headings under it", () => {
    const headings = [
      h(2, "a"),
      h(3, "a-1"),
      h(3, "a-2"),
      h(2, "b"),
      h(2, "c"),
      h(3, "c-1"),
    ];

    expect(shapeOf(headings)).toEqual([
      ["a", ["a-1", "a-2"]],
      ["b", []],
      ["c", ["c-1"]],
    ]);
  });

  it("keeps the text and the slug of every heading", () => {
    const [first] = buildToc([
      { depth: 2, slug: "개요", text: "개요" },
      { depth: 3, slug: "stdfunction과-람다", text: "std::function과 람다" },
      { depth: 2, slug: "끝", text: "끝" },
    ]);

    expect(first).toEqual({
      slug: "개요",
      text: "개요",
      children: [{ slug: "stdfunction과-람다", text: "std::function과 람다" }],
    });
  });

  it("gives no table for fewer than three headings", () => {
    expect(buildToc([])).toEqual([]);
    expect(buildToc([h(2, "a"), h(2, "b")])).toEqual([]);
    expect(buildToc([h(2, "a"), h(3, "a-1")])).toEqual([]);
  });

  it("counts the h3 headings toward the three", () => {
    expect(shapeOf([h(2, "a"), h(3, "a-1"), h(3, "a-2")])).toEqual([
      ["a", ["a-1", "a-2"]],
    ]);
  });

  it("leaves out the heading above the footnotes, and does not count it", () => {
    const footnotes = { depth: 2, slug: "footnote-label", text: "Footnotes" };

    expect(shapeOf([h(2, "a"), h(2, "b"), h(2, "c"), footnotes])).toEqual([
      ["a", []],
      ["b", []],
      ["c", []],
    ]);
    expect(buildToc([h(2, "a"), h(2, "b"), footnotes])).toEqual([]);
  });

  it("leaves out h1 and the levels below h3, and does not count them", () => {
    const headings = [
      h(1, "title"),
      h(2, "a"),
      h(4, "a-deep"),
      h(3, "a-1"),
      h(5, "a-deeper"),
      h(2, "b"),
      h(6, "b-deepest"),
    ];

    expect(shapeOf(headings)).toEqual([
      ["a", ["a-1"]],
      ["b", []],
    ]);
    expect(buildToc([h(2, "a"), h(2, "b"), h(4, "b-deep")])).toEqual([]);
  });

  it("lists an h3 that comes before any h2 at the top level", () => {
    expect(shapeOf([h(3, "early"), h(2, "a"), h(3, "a-1")])).toEqual([
      ["early", []],
      ["a", ["a-1"]],
    ]);
  });
});
