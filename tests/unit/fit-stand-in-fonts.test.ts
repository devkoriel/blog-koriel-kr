import { describe, expect, it } from "vitest";
import {
  faceCss,
  groupsOf,
  leastSquares,
  piecesOf,
  unicodeRange,
} from "../../scripts/fit-stand-in-fonts.mjs";

/** A character that the web font draws so many times as wide as the local font. */
const measured = (char: string, ratio: number, count = 1) => ({
  char,
  count,
  web: ratio,
  local: 1,
});

describe("unicodeRange", () => {
  it("lists the characters in order, with runs of them folded", () => {
    expect(unicodeRange(["c", "a", " ", "b", "e"])).toBe("U+20, U+61-63, U+65");
  });

  it("names a character once, however often it is given", () => {
    expect(unicodeRange(["t", "t", "\u2191", "t"])).toBe("U+74, U+2191");
  });
});

describe("piecesOf", () => {
  it("cuts a text at its spaces into pieces of at most the length", () => {
    expect(piecesOf("aa bb cc dd", 5)).toEqual(["aa bb", "cc dd"]);
  });

  it("keeps a word whole that is longer than the length", () => {
    expect(piecesOf("a bbbbbbbb c", 3)).toEqual(["a", "bbbbbbbb", "c"]);
  });

  it("has no piece for a text without words", () => {
    expect(piecesOf("", 10)).toEqual([]);
  });
});

describe("groupsOf", () => {
  it("puts the characters together that are as much wider or narrower", () => {
    const items = [
      measured("t", 1.41),
      measured("a", 1.0),
      measured(".", 0.72),
      measured("e", 1.01),
      measured(",", 0.7),
    ];

    expect(groupsOf(items, 3)).toEqual([[",", "."], ["a", "e"], ["t"]]);
  });

  it("gives up the fit of a rare character before that of a common one", () => {
    // b lies just as far from a as from c. Only how often each is set
    // says where the cut costs least.
    const items = [
      measured("a", 0.8, 1),
      measured("b", 1.0, 100),
      measured("c", 1.2, 100),
    ];

    expect(groupsOf(items, 2)).toEqual([["a", "b"], ["c"]]);
  });

  it("makes no more groups than there are characters", () => {
    expect(groupsOf([measured("a", 1), measured("b", 2)], 6)).toEqual([
      ["a"],
      ["b"],
    ]);
  });
});

describe("leastSquares", () => {
  it("finds the sizes that the lines were made with", () => {
    const rows = [
      { parts: [1, 0], target: 2, weight: 1 },
      { parts: [0, 1], target: 3, weight: 1 },
      { parts: [1, 1], target: 5, weight: 1 },
    ];

    const sizes = leastSquares(rows, 2);

    expect(sizes[0]).toBeCloseTo(2, 9);
    expect(sizes[1]).toBeCloseTo(3, 9);
  });

  it("leans to the lines that count more", () => {
    const rows = [
      { parts: [1], target: 1, weight: 3 },
      { parts: [1], target: 2, weight: 1 },
    ];

    expect(leastSquares(rows, 1)[0]).toBeCloseTo(1.25, 9);
  });

  it("stops when a group draws nothing in any line", () => {
    const rows = [
      { parts: [1, 0], target: 1, weight: 1 },
      { parts: [2, 0], target: 2, weight: 1 },
    ];

    expect(() => leastSquares(rows, 2)).toThrow(/has no size/);
  });
});

describe("faceCss", () => {
  const face = {
    family: "Geist Fallback",
    src: 'local("Arial")',
    weightRange: "1 549",
    range: "U+2C, U+2E",
    // Written as 73.5%. The ascent over the size as fitted would be 136.6%.
    size: 0.73549,
    metrics: { ascent: 1.005, descent: 0.295 },
  };

  it("writes the size to a tenth of a percent", () => {
    expect(faceCss(face)).toContain("size-adjust: 73.5%;");
  });

  it("divides the ascent and the descent by the size it wrote, so the line keeps its height", () => {
    const css = faceCss(face);

    // 100.5 / 0.735 and 29.5 / 0.735.
    expect(css).toContain("ascent-override: 136.7%;");
    expect(css).toContain("descent-override: 40.1%;");
    expect(css).toContain("line-gap-override: 0%;");
  });

  it("names the family, the local font, the weights and the characters", () => {
    expect(faceCss(face).split("\n").slice(0, 5)).toEqual([
      "@font-face {",
      '  font-family: "Geist Fallback";',
      '  src: local("Arial");',
      "  font-weight: 1 549;",
      "  unicode-range: U+2C, U+2E;",
    ]);
  });
});
