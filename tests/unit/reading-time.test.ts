import { describe, expect, it } from "vitest";
import {
  readingMinutesOf,
  remarkReadingTime,
} from "@/markdown/remark-reading-time";
import { readingMinutes } from "@/utils/reading-time";

describe("readingMinutes", () => {
  it.each([
    ["no text", "", 1],
    ["500 Hangul syllables", "가".repeat(500), 1],
    ["501 Hangul syllables", "가".repeat(501), 2],
    ["230 words", "word ".repeat(230), 1],
    ["231 words", "word ".repeat(231), 2],
    [
      "1000 syllables and 230 words",
      "가".repeat(1000) + " word".repeat(230),
      3,
    ],
    ["a short mixed sentence", "Docker를 써서 k8s에 배포", 1],
  ])("%s", (_case, text, minutes) => {
    expect(readingMinutes(text)).toBe(minutes);
  });

  it("counts words that only Hangul separates as separate words", () => {
    // 230 words take a minute, and 230 syllables nearly half of another.
    expect(readingMinutes("word가".repeat(230))).toBe(2);
  });
});

describe("remarkReadingTime", () => {
  it("writes the minutes for the whole document, code included", () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [{ type: "text", value: "가".repeat(400) }],
        },
        { type: "code", lang: "text", value: "가".repeat(200) },
      ],
    };
    const frontmatter: Record<string, unknown> = {};

    remarkReadingTime()(tree, { data: { astro: { frontmatter } } });

    // 400 syllables alone would be 1 minute.
    expect(frontmatter.readingMinutes).toBe(2);
  });

  it("fails loudly outside Astro's Markdown pipeline", () => {
    const tree = { type: "root", children: [] };

    expect(() => remarkReadingTime()(tree, { data: {} })).toThrow(
      /frontmatter/
    );
  });
});

describe("readingMinutesOf", () => {
  it("reads back what remarkReadingTime wrote", () => {
    const tree = {
      type: "root",
      children: [
        {
          type: "paragraph",
          children: [{ type: "text", value: "가".repeat(1200) }],
        },
      ],
    };
    const frontmatter: Record<string, unknown> = {};
    remarkReadingTime()(tree, { data: { astro: { frontmatter } } });

    expect(readingMinutesOf(frontmatter)).toBe(3);
  });

  // Astro reuses a cached render when only a plugin changed. A post rendered
  // by the old plugin has the old field, and the page would show no number.
  it.each([
    ["a render cached from the old plugin", { readingTime: "3 min read" }],
    ["no field at all", {}],
    ["a number as text", { readingMinutes: "3" }],
    ["not a number", { readingMinutes: Number.NaN }],
    ["less than a minute", { readingMinutes: 0 }],
    ["part of a minute", { readingMinutes: 2.5 }],
  ])("rejects %s", (_case, frontmatter) => {
    expect(() => readingMinutesOf(frontmatter)).toThrow(/--force/);
  });
});
