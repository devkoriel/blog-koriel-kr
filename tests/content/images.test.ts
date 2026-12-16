import { describe, expect, it } from "vitest";
import { imageProblems, imageUses } from "./images";
import type { SourcePost } from "./scan";

const ORIGIN = "https://blog.koriel.kr";

function post(body: string, ogImage?: string): SourcePost {
  return {
    id: "a-post",
    frontmatter: ogImage === undefined ? {} : { ogImage },
    body,
    bodyLine: 9,
  };
}

describe("imageUses", () => {
  it("lists an image that a post shows in its body", () => {
    const uses = imageUses([post("![A note](/images/blog/note.webp)")], ORIGIN);

    expect([...uses]).toEqual([["note.webp", { inBody: true }]]);
  });

  it("lists an image that is only a social card", () => {
    const uses = imageUses(
      [post("Text.", "https://blog.koriel.kr/images/blog/card.webp")],
      ORIGIN
    );

    expect([...uses]).toEqual([["card.webp", { inBody: false }]]);
  });

  it("takes a root-relative social card too", () => {
    const uses = imageUses([post("Text.", "/images/blog/card.webp")], ORIGIN);

    expect([...uses]).toEqual([["card.webp", { inBody: false }]]);
  });

  it.each([
    ["the card comes first", ["card", "body"]],
    ["the body comes first", ["body", "card"]],
  ])("counts a card that a body shows as in a body, when %s", (_, order) => {
    const posts = {
      card: post("Text.", "/images/blog/both.webp"),
      body: post("![Both](/images/blog/both.webp)"),
    };

    const uses = imageUses(
      order.map(key => posts[key as keyof typeof posts]),
      ORIGIN
    );

    expect([...uses]).toEqual([["both.webp", { inBody: true }]]);
  });

  it("decodes the name of a file that the post percent-encodes", () => {
    const uses = imageUses(
      [post("![A review](/images/blog/review%402x.webp)")],
      ORIGIN
    );

    expect([...uses.keys()]).toEqual(["review@2x.webp"]);
  });

  it("keeps the folders of a file under images/blog", () => {
    const uses = imageUses(
      [post("![A chart](/images/blog/2026/chart.webp)")],
      ORIGIN
    );

    expect([...uses.keys()]).toEqual(["2026/chart.webp"]);
  });

  it.each([
    "![A logo](/images/logo.webp)",
    "![A photo](https://images.unsplash.com/images/blog/photo.webp)",
    "![An asset](../../assets/images/blog/asset.webp)",
  ])("leaves out an image from elsewhere: %s", body => {
    expect(imageUses([post(body)], ORIGIN).size).toBe(0);
  });

  it("leaves out a social card from another site", () => {
    const uses = imageUses(
      [post("Text.", "https://images.unsplash.com/images/blog/photo.webp")],
      ORIGIN
    );

    expect(uses.size).toBe(0);
  });
});

describe("imageProblems", () => {
  const webp = { file: "note.webp", type: "webp" };

  it("accepts a WebP as wide as the column in a body", () => {
    expect(imageProblems({ ...webp, width: 720, inBody: true })).toEqual([]);
  });

  it("reports an image wider than the column in a body", () => {
    expect(imageProblems({ ...webp, width: 721, inBody: true })).toEqual([
      "721 px wide, over 720",
    ]);
  });

  it("accepts a social card up to 1200 px wide", () => {
    expect(imageProblems({ ...webp, width: 1200, inBody: false })).toEqual([]);
  });

  it("reports a social card wider than 1200 px", () => {
    expect(imageProblems({ ...webp, width: 1201, inBody: false })).toEqual([
      "1201 px wide, over 1200",
    ]);
  });

  it.each(["jpg", "png", "gif"])("reports a %s", type => {
    const problems = imageProblems({
      file: `note.${type}`,
      type,
      width: 720,
      inBody: true,
    });

    expect(problems).toEqual([`${type}, not WebP`]);
  });

  it("reports a file whose format is unknown", () => {
    const problems = imageProblems({
      file: "note.webp",
      type: undefined,
      width: 720,
      inBody: true,
    });

    expect(problems).toEqual(["unknown format, not WebP"]);
  });

  it("reports another format under the WebP extension", () => {
    const problems = imageProblems({
      file: "note.webp",
      type: "png",
      width: 720,
      inBody: true,
    });

    expect(problems).toEqual(["png, not WebP"]);
  });

  it("reports a WebP under another extension", () => {
    const problems = imageProblems({
      file: "note.png",
      type: "webp",
      width: 720,
      inBody: true,
    });

    expect(problems).toEqual(["WebP under another extension"]);
  });

  it("reads the extension whatever its case", () => {
    const problems = imageProblems({
      file: "NOTE.WEBP",
      type: "webp",
      width: 720,
      inBody: true,
    });

    expect(problems).toEqual([]);
  });

  it("reports the format and the width together", () => {
    const problems = imageProblems({
      file: "photo.jpg",
      type: "jpg",
      width: 3024,
      inBody: true,
    });

    expect(problems).toEqual(["jpg, not WebP", "3024 px wide, over 720"]);
  });
});
